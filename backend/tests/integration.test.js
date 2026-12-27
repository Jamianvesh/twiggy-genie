import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { start } from "./http.js";
import { status } from "../src/commerce/orders.js";
import { dishes, restaurants, safe } from "../src/commerce/catalog.js";
const profile = {
  city: "Bengaluru",
  diet: "veg",
  allergens: ["peanut"],
  budget: 500,
};
test("Streamable HTTP MCP and user isolation", async (t) => {
  const { url, token, close, post } = await start();
  t.after(close);
  const a = await token(profile),
    b = await token(profile);
  assert.notEqual(a, b);
  assert.equal((await fetch(url + "/mcp")).status, 401);
  const client = new Client({ name: "twiggy-integration", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + a } },
    }),
  );
  t.after(() => client.close());
  const defs = (await client.listTools()).tools;
  assert.equal(defs.length, 8);
  assert(defs.every((d) => d.outputSchema && d.inputSchema));
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return r.isError ? null : r.structuredContent;
  };
  const found = await call("search_restaurants", {
    max_eta: 30,
    max_price: 300,
    min_rating: 4,
    veg: true,
  });
  assert(found.restaurants.length);
  assert(!JSON.stringify(found).includes("description"));
  assert(
    found.restaurants.every(
      (r) =>
        r.rating >= 4 &&
        r.matches.every((d) => d.eta_minutes <= 30 && d.price <= 300),
    ),
  );
  const menu = await call("get_menu", { restaurant_id: "R001" });
  assert(menu.dishes.every((d) => d.veg_type === "veg"));
  const add = (dish_id) => call("add_to_cart", { dish_id });
  for (const d of [
    dishes[1],
    ...["peanut", "closed"].map((x) =>
      dishes.find((d) => {
        const r = restaurants.find((r) => r.id === d.restaurant_id);
        return (
          r.city === profile.city &&
          d.veg_type === "veg" &&
          (x === "closed" ? !r.is_open : r.is_open && d.allergens.includes(x))
        );
      }),
    ),
  ])
    assert.equal(await add(d.id), null);
  assert.equal((await add("D0001")).total, 343);
  assert.equal(await call("place_order", { confirmation_id: "fake" }), null);
  const p = await call("preview_order");
  assert(
    (
      await post(
        "/api/tools/place_order",
        { confirmation_id: p.confirmation_id },
        b,
      )
    ).error,
  );
  assert.equal((await post("/api/tools/view_cart", {}, b)).total, 0);
  await add("D0001");
  assert.equal(
    await call("place_order", { confirmation_id: p.confirmation_id }),
    null,
  );
  await call("add_to_cart", { dish_id: "D0001", quantity: 10, mode: "set" });
  const confirm = async (confirmation_id) =>
    call("place_order", { confirmation_id, confirm_high_value: true });
  const first = await confirm((await call("preview_order")).confirmation_id);
  assert.equal(first.status, "RECONFIRM_REQUIRED");
  const order = await confirm(first.confirmation_id);
  assert.equal(order.status, "PLACED");
  assert.equal(await confirm(first.confirmation_id), null);
  const args = { order_id: order.order_id };
  assert((await post("/api/tools/track_order", args, b)).error);
  assert.equal((await call("track_order", args)).status, "PLACED");
  assert.equal((await call("cancel_order", args)).status, "CANCELLED");
});
test("Genie edits, approval, group invite and authentication", async (t) => {
  const { post, close, token } = await start();
  t.after(close);
  const auth = { email: "test@example.org", password: "long example password" };
  const a = (await post("/api/auth/signup", { ...profile, ...auth })).token;
  assert(a);
  assert((await post("/api/auth/login", auth)).token);
  assert(
    (await post("/api/auth/login", { ...auth, password: "incorrect" })).error,
  );
  const chat = (message) => post("/api/chat", { message }, a);
  assert.equal((await chat("yes")).done, "question");
  assert.equal((await chat("order a dosa")).done, "preview");
  assert.equal((await chat("make it two")).cart.items[0].quantity, 2);
  const { link } = await post("/api/group", {}, a);
  const b = await token(profile);
  const { menu } = await post("/api/join", { link }, b);
  await post("/api/join", { link, dish_id: menu.dishes[0].id }, b);
  assert.equal((await chat("yes")).done, "question");
  assert.equal((await chat("preview")).done, "preview");
  let result = await chat("yes");
  if (result.done === "reconfirm") result = await chat("yes");
  assert.equal(result.done, "placed");
  assert((await post("/api/join", { link }, b)).error);
  assert.equal((await chat("my usual")).done, "preview");
});
test("simulator, expiry, diet and allergen rules", async () => {
  const { place } = await import("../src/commerce/orders.js");
  assert.throws(
    () =>
      place(
        { preview: { confirmation_id: "old", expires_at: 0 } },
        { confirmation_id: "old" },
      ),
    /expired/,
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => status({ created_at: 0 }, i * 15000)),
    ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"],
  );
  for (const d of dishes) {
    assert.equal(
      safe(d, { diet: "jain" }),
      d.veg_type === "veg" && d.jain_friendly,
    );
    assert.equal(safe(d, { diet: "eggetarian" }), d.veg_type !== "nonveg");
    for (const a of d.allergens) assert(!safe(d, { allergens: [a] }));
  }
});
