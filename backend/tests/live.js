import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://localhost:3000";
const url = (path) => new URL(path, base);
async function post(path, body, token) {
  const res = await fetch(url(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(
      path + " " + res.status + " " + (await res.text()).slice(0, 180),
    );
  return res;
}
assert((await (await fetch(url("/"))).text()).includes("Genie"));
assert.equal((await fetch(url("/mcp"))).status, 401);
const { token } = await (
  await post("/api/eval/token", {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 500,
  })
).json();
assert(token);
console.log("Home, auth and fresh token OK");
const client = new Client({ name: "twiggy-smoke", version: "1.0" });
await client.connect(
  new StreamableHTTPClientTransport(url("/mcp"), {
    requestInit: { headers: { Authorization: "Bearer " + token } },
  }),
);
const call = async (name, args = {}) => {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) console.log(name, result.content[0].text);
  return result.structuredContent;
};
try {
  assert.equal((await client.listTools()).tools.length, 8);
  assert(
    (await call("search_restaurants", { max_price: 300 })).restaurants.length,
  );
  assert((await call("get_menu", { restaurant_id: "R001" })).dishes.length);
  assert(!(await call("add_to_cart", { dish_id: "D0002" })));
  assert.equal((await call("add_to_cart", { dish_id: "D0001" })).total, 343);
  assert.equal((await call("view_cart")).total, 343);
  const { confirmation_id } = await call("preview_order");
  const { order_id } = await call("place_order", { confirmation_id });
  assert(!(await call("place_order", { confirmation_id })));
  assert.equal((await call("track_order", { order_id })).order_id, order_id);
  assert.equal((await call("cancel_order", { order_id })).status, "CANCELLED");
  console.log("All eight MCP tools OK");
  const chat = await (
    await post(
      "/api/chat",
      { message: "Order something spicy under 300 in 30 minutes" },
      token,
    )
  ).text();
  assert(chat.includes('"done":"preview"'), chat.slice(-250));
  const approved = await (
    await post("/api/chat", { message: "yes" }, token)
  ).text();
  assert(approved.includes('"done":"placed"'), approved.slice(-250));
  console.log("Genie stream, preview and approval OK");
} finally {
  await client.close();
}
