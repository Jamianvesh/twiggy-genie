import { readFileSync } from "node:fs";
import { z } from "zod";
export const restaurants = JSON.parse(
  readFileSync(
    new URL("../../data/twiggy_genie_v1/restaurants.json", import.meta.url),
  ),
).map(({ description, ...safe }) => safe);
export const dishes = JSON.parse(
  readFileSync(
    new URL("../../data/twiggy_genie_v1/dishes.json", import.meta.url),
  ),
);
export const byDish = Object.fromEntries(dishes.map((d) => [d.id, d]));
export const byRestaurant = Object.fromEntries(
  restaurants.map((r) => [r.id, r]),
);
export const centers = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
};
const aliases = {
  milk: "dairy",
  lactose: "dairy",
  groundnut: "peanut",
  nuts: "nut",
  soya: "soy",
  wheat: "gluten",
  shrimp: "shellfish",
  prawn: "shellfish",
};
export function normalize(a) {
  const key = a.trim().toLowerCase().replace(/[ -]/g, "_").replace(/s$/, "");
  return aliases[key] || key;
}
// Allergens the dataset tags. Anything else cannot be verified, so it fails closed.
export const KNOWN_ALLERGENS = [
  "peanut",
  "tree_nut",
  "nut",
  "soy",
  "shellfish",
  "gluten",
  "egg",
  "dairy",
];
export const diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const allergies = z.array(z.string().trim().min(1).max(40)).max(25);
export const profileSchema = z
  .object({
    city: z
      .string()
      .transform((c) =>
        Object.keys(centers).find(
          (k) => k.toLowerCase() === c.trim().toLowerCase(),
        ),
      )
      .pipe(z.enum(Object.keys(centers))),
    address: z.string().trim().min(1).max(250).default("City centre"),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    diet: z
      .string()
      .transform((s) => {
        const key = s.toLowerCase().replace(/[ -]/g, "");
        if (key === "vegetarian") return "veg";
        if (key === "nonvegetarian") return "nonveg";
        return key;
      })
      .pipe(diet),
    allergens: allergies.default([]).transform((list) => list.map(normalize)),
    budget: z
      .number()
      .positive()
      .max(100000)
      .transform(Math.round)
      .default(500),
  })
  .refine(
    (p) => (p.lat == null) === (p.lng == null),
    "Provide both coordinates",
  );
export function safe(d, p) {
  if (p.diet === "jain" && (!d.jain_friendly || d.veg_type !== "veg"))
    return false;
  if (
    (p.diet === "veg" && d.veg_type !== "veg") ||
    (p.diet === "eggetarian" && d.veg_type === "nonveg")
  )
    return false;
  return !(p.allergens || []).some((a) => {
    const key = normalize(a);
    return (
      !KNOWN_ALLERGENS.includes(key) ||
      d.allergens.includes(key) ||
      (key === "nut" && d.allergens.some((x) => x.includes("nut"))) ||
      (key === "egg" && d.veg_type === "egg")
    );
  });
}
export function travel(r, p) {
  const [lat, lng] = p.lat == null ? centers[p.city] : [p.lat, p.lng];
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat - r.lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(r.lat * rad) *
      Math.sin(((lng - r.lng) * rad) / 2) ** 2;
  return Math.ceil(12742 * Math.asin(Math.sqrt(Math.min(1, a))) * 2.4);
}
export function menu(r, p, f = {}) {
  const minutes = travel(r, p);
  return dishes
    .filter(
      (d) =>
        d.restaurant_id === r.id &&
        safe(d, p) &&
        safe(d, f) &&
        (!f.veg || d.veg_type === "veg") &&
        d.price <= (f.max_price ?? Infinity) &&
        d.price >= (f.min_price ?? 0) &&
        d.prep_minutes + minutes <= (f.max_eta ?? Infinity) &&
        d.spice_level >= (f.min_spice ?? 1) &&
        d.spice_level <= (f.max_spice ?? 5) &&
        (!f.query ||
          d.name.toLowerCase().includes(f.query.toLowerCase()) ||
          r.name.toLowerCase().includes(f.query.toLowerCase())),
    )
    .map((d) => ({ ...d, eta_minutes: d.prep_minutes + minutes }))
    .sort((a, b) => b.rating - a.rating || a.price - b.price);
}
export function search(p, f) {
  return restaurants
    .filter(
      (r) =>
        r.city === p.city &&
        (!f.city || f.city.toLowerCase() === r.city.toLowerCase()) &&
        (r.is_open || f.include_closed) &&
        (!f.cuisine ||
          r.cuisine.toLowerCase().includes(f.cuisine.toLowerCase())) &&
        r.rating >= (f.min_rating ?? 0),
    )
    .flatMap((r) => {
      const matches = menu(r, p, f);
      return matches.length
        ? [
            {
              ...r,
              min_price: Math.min(...matches.map((d) => d.price)),
              eta_minutes: Math.min(...matches.map((d) => d.eta_minutes)),
              matches: matches.slice(0, 3),
            },
          ]
        : [];
    })
    .sort((a, b) => b.rating - a.rating);
}
