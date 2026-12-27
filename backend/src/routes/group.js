import { Router } from "express";
import { z } from "zod";
import { cart } from "../commerce/orders.js";
import { invoke } from "../mcp/tools.js";
import { check, id, load, save } from "../storage.js";

const router = Router();
const INVITE = /^[a-f0-9]{64}\.[a-f0-9]{64}$/;
const HOUR = 3600000;

router.post("/group", async (req, res) => {
  const u = req.record.user;
  u.group = req.body.close ? null : { secret: id(), until: Date.now() + HOUR };
  await save(req.record);
  res.json({ link: u.group ? req.record.key + "." + u.group.secret : null });
});

// A friend opens the invite, sees the host's restaurant menu filtered by
// their own diet and allergies, and may add a dish to the host's cart.
router.post("/join", async (req, res) => {
  const [key, secret] = z
    .string()
    .regex(INVITE)
    .parse(req.body.link)
    .split(".");
  const owner = await load(key);
  check(
    owner?.user.group?.secret === secret && owner.user.group.until > Date.now(),
    "Invite expired",
    403,
  );
  const guest = req.record.user;
  const host = owner.user;
  check(
    guest.profile.city === host.profile.city,
    "Select the host’s city to join",
  );
  const restaurantId =
    host.cart[0] && invoke(host, "view_cart", {}).items[0].restaurant_id;
  check(restaurantId, "The host needs to add the first dish.");
  const menu = invoke(host, "get_menu", {
    restaurant_id: restaurantId,
    diet: guest.profile.diet,
    allergens: guest.profile.allergens,
  });
  if (req.body.dish_id) {
    check(
      menu.dishes.some((d) => d.id === req.body.dish_id),
      "Dish not available",
    );
    invoke(host, "add_to_cart", { dish_id: req.body.dish_id });
    await save(owner);
  }
  res.json({ menu, cart: cart(host) });
});

export default router;
