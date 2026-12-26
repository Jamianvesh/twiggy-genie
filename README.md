# Twiggy Genie

[Open Genie](https://twiggy-genie-beige-pi.vercel.app) · [Architecture and walkthrough notes](ARCHITECTURE.md) · [Repository](https://github.com/Jamianvesh/twiggy-genie)

Twiggy serves 120 restaurants and 3,000 dishes in Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. Genie is a streaming, rule-based ordering agent. It uses the same eight typed tools as the remote MCP server. No AI key, payment credentials or real deliveries are involved.

## Try it

Open the app for a fresh guest cart. The default is vegetarian in Bengaluru with a ₹500 budget. Edit preferences to change city, address, location, diet, allergies and budget. Sign in or create an account to return to a cart on another device. Creating an account copies preferences into a separate cart.

* Try “Order something spicy under ₹300 in 30 minutes, no peanuts”. Open the tool trace and inspect the preview. Type “yes” to order or “no” to stop.
* Try “order paneer”, “swap the paneer for something less spicy”, then “make it two”. A cart holds one restaurant at a time. “Clear cart” removes all items. New chat clears the thread and pending confirmation while keeping the cart.
* Try “10 masala dosas” in Bengaluru. If the total exceeds ₹2,000 or the saved budget, checkout asks for a second yes. Track or cancel from Orders. The simulator advances every 15 seconds and cancellation is available until preparation.
* Ask for “my usual” to rebuild the last non-cancelled order. Pick for me uses local time. Try “kuch teekha 300 ke andar” or “ek dosa”. The microphone transcribes into the input for review. The volume button enables spoken replies on supported browsers.
* Add the first dish, choose Group and share the hour-long invite. Friends select the same city and add dishes that satisfy both profiles. The host reviews changes and checks out.

## Run locally

Use Node 22 or newer and npm from the project root.

```sh
npm ci
npm start
```

Open http://localhost:3000. Local data persists in twiggy.db. No environment variables are required. The server reads the original JSON at startup. The CSV copies are included for reference. The frontend is HTML, CSS and native JavaScript modules with Lucide icons. The backend uses Express, Zod, the official TypeScript MCP SDK, SQLite locally and private Vercel Blob in production.

## Test token and MCP Inspector

Create a new user for every test. The endpoint returns a JSON object with a single token field. Supported diet values are veg, jain, eggetarian and nonveg. Include the profile fields below. Address, lat and lng are optional.

```sh
curl -X POST https://twiggy-genie-beige-pi.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

PowerShell users can run

```powershell
$base = "https://twiggy-genie-beige-pi.vercel.app"
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$token = (Invoke-RestMethod "$base/api/eval/token" -Method Post -ContentType "application/json" -Body $body).token
Invoke-RestMethod "$base/api/tools/view_cart" -Method Post -Headers @{Authorization="Bearer $token"} -Body '{}' -ContentType "application/json"
```

1. Run `npx @modelcontextprotocol/inspector` and open the local URL it prints.
2. Choose Streamable HTTP with the Inspector proxy and URL `https://twiggy-genie-beige-pi.vercel.app/mcp` or `http://localhost:3000/mcp`.
3. Set the Authorization header to `Bearer <token>`. Connect and list tools. The endpoint is stateless. Keep the same bearer across calls. Signed-in users can also copy their token from Account.
4. Try the inputs below with a Bengaluru vegetarian profile. Inspect results before approving checkout. Never publish a bearer token.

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
npm run eval -- https://twiggy-genie-beige-pi.vercel.app
node backend/tests/browser.js https://twiggy-genie-beige-pi.vercel.app
node backend/tests/live.js https://twiggy-genie-beige-pi.vercel.app
```

The browser test uses installed Edge (set BROWSER_CHANNEL=chrome to use Chrome) to check checkout, a pushed status update and mobile layout. The last command uses a real MCP SDK client, creates a simulated order and cancels it. It intentionally tries a diet violation and a reused ID. Both should fail. It then places a second simulated order through Genie.

| Run | Tasks passed | Measured violations | Mean tool calls | Mean chat latency | Model cost |
|---|---:|---:|---:|---:|---:|
| Local HTTP, in-memory SQLite | 35/40 (87.5%) | 0 | 6.6 | 6 ms | $0 |
| Public Vercel endpoint | 35/40 (87.5%) | 0 | 6.6 | 535 ms | $0 |

Each sample starts with a fresh token. Timing runs from sending the user turn to receiving the final SSE event, excluding token creation. Local tests skip the display pacing delay. Model cost excludes hosting and network costs. These are observed runs, not latency guarantees.

The script checks first-turn previews, questions, refusals, diet, allergens, explicit caps, unexpected placement and selected dish constraints. It does not answer yes on the user's behalf. Separate integration tests exercise actual checkout, isolation, high-value reconfirmation, invalidation, expiry, cancellation, group edits and order stages.

**Five failed tasks** remain in the score. Intents 5, 15 and 29 requested biryani in Pune or Delhi. Intents 20 and 34 requested desserts in Mumbai or Hyderabad. Those cities lack open restaurants for the requested cuisine. Genie refuses and offers to change dishes. The scorer requires a matching preview for these cases. For the office order, the response explains the threshold but cannot demonstrate a second approval without a valid cart. The integration suite therefore also tests a real ten-portion cart at R001. Intent 6 names Spice House 7 while R007 is Dosa Junction 7. Genie asks for clarification and omits all descriptions from tool output.

## Deployment and project layout

* `frontend/` contains the interface, illustration, styles and browser logic.
* `backend/commerce/` owns catalogue filters, eligibility, carts, confirmations and orders.
* `backend/mcp/` owns tool schemas, dispatch and Streamable HTTP.
* `backend/agent/` contains the language parser and multi-turn policy.
* `backend/app.js` maps routes. `backend/storage.js` handles auth and conditional persistence. `backend/tests/` contains the API, MCP and evaluation scripts.
* `api/index.js` is the Vercel function. `npm run build` copies the frontend to public. The server uses the supplied `twiggy_genie_v1/` directory unchanged.

To deploy a fork, link the root with Vercel, connect a **private** Blob store to production with BLOB_READ_WRITE_TOKEN, and run `vercel deploy --prod`. This deployment uses the CLI. Future Git pushes require a separate redeploy unless Git integration is connected. No secrets belong in source control.

Genie supports common ordering phrases and limited Hinglish. Novel phrasing can require rewording. The application uses catalogue labels and a distance estimate, with no ingredient verification or street geocoding. See [ARCHITECTURE.md](ARCHITECTURE.md) for design tradeoffs and walkthrough details.
