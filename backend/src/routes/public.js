import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { dishes, restaurants } from "../commerce/catalog.js";
import { account } from "../storage.js";

const router = Router();

router.get("/health", (req, res) =>
  res.json({ ok: true, restaurants: restaurants.length, dishes: dishes.length }),
);

router.use("/eval/token", rateLimit({ windowMs: 60000, limit: 150 }));
router.use("/auth", rateLimit({ windowMs: 60000, limit: 20 }));

// signup and login need credentials; the eval token creates a throwaway user.
const routes = {
  "/auth/signup": "signup",
  "/auth/login": "login",
  "/eval/token": "eval",
};
for (const [path, action] of Object.entries(routes))
  router.post(path, async (req, res) =>
    res.json(await account(action, req.body)),
  );

export default router;
