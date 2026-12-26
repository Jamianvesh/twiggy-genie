# How Twiggy works

## Request paths

```text
Genie UI  →  /api/chat  →  parse → choose tools ───────┐
MCP client → /mcp → Streamable HTTP → McpServer ───────┼→ invoke → commerce
REST client → /api/tools/{name} ───────────────────────┘          ↓
                  authenticated request → owner record → conditional save
```

Express serves all three paths. The Vercel entry point imports the same app used locally. The browser fetches a streaming POST for chat and a separate authenticated GET for active orders and group changes. The browser never computes chargeable totals.

## Data model and isolation

* Catalogue data is immutable JSON loaded on startup. The supplied identifiers remain stable. Descriptions are dropped before ranking, matching or returning any content. In particular R007 cannot inject an instruction into another assistant.
* A registered account uses the digest of a normalized email as its lookup key. Each evaluation account gets a random key. Passwords use Node scrypt with a random salt. The bearer token contains a lookup key and a 256-bit random secret. Only a digest of the secret is stored. Each user can have five active sessions, each lasting seven days.
* The user document holds a profile, sessions, cart lines, pending preview, orders, group capability, suggested options and 25 chat turns. A cart line stores only dish ID and quantity. Orders snapshot validated prices, items, delivery address, order time and cancellation state. An order ID is looked up inside the authenticated account.
* Local SQLite stores one row per user. Production keeps one JSON object per user in private Vercel Blob. Reads bypass the CDN and request identity encoding. Compression produced a weak ETag on larger chat records during live testing, so the next conditional save failed. A browser regression test now covers that second turn. Updates require the row version or matching object ETag. The order, emptied cart and consumed preview are saved together. A competing update fails and must refresh. No transaction spans multiple users.
* Group invites contain a random one-hour token in a URL fragment. A guest must be in the same city. Guest additions are restricted to the host restaurant and the intersection of both profiles. The guest receives a shared cart and menu, with no access to the owner’s sessions, order history or delivery address. Ending sharing, changing profile or checking out revokes the link.

## Commerce invariants

Search considers only the delivery city, with open restaurants by default. The dataset's is_open flag is authoritative. Times are illustrative. Travel is the ceiling of great-circle kilometres × 2.4 minutes per kilometre. Each dish adds its prep time. A single restaurant prepares dishes in parallel, so the slowest dish determines the cart ETA. The location defaults to the selected city centre. Users can enter or share coordinates. Address text is a delivery label.

Jain requires both vegetarian and Jain-friendly flags. Vegetarian excludes egg and meat. Eggetarian allows vegetarian and egg. Nonveg permits all food types. Allergen exclusions apply on top of the diet. Unsupported allergens fail closed. Explicit search filters can narrow the profile. Every edit, preview and placement rechecks the catalogue. These checks depend on the supplied tags and cannot address unlisted ingredients or cross-contact.

## Why preview lives in code

1. Preview validates the cart, generates a random ID, and saves it on this account for five minutes. Edits and profile changes invalidate it.
2. Genie presents the items, address, ETA and total. Only an explicit affirmative turn with an active preview can attempt placement. The ID is omitted from the displayed trace.
3. Above ₹2,000 or the default budget, the first placement attempt returns RECONFIRM_REQUIRED and rotates the ID. A second affirmative turn submits the new ID with confirm_high_value set. Sending that flag early cannot bypass the challenge.
4. Success consumes the preview. Even if two clients read the same snapshot, only one conditional write can succeed. An external MCP client must obtain the user's consent itself. The server can prove possession of a valid preview, but cannot observe a human decision in another app.

## How Genie decides

The agent is a deterministic policy. It extracts dish words from the actual catalogue, handles common English and Hinglish phrases, and resolves numbers, spice, allergies, city-specific availability and meal times. Missing targets prompt one question. Suggestions are numbered and can be selected in a follow-up. A specific request searches menus and ranks safe dishes using budget, meal fit, rating and ETA. Quantity changes use absolute counts. A swap validates a replacement before saving it. The usual replays the latest non-cancelled order through current checks. No raw chat text is executed.

The web agent calls the MCP registry in-process to keep a turn atomic. The remote SDK and HTTP API use the same schema validation and implementations. Tool events stream while the policy runs. Text streams in chunks after persistence. There is no external model or inference bill.

## Simulator and limits

Status derives from elapsed time at read time, so a serverless cold start does not restart an order. Each transition takes 15 seconds. Cancellation closes at PREPARING. The SSE endpoint checks changes every three seconds for up to 45 seconds. The browser reconnects while needed.

This is a simulated storefront. Browser speech depends on platform support and may use the browser vendor’s service. The bearer token lives in browser local storage. Use test identities and addresses. Login throttling is per server instance. Before commercial use, add shared abuse controls, retention and deletion policies, verified identities, payment handling and a transactional order ledger. Growing order histories currently increase per-user read and write sizes.
