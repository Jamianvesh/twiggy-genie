import { Router } from "express";
import { save } from "../storage.js";
import { cart, invalidate, status } from "../commerce/orders.js";
import { applyProfile } from "../commerce/profile.js";

const router = Router();

router.get("/state", (req, res) => {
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

router.put("/profile", async (req, res) => {
  applyProfile(req.record.user, req.body);
  await save(req.record);
  res.json(req.record.user.profile);
});

router.post("/reset", async (req, res) => {
  const u = req.record.user;
  u.messages = [];
  invalidate(u);
  await save(req.record);
  res.json({});
});

router.post("/logout", async (req, res) => {
  const u = req.record.user;
  u.sessions = u.sessions.filter((s) => s.digest !== req.digest);
  await save(req.record);
  res.json({});
});

export default router;
