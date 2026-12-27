# Twiggy Genie

[Architecture and walkthrough notes](ARCHITECTURE.md)

Twiggy serves 120 restaurants and 3,000 dishes in Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. Genie is a streaming ordering agent built with the Vercel AI SDK and a server-side checkout policy. It uses the same eight typed tools as the remote MCP server. The local setup uses Ollama without a cloud key. Orders and deliveries are simulated.

## Try it

Open the app for a fresh guest cart. The default is vegetarian in Bengaluru with a ₹500 budget. Edit preferences to change city, address, location, diet, allergies and budget. Sign in or create an account to return to a cart on another device. Creating an account copies preferences into a separate cart.

* Try “Order something spicy under ₹300 in 30 minutes, no peanuts”. Open the tool trace and inspect the preview. Type “yes” to order or “no” to stop.
* Try “order paneer”, “swap the paneer for something less spicy”, then “make it two”. A cart holds one restaurant at a time. “Clear cart” removes all items. New chat clears the thread and pending confirmation while keeping the cart.
* Try “10 masala dosas” in Bengaluru. If the total exceeds ₹2,000 or the saved budget, checkout asks for a second yes. Track or cancel from Orders. The simulator advances every 15 seconds and cancellation is available until preparation.
* Ask for “my usual” to rebuild the last non-cancelled order. Pick for me uses local time (or weather cues like “raining” or “summer”). Try “what cuisines are available?”, “show open restaurants”, “kuch teekha 300 ke andar”, “ek dosa” or “i want maggie” (offers safe noodle alternatives when available). Common spellings like “biriyani” or “panir” are normalized. The microphone transcribes into the input for review. The volume button enables spoken replies on supported browsers.
* Add the first dish, choose Group and share the hour-long invite. Friends select the same city and add dishes that satisfy both profiles. The host reviews changes and checks out.

## Run locally

Use Node 22 or newer and npm from the project root.

```sh
npm ci
npm start
```

Open http://127.0.0.1:3000. The React frontend is built with Vite and served by the Express API. Start commands run from the root. MongoDB stores the accounts, carts and orders. The server seeds the supplied JSON and uses the same immutable catalogue in memory for filtering. The original CSV files are included for reference.

### Local database and AI configuration

The first local start downloads MongoDB 7.0.24 into backend/.tmp/mongodb (about 600 MB on Windows). On this workspace it has already been downloaded. A loopback MongoDB process uses WiredTiger with authentication. Keep the hidden backend/.twiggy directory private. It contains local data and the database password. Run only one local server against that directory at a time.

For a separate MongoDB or Atlas database, copy backend/.env.example to backend/.env and set MONGODB_URI and MONGODB_DB. Use a dedicated empty database. Startup creates collections and indexes. The development SQLite option uses DB_DRIVER=sqlite when no URI is set. Each storage backend has separate accounts.

| Provider | Setup |
|---|---|
| Local Ollama | Run Ollama on port 11434 with gemma3:1b installed. Use ollama pull gemma3:1b if missing. |
| Google Gemini | Set AI_PROVIDER=google and GOOGLE_GENERATIVE_AI_API_KEY in backend/.env. |
| Groq | Set AI_PROVIDER=groq and GROQ_API_KEY in backend/.env. |
| Offline policy | Set AI_PROVIDER=off to disable model inference. |

AI_MODEL overrides the selected provider's default model. The default provider order is Groq if keyed, Google if keyed, then local Ollama. Cloud requests include the user's current message and cart dish IDs. Avoid putting sensitive information in chat. The model can propose a search, sorting preference, or read action. Checkout and confirmation stay in code. Check the trace to distinguish model calls, deliberate policy turns, and fallback after a model error. Restart the server when changing backend/.env.

## Test token and MCP Inspector

Create a new user for every test. The endpoint returns a JSON object with a single token field. Supported diet values are `veg` (or `vegetarian`), `jain`, `eggetarian` and `nonveg` (or `non-veg`/`nonvegetarian`). Include the profile fields below. Address, lat and lng are optional.

```sh
curl -X POST http://127.0.0.1:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

PowerShell users can run

```powershell
$base = "http://127.0.0.1:3000"
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$token = (Invoke-RestMethod "$base/api/eval/token" -Method Post -ContentType "application/json" -Body $body).token
Invoke-RestMethod "$base/api/tools/view_cart" -Method Post -Headers @{Authorization="Bearer $token"} -Body '{}' -ContentType "application/json"
```

1. Run `npx @modelcontextprotocol/inspector` and open the local URL it prints.
2. Choose Streamable HTTP with the Inspector proxy and URL `http://127.0.0.1:3000/mcp` or `http://localhost:3000/mcp`.
3. Set the Authorization header to `Bearer <token>`. Connect and list tools. The endpoint is stateless. Keep the same bearer across calls. Signed-in users can also copy their token from Account.
4. Try the inputs below with a Bengaluru vegetarian profile. Inspect results before approving checkout. Never publish a bearer token.

For Cursor or Claude Desktop, point a remote Streamable HTTP MCP entry at your `/mcp` URL with the same bearer token:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://127.0.0.1:3000/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

| Tool | Example arguments | Result |
|---|---|---|
| search_restaurants | `{"cuisine":"South Indian","veg":true,"max_price":400,"min_rating":4,"max_eta":45}` | Local, open restaurants with matching dishes |
| get_menu | `{"restaurant_id":"R001"}` | Safe dishes and individual ETAs |
| add_to_cart | `{"dish_id":"D0001","quantity":1}` | Updated cart. Use mode set and quantity 0 to remove |
| view_cart | `{}` | Item totals, budget and ETA |
| preview_order | `{}` | Cart, address, confirmation_id and expires_at in Unix milliseconds |
| place_order | `{"confirmation_id":"<from preview>"}` | PLACED with order_id or RECONFIRM_REQUIRED |
| track_order | `{"order_id":"<id>"}` | Current status. Omit ID for latest |
| cancel_order | `{"order_id":"<id>"}` | CANCELLED if still eligible |

If the first placement returns RECONFIRM_REQUIRED, display the total and obtain separate consent. Use the newly returned ID and `"confirm_high_value":true` on the second call. Confirmations expire after five minutes and edits invalidate them.

## HTTP API

Use JSON request bodies. Signup takes the profile plus email and password (minimum eight characters). Login takes email and password. Both return a bearer token. All protected endpoints require the same Authorization header as MCP.

| Method and path | Purpose |
|---|---|
| GET /api/health | Service health check with loaded restaurant and dish counts |
| POST /api/auth/signup, /api/auth/login, /api/eval/token | Create or authenticate a user |
| GET /api/state | Profile, cart, orders and recent chat |
| PUT /api/profile | Replace profile and invalidate stale checkout |
| POST /api/tools/{name} | Call any tool above with the same JSON arguments |
| POST /api/chat | Send `{"message":"order dosa"}` and read SSE tool, chunk and done events |
| GET /api/events | Stream status and group cart changes |
| POST /api/group, /api/join | Create or close an invite, read a shared menu or add a dish |
| POST /api/reset, /api/logout | Reset chat or revoke current session |

## Reproduce the evaluation

```sh
npm test
npm run eval
npm run eval:local
npm run group
npm run browser
npm run smoke
```

Run the last four commands in a second terminal with npm start running. The group test opens two isolated browser sessions to verify invite permissions and preview invalidation. The browser test uses installed Edge (set BROWSER_CHANNEL=chrome to use Chrome) to check checkout, a pushed status update and mobile layout. The last command uses a real MCP SDK client, creates a simulated order and cancels it. It intentionally tries a diet violation and a reused ID. Both should fail. It then places a second simulated order through Genie.

| Run | Tasks passed | Measured violations | Mean tool calls | Mean chat latency | Model cost |
|---|---:|---:|---:|---:|---:|
| Offline policy, in-memory SQLite | 35/40 (87.5%) | 0 | 6.85 | 5 ms | $0 |
| Local MongoDB + Ollama Gemma | 35/40 (87.5%) | 0 | 6.85 | 2,291 ms | $0 |

The MongoDB run used local Gemma on 35 turns, consuming 4,660 input tokens and 926 output tokens. Five quantity-edit turns went straight to the server policy. Each sample starts with a fresh token. Timing runs from sending the user turn to receiving the final SSE event, excluding token creation. The offline run skips the display pacing delay. The local server run includes inference and streaming. The price shown is API spend and excludes hardware, power and hosting. For paid providers set INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION to report usage-based estimates. Unconfigured cloud rates are reported as unknown. Latency varies by hardware.

The script checks first-turn previews, questions, refusals, diet, allergens, explicit caps, unexpected placement and selected dish constraints. It does not answer yes on the user's behalf. Separate automated tests (`npm test`, 10/10 passing) exercise actual checkout, isolation, high-value reconfirmation, invalidation, expiry, cancellation, group edits, order stages, cuisine/restaurant browsing, closed restaurants, Maggi alternatives, typo normalization, profile changes in chat and `/api/health`.

**Five failed tasks** remain in the score. Intents 5, 15 and 29 requested biryani in Pune or Delhi. Intents 20 and 34 requested desserts in Mumbai or Hyderabad. Those cities lack open restaurants for the requested cuisine. Genie refuses to silently substitute and suggests available local cuisines when possible. The scorer requires a matching preview for these cases. For the office order, the response explains the threshold but cannot demonstrate a second approval without a valid cart. The integration suite therefore also tests a real ten-portion cart at R001. Intent 6 names Spice House 7 while R007 is Dosa Junction 7. Genie asks for clarification and omits all descriptions from tool output.

## Project layout

The frontend and backend are independent npm projects. Each has its own package.json, package-lock.json and ignored node_modules directory. The root package has no dependencies. Its postinstall script runs npm ci inside both projects. The root lockfile keeps npm ci available as a single setup command.

To add a package from the root, use `npm --prefix frontend install <package>` for UI libraries or `npm --prefix backend install <package>` for server libraries. Node.js and npm are installed on the machine once.

| Location | Purpose |
|---|---|
| frontend/src/components/chat | Welcome screen, quick setup, messages, option cards, tool trace and composer |
| frontend/src/components/cart | Live cart panel, budget meter, live order tracker and safety rules |
| frontend/src/components/dialogs | Preferences, sign-in/account, orders history and group invite modals |
| frontend/src/hooks | Session, streaming chat and live SSE update hooks |
| frontend/src/lib | Shared constants and safe inline Markdown renderer |
| frontend/src/services | API requests and SSE streaming client |
| frontend/src/assets and frontend/src/styles | Illustrations and modular stylesheets (`base`, `layout`, `chat`, `cart`, `dialogs`) |
| frontend/tests | Browser checkout and group order tests |
| frontend/dist | Generated Vite build served by Express |
| backend/src | Server entry, Express app composition, authentication and storage |
| backend/src/routes | Modular HTTP routes (`public`, `account`, `group`, `tools`, `chat`, `events`) |
| backend/src/middleware | SSE stream helper and central error handler |
| backend/src/agent | Model providers, parser, reply formatters and turn pipeline |
| backend/src/agent/handlers | Focused handlers (`checkout`, `conversation`, `profile`, `orders`, `cart`, `search`) |
| backend/src/commerce | Catalogue, safety filters, profile updater, carts and orders |
| backend/src/database | MongoDB connection and seed logic |
| backend/src/mcp | Tool schemas, dispatch and Streamable HTTP |
| backend/data/twiggy_genie_v1 | Original restaurant, dish and evaluation files |
| backend/tests | API, agent and MCP tests, evaluation scripts |
| api/index.js | Root hosting entry point that imports the backend app |

Keep backend/.env, backend/.twiggy, backend/data/twiggy.db and both workspaces' .tmp folders private.

Genie supports common ordering phrases and limited Hinglish. Novel phrasing can require rewording. The application uses catalogue labels and a distance estimate, with no ingredient verification or street geocoding. See [ARCHITECTURE.md](ARCHITECTURE.md) for design tradeoffs and walkthrough details.
