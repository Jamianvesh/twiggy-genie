import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { resolve } from "node:path";
import { account, authenticate, save, load, id, check } from "./storage.js";
import { profileSchema } from "./commerce/catalog.js";
import { invalidate, cart, status } from "./commerce/orders.js";
import { tools, invoke } from "./mcp/tools.js";
import { mcp } from "./mcp/http.js";
import { answer } from "./agent/genie.js";
const app = express();
export default app;
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": null },
    },
  }),
  express.json({ limit: "16kb" }),
);
app.get("/icons.js", (req, res) =>
  res.sendFile(resolve("node_modules/lucide/dist/umd/lucide.min.js")),
);
app.use(express.static(resolve("frontend")));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/eval/token", rateLimit({ windowMs: 60000, limit: 150 }));
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 20 }));
for (const action of ["login", "signup", "eval"]) {
  app.post(
    action === "eval" ? "/api/eval/token" : "/api/auth/" + action,
    async (req, res) => res.json(await account(action, req.body)),
  );
}
app.post("/mcp", authenticate, mcp);
app.all("/mcp", authenticate, (req, res) =>
  res.set("Allow", "POST").sendStatus(405),
);
app.use("/api", authenticate);
app.post("/api/reset", async (req, res) => {
  const u = req.record.user;
  u.messages = [];
  invalidate(u);
  await save(req.record);
  res.json({});
});
app.post("/api/logout", async (req, res) => {
  const u = req.record.user;
  u.sessions = u.sessions.filter((s) => s.digest !== req.digest);
  await save(req.record);
  res.json({});
});
app.get("/api/state", (req, res) => {
  const u = req.record.user;
  res.json({
    profile: u.profile,
    cart: cart(u),
    orders: u.orders.map((o) => ({ ...o, status: status(o) })),
    waiting: u.waiting,
    messages: u.messages,
    group:
      u.group && u.group.until > Date.now()
        ? req.record.key + "." + u.group.secret
        : null,
  });
});
app.put("/api/profile", async (req, res) => {
  const u = req.record.user;
  u.profile = profileSchema.parse(req.body);
  invalidate(u);
  delete u.group;
  try {
    cart(u);
  } catch {
    u.cart = [];
  }
  await save(req.record);
  res.json(u.profile);
});
app.post("/api/group", async (req, res) => {
  const u = req.record.user;
  u.group = req.body.close
    ? null
    : { secret: id(), until: Date.now() + 3600000 };
  await save(req.record);
  res.json({ link: u.group ? req.record.key + "." + u.group.secret : null });
});
app.post("/api/join", async (req, res) => {
  const [key, secret] = z
    .string()
    .regex(/^[a-f0-9]{64}\.[a-f0-9]{64}$/)
    .parse(req.body.link)
    .split(".");
  const owner = await load(key);
  check(
    owner?.user.group?.secret === secret && owner.user.group.until > Date.now(),
    "Invite expired",
    403,
  );
  const guest = req.record.user,
    u = owner.user;
  check(
    guest.profile.city === u.profile.city,
    "Select the host’s city to join",
  );
  const r = u.cart[0] && invoke(u, "view_cart", {}).items[0].restaurant_id;
  check(r, "The host needs to add the first dish.");
  const args = {
    restaurant_id: r,
    diet: guest.profile.diet,
    allergens: guest.profile.allergens,
  };
  const menu = invoke(u, "get_menu", args);
  if (req.body.dish_id) {
    check(
      menu.dishes.some((d) => d.id === req.body.dish_id),
      "Dish not available",
    );
    invoke(u, "add_to_cart", { dish_id: req.body.dish_id });
    await save(owner);
  }
  res.json({ menu, cart: cart(u) });
});
app.post("/api/tools/:name", async (req, res) => {
  const name = req.params.name,
    result = invoke(req.record.user, name, req.body);
  if (tools[name].write) await save(req.record);
  res.json(result);
});
function stream(res) {
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  return (data) => res.write("data: " + JSON.stringify(data) + "\n\n");
}
app.post("/api/chat", async (req, res) => {
  const input = z.string().trim().min(1).max(600).parse(req.body.message);
  const send = stream(res);
  const record = req.record,
    original = structuredClone(record.user),
    trace = [];
  let result;
  try {
    result = answer(record.user, input, (name, args) => {
      const step = { name, args: { ...args } };
      delete step.args.confirmation_id;
      trace.push(step);
      send({ tool: step });
    });
  } catch (e) {
    record.user = original;
    delete original.waiting;
    result = {
      kind: "refusal",
      text: e.status ? e.message : "Please check the dish and quantity.",
    };
  }
  const u = record.user;
  u.messages = [...u.messages, { input, ...result, trace }].slice(-25);
  await save(record);
  for (const chunk of result.text.match(/.{1,18}(?:\s|$)|\S+\s*/gs) || []) {
    send({ chunk });
    if (!process.env.TEST_DB) await new Promise((done) => setTimeout(done, 18));
  }
  send({ done: result.kind, cart: cart(u) });
  res.end();
});
app.get("/api/events", async (req, res) => {
  const send = stream(res),
    start = Date.now();
  let previous = "";
  while (!res.destroyed && Date.now() - start < 45000) {
    const u = (await load(req.record.key)).user;
    if (
      !u.sessions.some((s) => s.digest === req.digest && s.until > Date.now())
    )
      break;
    const state = {
      cart: cart(u),
      orders: u.orders.slice(0, 8).map((o) => ({ ...o, status: status(o) })),
    };
    const key = JSON.stringify(state);
    if (previous !== key) send(state);
    previous = key;
    if (
      (!u.group || u.group.until < Date.now()) &&
      !state.orders.some((o) => !["CANCELLED", "DELIVERED"].includes(o.status))
    )
      break;
    await new Promise((done) => setTimeout(done, 3000));
  }
  res.end();
});
app.use((err, req, res, next) => {
  const message =
    err instanceof z.ZodError
      ? err.issues[0].message
      : err.status && err.status < 500
        ? err.message
        : "Service error. Please retry.";
  if (!err.status && !(err instanceof z.ZodError))
    console.error(err.name, err.code);
  if (res.headersSent)
    return res.end("data: " + JSON.stringify({ error: message }) + "\n\n");
  if (err.status === 401) res.set("WWW-Authenticate", "Bearer");
  res
    .status(err.status || (err instanceof z.ZodError ? 400 : 500))
    .json({ error: message });
});
