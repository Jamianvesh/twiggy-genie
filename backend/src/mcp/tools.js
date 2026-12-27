import { z } from "zod";
import {
  byRestaurant,
  menu,
  search,
  diet,
  allergies,
} from "../commerce/catalog.js";
import { cart, edit, preview, place, track } from "../commerce/orders.js";
import { check } from "../storage.js";
const str = z.string(),
  num = z.number(),
  bool = z.boolean(),
  stars = num.min(0).max(5);
const dish = {
  id: str,
  restaurant_id: str,
  name: str,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: bool,
  spice_level: num,
  allergens: allergies,
  price: num,
  prep_minutes: num,
  rating: num,
  eta_minutes: num,
};
const restaurant = {
  id: str,
  name: str,
  city: str,
  cuisine: str,
  lat: num,
  lng: num,
  rating: num,
  open_hours: str,
  is_open: bool,
  price_band: num,
};
const filters = {
  query: str.optional(),
  diet: diet.optional(),
  veg: bool.optional(),
  allergens: allergies.optional(),
  min_price: num.nonnegative().optional(),
  max_price: num.nonnegative().optional(),
  max_eta: num.nonnegative().optional(),
  min_spice: stars.optional(),
  max_spice: stars.optional(),
};
const basket = {
  items: z.array(z.object({ ...dish, quantity: num })),
  total: num,
  restaurant: str,
  eta_minutes: num,
  budget: num,
  over_budget: bool,
  requires_reconfirmation: bool,
};
const confirmation = { confirmation_id: str, expires_at: num };
const order = {
  ...basket,
  order_id: str,
  status: str,
  created_at: num,
  delivery_address: str,
};
const tool = (description, input, output, run, write = false) => ({
  description,
  input: z.object(input),
  output: z.object(output),
  run,
  write,
});
export const tools = {
  search_restaurants: tool(
    "Open local restaurants with safe matches. Prices in rupees, ETA in minutes. Profile diet and allergens always apply. Check total against budget before checkout.",
    {
      ...filters,
      city: str.optional(),
      cuisine: str.optional(),
      min_rating: stars.optional(),
      include_closed: bool.optional(),
    },
    {
      restaurants: z.array(
        z.object({
          ...restaurant,
          min_price: num,
          eta_minutes: num,
          matches: z.array(z.object(dish)),
        }),
      ),
      budget: num,
    },
    (u, f) => ({ restaurants: search(u.profile, f), budget: u.profile.budget }),
  ),
  get_menu: tool(
    "Profile-safe dishes with ETA. Check is_open before adding.",
    { restaurant_id: str, ...filters },
    { restaurant: z.object(restaurant), dishes: z.array(z.object(dish)) },
    (u, { restaurant_id, ...f }) => {
      const r = byRestaurant[restaurant_id];
      check(r?.city === u.profile.city, "Restaurant not in delivery city", 404);
      return { restaurant: r, dishes: menu(r, u.profile, f) };
    },
  ),
  add_to_cart: tool(
    "Add quantity or set absolute quantity (0 removes). replace_dish_id swaps a line atomically. Invalidates previous previews.",
    {
      dish_id: str,
      quantity: num.int().min(0).max(50).default(1),
      mode: z.enum(["add", "set"]).default("add"),
      replace_dish_id: str.optional(),
    },
    basket,
    edit,
    true,
  ),
  view_cart: tool("See current items, ETA and budget.", {}, basket, (u) =>
    cart(u),
  ),
  preview_order: tool(
    "Display total, items, delivery address and ETA to the user. Wait for explicit yes before calling place_order. ID expires in five minutes.",
    {},
    { ...basket, ...confirmation, delivery_address: str },
    preview,
    true,
  ),
  place_order: tool(
    "Only after user approval. RECONFIRM_REQUIRED means ask again, then use the returned new ID and confirm_high_value=true.",
    { confirmation_id: str.min(1), confirm_high_value: bool.optional() },
    {
      ...z.object({ ...order, ...confirmation, message: str }).partial().shape,
      status: z.enum(["PLACED", "RECONFIRM_REQUIRED"]),
      total: num,
    },
    place,
    true,
  ),
  track_order: tool(
    "Track your order. Defaults to latest.",
    { order_id: str.optional() },
    order,
    track,
  ),
  cancel_order: tool(
    "Cancel your order before preparation begins. Defaults to latest.",
    { order_id: str.optional() },
    order,
    (u, a) => track(u, a, true),
    true,
  ),
};
export function invoke(u, name, args) {
  check(Object.hasOwn(tools, name), "Unknown tool", 404);
  const t = tools[name];
  return t.output.parse(t.run(u, t.input.parse(args)));
}
