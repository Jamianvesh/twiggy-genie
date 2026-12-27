import { Router } from "express";
import { cart, status } from "../commerce/orders.js";
import { openStream } from "../middleware/sse.js";
import { load } from "../storage.js";

const router = Router();
const POLL_MS = 3000;
const MAX_MS = 45000;
const finished = (o) => ["CANCELLED", "DELIVERED"].includes(o.status);

// Pushes cart and order-status changes (order simulator, group edits).
router.get("/events", async (req, res) => {
  const send = openStream(res);
  const start = Date.now();
  let previous = "";
  while (!res.destroyed && Date.now() - start < MAX_MS) {
    const u = (await load(req.record.key)).user;
    const signedIn = u.sessions.some(
      (s) => s.digest === req.digest && s.until > Date.now(),
    );
    if (!signedIn) break;
    const state = {
      cart: cart(u),
      orders: u.orders.slice(0, 8).map((o) => ({ ...o, status: status(o) })),
    };
    const key = JSON.stringify(state);
    if (previous !== key) send(state);
    previous = key;
    const sharing = u.group && u.group.until > Date.now();
    if (!sharing && state.orders.every(finished)) break;
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  res.end();
});

export default router;
