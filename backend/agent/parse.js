import { dishes, restaurants, normalize } from "../commerce/catalog.js";
const words = (s) => s.toLowerCase().match(/[a-z]+/g) || [];
const names = new Set(dishes.flatMap((d) => words(d.name)));
const quantities = {
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  five: 5,
  six: 6,
  ten: 10,
};
export function parse(input) {
  const text = input
    .toLowerCase()
    .replace(/biryanis/g, "biryani")
    .replace(/dosas/g, "dosa")
    .replace(/non[- ]veg(etarian)?/g, "nonveg")
    .replace(/chawal/g, "rice")
    .replace(/teekha|tikha/g, "spicy")
    .replace(/meetha/g, "dessert");
  const money = text
    .replace(/\d+\s*min\w*/g, "")
    .match(
      /(?:under|below|within|budget(?: of)?|up to|max|less than|upto)\s*(?:rs\.?|₹)?\s*(\d+)|(?:₹\s*)?(\d+)\s*(?:rupees? )?ke andar/,
    );
  const limit = money ? Number(money[1] || money[2]) : undefined;
  const eta = Number(text.match(/(\d+)\s*(?:min|minute)/)?.[1]) || undefined;
  const restaurant = restaurants.find(
    (r) =>
      text.includes(r.name.toLowerCase()) &&
      new RegExp("\\b" + r.id.slice(1).replace(/^0+/, "") + "\\b").test(text),
  );
  const quantityText = text
    .replace(money?.[0] || "", "")
    .replace(/\d+\s*min\w*/, "")
    .replace(restaurant?.name.toLowerCase() || "", "");
  const count = quantityText.match(
    /\b(one|two|three|four|five|six|ten|ek|teen|do(?=\s+(?:plate|dosa|biryani|paneer))|\d{1,3})\b/,
  )?.[1];
  const avoid = [
    ...text.matchAll(
      /(?:no |without |allergic to |avoid |free of )((?:tree[ _-])?[a-z]+)|((?:tree[ _-])?[a-z]+)[ -]free/g,
    ),
  ].map((m) => normalize(m[1] || m[2]));
  const mild = /less spicy|not spicy|mild|kam spicy|no spice/.test(text);
  if (mild && avoid.includes("spice")) avoid.splice(avoid.indexOf("spice"), 1);
  const spicy = !mild && /spicy|hot\b/.test(text);
  const cuisine = [...new Set(restaurants.map((r) => r.cuisine))].find((c) =>
    text.includes(c.toLowerCase().replace("desserts", "dessert")),
  );
  const diet = /jain/.test(text)
    ? "jain"
    : /\bveg(etarian)?\b/.test(text)
      ? "veg"
      : /eggetarian/.test(text)
        ? "eggetarian"
        : undefined;
  const tokens = words(
    text
      .replace(restaurant?.name.toLowerCase() || "", "")
      .replace(/(?:no|without|avoid|allergic to) \w+|\w+[ -]free/g, ""),
  ).filter((w) => names.has(w) && !["veg", "regular"].includes(w));
  return {
    text,
    limit,
    eta,
    restaurant,
    qty: quantities[count] || Number(count) || 1,
    avoid,
    mild,
    spicy,
    cuisine,
    diet,
    tokens,
  };
}
