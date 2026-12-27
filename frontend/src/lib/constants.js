export const diets = {
  veg: "Vegetarian",
  nonveg: "Non-veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
};

export const cities = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

export const allergenChoices = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

export const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const stageLabels = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const defaultProfile = {
  city: "Bengaluru",
  diet: "veg",
  budget: 500,
  allergens: [],
};

export const label = (allergen) => allergen.replaceAll("_", " ");
export const isActive = (order) =>
  !["DELIVERED", "CANCELLED"].includes(order.status);
export const countItems = (cart) =>
  cart.items.reduce((n, d) => n + d.quantity, 0);

/** Meal that fits the current time of day. */
export function mealOfDay(date = new Date()) {
  const hour = date.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}
