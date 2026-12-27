import { byDish, byRestaurant, safe, travel } from "./catalog.js";
import { check, id } from "../storage.js";
const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export const status = (o, now = Date.now()) =>
  o.cancelled
    ? "CANCELLED"
    : stages[Math.min(4, Math.floor((now - o.created_at) / 15000))];
export function invalidate(u) {
  delete u.preview;
  delete u.waiting;
  delete u.options;
}
export function cart(u, lines = u.cart) {
  const items = lines.map(({ dish_id, quantity }) => {
    const d = byDish[dish_id],
      r = byRestaurant[d.restaurant_id];
    check(r.city === u.profile.city, "Outside your delivery city");
    check(r.is_open, "Restaurant is closed");
    check(safe(d, u.profile), "Dish conflicts with your diet or allergens");
    return {
      ...d,
      quantity,
      eta_minutes: d.prep_minutes + travel(r, u.profile),
    };
  });
  const total = items.reduce((n, d) => n + d.price * d.quantity, 0);
  return {
    items,
    total,
    restaurant: byRestaurant[items[0]?.restaurant_id]?.name ?? "",
    eta_minutes: Math.max(0, ...items.map((d) => d.eta_minutes)),
    budget: u.profile.budget,
    over_budget: total > u.profile.budget,
    requires_reconfirmation: total > 2000 || total > u.profile.budget,
  };
}
export function edit(
  u,
  { dish_id, quantity = 1, mode = "add", replace_dish_id },
) {
  const d = byDish[dish_id];
  check(d, "Unknown dish");
  const lines = structuredClone(u.cart);
  if (replace_dish_id) {
    const index = lines.findIndex((i) => i.dish_id === replace_dish_id);
    check(index >= 0, "Choose an item already in your cart");
    lines.splice(index, 1);
  }
  check(
    !lines.length || byDish[lines[0].dish_id].restaurant_id === d.restaurant_id,
    "One restaurant per order. Clear your cart first.",
  );
  const line = lines.find((i) => i.dish_id === dish_id);
  if (line)
    line.quantity = mode === "set" ? quantity : line.quantity + quantity;
  else {
    check(quantity > 0, "Item not in cart");
    lines.push({ dish_id, quantity });
  }
  check(
    lines.every((i) => i.quantity <= 50),
    "Maximum 50 per dish",
  );
  const next = lines.filter((i) => i.quantity);
  const result = cart(u, next);
  u.cart = next;
  invalidate(u);
  return result;
}
export function preview(u) {
  const result = cart(u);
  check(result.items.length, "Your cart is empty");
  u.preview = { confirmation_id: id(), expires_at: Date.now() + 300000 };
  delete u.waiting;
  return {
    ...result,
    ...u.preview,
    delivery_address: u.profile.address + ", " + u.profile.city,
  };
}
export function place(u, { confirmation_id, confirm_high_value }) {
  const p = u.preview;
  check(
    p && p.confirmation_id === confirmation_id && p.expires_at > Date.now(),
    "Invalid or expired confirmation. Preview again.",
  );
  const result = cart(u);
  check(result.items.length, "Your cart is empty");
  if (result.requires_reconfirmation && !(p.challenged && confirm_high_value)) {
    p.challenged = true;
    p.confirmation_id = id();
    return {
      status: "RECONFIRM_REQUIRED",
      ...p,
      total: result.total,
      message:
        "Ask again for explicit approval of ₹" +
        result.total +
        " then submit this new confirmation_id with confirm_high_value=true.",
    };
  }
  const order = {
    ...result,
    order_id: id().slice(0, 16),
    created_at: Date.now(),
    delivery_address: u.profile.address + ", " + u.profile.city,
  };
  u.orders.unshift(order);
  u.cart = [];
  invalidate(u);
  delete u.group;
  return { ...order, status: "PLACED" };
}
export function track(u, { order_id }, cancel = false) {
  const order = order_id
    ? u.orders.find((o) => o.order_id === order_id)
    : u.orders[0];
  check(order, "Order not found", 404);
  if (cancel) {
    check(
      ["PLACED", "ACCEPTED"].includes(status(order)),
      "Order cannot be cancelled at this stage",
    );
    order.cancelled = true;
  }
  return { ...order, status: status(order) };
}
