# How Twiggy works

## Architecture diagram

![Twiggy Genie System Architecture](docs/architecture.svg)

> Tip: Press `Ctrl+Shift+V` in VS Code to view the rendered Markdown, image, and Mermaid diagrams below (GitHub renders all of them automatically).

```mermaid
flowchart LR
  UI["Genie Web App (React + Vite)"] -->|"POST /api/chat (SSE)"| API["Express API + Vercel Entry"]
  UI -->|"GET /api/events (SSE)"| API
  MCP["MCP Client (Claude / Cursor / Inspector)"] -->|"POST /mcp (Streamable HTTP)"| API
  REST["REST Client / Tests"] -->|"POST /api/tools/:name"| API

  API --> AUTH["Bearer Auth (scrypt + SHA-256)"]
  AUTH --> AGENT["Genie Agent Pipeline (Policy + Optional LLM)"]
  AUTH --> MCPSRV["McpServer (8 Typed Zod Tools)"]
  AGENT --> TOOLS["Tool Registry (invoke)"]
  MCPSRV --> TOOLS
  AUTH --> TOOLS

  TOOLS --> COMM["Commerce & Guardrails (Diet, Allergens, Closed, ETA)"]
  COMM --> CAT["Immutable Catalogue (120 Restaurants, 3,000 Dishes; descriptions stripped)"]
  COMM --> DB["MongoDB (Per-user document, optimistic version check)"]
```

Express serves all three paths. The Vercel entry point imports the same app used locally. The browser fetches a streaming POST for chat and a separate authenticated GET for active orders and group changes. The browser never computes chargeable totals.

## Data model and isolation

* Catalogue data is immutable JSON loaded on startup. The supplied identifiers remain stable. Descriptions are dropped before ranking, matching or returning any content. In particular R007 cannot inject an instruction into another assistant.
* A registered account uses the digest of a normalized email as its lookup key. Each evaluation account gets a random key. Passwords use Node scrypt with a random salt. The bearer token contains a lookup key and a 256-bit random secret. Only a digest of the secret is stored. Each user can have five active sessions, each lasting seven days.
* The user document holds a profile, sessions, cart lines, pending preview, orders, group capability, suggested options and 25 chat turns. A cart line stores only dish ID and quantity. Orders snapshot validated prices, items, delivery address, order time and cancellation state. An order ID is looked up inside the authenticated account.
* MongoDB stores a document per user. Each write matches the user ID and current version, increments the version, and replaces the document atomically. A competing write fails and must refresh. Cart clearing, order creation and confirmation consumption share that single write. A TTL index expires guest accounts. Local MongoDB runs on loopback with a random credential, uses WiredTiger and persists across restarts. An optional connection string connects to an existing MongoDB instance. Automated tests use a separate in-memory SQLite store with the same version check.
* The restaurants and dishes collections are seeded from the supplied JSON when their counts differ. The immutable JSON snapshot in memory is the catalogue used by all requests. Editing MongoDB catalogue records alone will not change the menu. Update the seed files and restart when changing the catalogue.
* Group invites contain a random one-hour token in a URL fragment. A guest must be in the same city. Guest additions are restricted to the host restaurant and the intersection of both profiles. The guest receives a shared cart and menu, with no access to the owner’s sessions, order history or delivery address. Ending sharing, changing profile or checking out revokes the link.

## Commerce invariants

Search considers only the delivery city, with open restaurants by default. The dataset's is_open flag is authoritative. Times are illustrative. Travel is the ceiling of great-circle kilometres × 2.4 minutes per kilometre. Each dish adds its prep time. A single restaurant prepares dishes in parallel, so the slowest dish determines the cart ETA. The location defaults to the selected city centre. Users can enter or share coordinates. Address text is a delivery label.

Jain requires both vegetarian and Jain-friendly flags. Vegetarian excludes egg and meat. Eggetarian allows vegetarian and egg. Nonveg permits all food types. Allergen exclusions apply on top of the diet. Unsupported allergens fail closed. Explicit search filters can narrow the profile. Every edit, preview and placement rechecks the catalogue. These checks depend on the supplied tags and cannot address unlisted ingredients or cross-contact.

## Why preview lives in code

```mermaid
sequenceDiagram
  actor User
  participant Agent as Genie / MCP Client
  participant API as Twiggy Server
  participant DB as MongoDB

  User->>Agent: "Order spicy veg under ₹300"
  Agent->>API: add_to_cart(dish_id, qty)
  API->>DB: Save cart (version + 1)
  Agent->>API: preview_order()
  API->>DB: Save confirmation_id (5 min TTL)
  API-->>Agent: items, address, ETA, total, confirmation_id
  Agent-->>User: Show preview & ask for "yes"
  User->>Agent: "yes"
  Agent->>API: place_order(confirmation_id)
  alt Total > ₹2,000 or > budget (first attempt)
    API->>DB: Rotate confirmation_id, mark challenged=true
    API-->>Agent: RECONFIRM_REQUIRED + new confirmation_id
    Agent-->>User: Ask again for explicit approval
    User->>Agent: "yes"
    Agent->>API: place_order(new_id, confirm_high_value=true)
  end
  API->>DB: Atomic write: create order, clear cart, consume preview
  API-->>Agent: PLACED + order_id
```

1. Preview validates the cart, generates a random ID, and saves it on this account for five minutes. Edits and profile changes invalidate it.
2. Genie presents the items, address, ETA and total. Only an explicit affirmative turn with an active preview can attempt placement. The ID is omitted from the displayed trace.
3. Above ₹2,000 or the default budget, the first placement attempt returns RECONFIRM_REQUIRED and rotates the ID. A second affirmative turn submits the new ID with confirm_high_value set. Sending that flag early cannot bypass the challenge.
4. Success consumes the preview. Even if two clients read the same snapshot, only one conditional write can succeed. An external MCP client must obtain the user's consent itself. The server can prove possession of a valid preview, but cannot observe a human decision in another app.

## How Genie decides

The Vercel AI SDK requests a constrained plan from local Gemma, or a typed planning function from Groq or Gemini. The plan can propose a read action, a translated dish or a ranking preference. User input cannot become a tool name or arbitrary arguments. Translated suggestions require a selection. The server handles confirmations, cancellations and explicit edits directly. If inference fails, the policy can still use known phrases.

The policy extracts dish words from the actual catalogue, handles common English and Hinglish phrases, and resolves numbers, spice, allergies, city-specific availability and meal times. Missing targets prompt one question. Suggestions are numbered and can be selected in a follow-up. A specific request searches menus and ranks safe dishes using budget, meal fit, rating and ETA. Quantity changes use absolute counts. A swap validates a replacement before saving it. The usual replays the latest non-cancelled order through current checks. No raw chat text is executed.

The web agent calls the MCP registry in-process to keep a turn atomic. The remote SDK and HTTP API use the same schema validation and implementations. Tool events stream while the policy runs. Text streams in chunks after persistence. Responses use verified tool values. The trace includes the engine used. Local inference has no API charge. Cloud estimates require configured rates.

## Walkthrough notes: one eval failure and what we changed

During evaluation and interactive testing we caught two distinct categories of issues:

1. **Fixed bugs in Genie's turn pipeline:**
   * *Duplicate and unhelpful fallback turns:* Requests like `"i want maggie"` fell through to a generic prompt, and `"Pick for me"` returned three size variants of the same dish (`Jeera Rice (Combo)`, `(Regular)`, `(Special)`). We added safe off-menu alternative suggestions (offering `Veg Hakka Noodles` only as options for Maggi/ramen/chowmein, and still refusing when soy/gluten allergies block them), diversified option cards by base dish name, and added common Indian dish spelling normalization (`biriyani`, `panir`, `dosai`, `idly`, etc.).
   * *Order-edit phrasing:* `"remove one"` previously matched the full-line `"remove"` branch instead of decrementing quantity by 1. We separated decrement (`one less` / `decrease` / `remove one`) from full removal, and added explicit confirmation before cancelling an order in chat.
   * *Closed restaurant feedback:* Naming a closed restaurant by ID (for example `R013` in Bengaluru) now explains clearly that it is closed and offers open restaurants of the same cuisine.
2. **Intentional honest refusals left in the eval score (35/40, 0 violations):**
   * Intents 5, 15 and 29 request biryani in Pune or Delhi; intents 20 and 34 request desserts in Mumbai or Hyderabad. In the supplied dataset, those cities have **0 open restaurants** serving those cuisines. Rather than loosening the scorer or silently substituting a different cuisine, Genie refuses and lists open cuisines actually available in that city. High-value reconfirmation (`RECONFIRM_REQUIRED` above ₹2,000) is verified separately against a real 10-portion cart in `backend/tests/integration.test.js`.

## Simulator and limits

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> ACCEPTED: 15s
  ACCEPTED --> PREPARING: 30s
  PREPARING --> OUT_FOR_DELIVERY: 45s
  OUT_FOR_DELIVERY --> DELIVERED: 60s
  PLACED --> CANCELLED: cancel_order
  ACCEPTED --> CANCELLED: cancel_order
  CANCELLED --> [*]
  DELIVERED --> [*]
```

Status derives from elapsed time at read time, so a serverless cold start does not restart an order. Each transition takes 15 seconds. Cancellation closes at PREPARING. The SSE endpoint checks changes every three seconds for up to 45 seconds. The browser reconnects while needed.

This is a simulated storefront. Browser speech depends on platform support and may use the browser vendor’s service. The bearer token lives in browser local storage. Use test identities and addresses. Login throttling is per server instance. Before commercial use, add shared abuse controls, retention and deletion policies, verified identities, payment handling and a transactional order ledger. Growing order histories currently increase per-user read and write sizes.
