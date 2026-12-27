import { KNOWN_ALLERGENS } from "../../commerce/catalog.js";
import { parse } from "../parse.js";
import {
  ask,
  info,
  mealOfDay,
  optionsReply,
  refuse,
  rupees,
} from "../replies.js";
import { review } from "./checkout.js";

const VAGUE =
  /^(?:something nice|something|kuch acha|anything good|surprise me)[?.! ]*$/;
const BROWSE =
  /show|suggest|recommend|pick for me|surprise me|options|find|list|menu|what can|what do|what.s available/;
const ORDERING = /order|add/;
const PLAN_BLOCKERS = /lunch|dinner|snack|breakfast|swap|replace|instead|from /;
const OPEN_ENDED =
  /lunch|dinner|breakfast|snack|recommend|surprise|anything|hungry|bhook|pick for me|light|healthy|cheap|sasta|quick|fast|\brain(?:y|ing)?\b|barish|\bcold\b|thand|\b(?:hot weather|summer|garmi|refreshing|cool)\b/;
const PICK_FOR_ME = /pick for me|surprise me|anything|hungry|bhook|recommend/;
const CUISINES =
  /\b(?:what|which|list|show|available)\b.*\bcuisines?\b|\bcuisines?\b.*(?:available|near|here|in)/;
const RESTAURANTS =
  /\b(?:list|show|find|what|which|open|nearby|available)\b.*\brestaurants?\b/;
const CLOSEST_ALTERNATIVES = /\b(maggie?|ramen|chowmein)\b/;

const MEAL_DISHES = {
  breakfast: /idli|dosa|upma/i,
  snack: /puri|chaat|pav|vada/i,
  lunch: /rice|biryani|khichdi|thali/i,
  dinner: /rice|biryani|khichdi|thali/i,
};
const COMFORT_DISHES = /vada|pakora|bhaji|puri|chaat|khichdi|upma|soup/i;
const SUMMER_DISHES = /salad|sprouts|custard|rasmalai|chaat/i;

function mealPreference(text) {
  if (/\b(?:rain|rainy|raining|barish|cold|thand)\b/.test(text))
    return COMFORT_DISHES;
  if (/\b(?:hot weather|summer|garmi|refreshing|cool)\b/.test(text))
    return SUMMER_DISHES;
  const meal =
    text.match(/breakfast|snack|lunch|dinner/)?.[0] ??
    (PICK_FOR_ME.test(text) ? mealOfDay() : null);
  return meal ? MEAL_DISHES[meal] : null;
}

function textPreference({ text, mild }) {
  if (/cheap|sasta|budget friendly|affordable/.test(text)) return "cheapest";
  if (/\b(?:quick|fast|jaldi|asap)\b/.test(text)) return "fastest";
  if (/light|healthy/.test(text)) return "light";
  return mild ? "mild" : undefined;
}

function dishScore(d, preference) {
  switch (preference) {
    case "cheapest":
      return -d.price;
    case "fastest":
      return -d.eta_minutes;
    case "light":
      return /salad|sprouts|idli|khichdi/i.test(d.name) ? 1 : 0;
    case "mild":
      return -d.spice_level;
    case "spicy":
      return d.spice_level;
    case "sweet":
      return /jamun|brownie|custard|rasmalai/i.test(d.name) ? 1 : 0;
    default:
      return 0;
  }
}

/** Vague requests get exactly one clarifying question. */
export function vagueRequest({ text }) {
  if (VAGUE.test(text))
    return ask("What dish or cuisine are you in the mood for?", {
      chips: ["Pick for me", "Spicy under ₹300", "Find a dessert"],
    });
}

/**
 * Merges an optional model plan into the context. A model may translate a
 * request ("kuch khaana") into a search, but it only ever proposes: the
 * result is shown as options and nothing is added without the user's pick.
 */
export function mergePlan(ctx) {
  const { plan, text } = ctx;
  ctx.browse = BROWSE.test(text) && !ORDERING.test(text);
  ctx.modelSuggestion = false;
  const plain =
    !ctx.tokens.length &&
    !ctx.cuisine &&
    !ctx.restaurant &&
    !ctx.diet &&
    !ctx.mild &&
    !ctx.spicy &&
    !PLAN_BLOCKERS.test(text);
  if (!plan || !plain) return;
  if (plan.action !== "search_restaurants" && plan.action !== "suggest") return;
  const inferred = parse(plan.query ?? "");
  if (inferred.tokens.length || inferred.cuisine) {
    ctx.tokens = inferred.tokens;
    ctx.cuisine = inferred.cuisine;
    ctx.modelSuggestion = true;
  } else if (plan.preference === "sweet") {
    ctx.cuisine = "Desserts";
    ctx.modelSuggestion = true;
  }
}

/** A conversational model reply for harmless off-topic chat (never a tool call). */
export function modelSmallTalk({ plan, tokens, cuisine, restaurant }) {
  if (plan?.action !== "smalltalk" || !plan.reply) return;
  if (tokens.length || cuisine || restaurant) return;
  const clean = plan.reply.replace(/https?:\/\/\S+|[`*_#>]/g, "").trim();
  if (!clean) return;
  return ask(
    clean.replace(/\?+/g, ".").slice(0, 280) +
      " Want me to find you something to eat?",
  );
}

function swapTokens(ctx) {
  const { text, old, mild } = ctx;
  ctx.tokens = parse(text.split(/\b(?:for|with|to)\b/).at(-1)).tokens.filter(
    (t) => !old.name.toLowerCase().includes(t) || !mild,
  );
  ctx.qty = old.quantity;
}

function unsupportedAllergenNote(avoid) {
  const unknown = avoid.filter((a) => !KNOWN_ALLERGENS.includes(a));
  return unknown.length
    ? ` I can only verify ${KNOWN_ALLERGENS.join(", ").replaceAll("_", " ")}, so I can’t guarantee “${unknown.join(", ")}” is absent and I’m skipping dishes rather than guess.`
    : "";
}

function noMatch(ctx, restaurants, filters) {
  const { u, items, swap, cuisine, qty, call, avoid } = ctx;
  const budgetNote =
    qty > 1
      ? ` Your saved budget is ${rupees(u.profile.budget)}. Totals above ₹2,000 need a second approval.`
      : "";
  if (cuisine && !restaurants.length && !items.length) {
    const available = call("search_restaurants", {
      ...filters,
      query: undefined,
    }).restaurants;
    const alternatives = [...new Set(available.map((r) => r.cuisine))]
      .filter((c) => c !== cuisine)
      .slice(0, 3);
    return refuse(
      `I couldn’t find a matching ${cuisine} dish in ${u.profile.city}.` +
        budgetNote +
        (alternatives.length
          ? ` Other available cuisines include ${alternatives.join(", ")}. Which would you like?`
          : " Would you like to try a different dish?"),
      { chips: alternatives.slice(0, 3) },
    );
  }
  return refuse(
    "No safe match for that request " +
      (items.length && !swap
        ? "at your cart’s restaurant"
        : `among open restaurants in ${u.profile.city}`) +
      ". I kept your diet, allergy and price limits." +
      unsupportedAllergenNote(avoid) +
      budgetNote +
      " Would you like a different dish?",
    {
      chips: items.length
        ? ["Pick for me", "Show my cart"]
        : ["Pick for me", "What cuisines are available?"],
    },
  );
}

/** Finds safe dishes for the request, then offers options or builds the cart. */
export function searchAndOrder(ctx) {
  const { u, text, items, current, old, swap, call, restaurant, eta, limit } =
    ctx;
  if (swap) {
    if (!old) return ask("Which cart item should I swap?");
    swapTokens(ctx);
  }
  let { tokens, cuisine, mild, spicy, diet, avoid } = ctx;
  if (restaurant && restaurant.city === u.profile.city && !restaurant.is_open)
    return refuse(
      `${restaurant.name} is currently closed, so it can’t take orders. Would you like an open ${restaurant.cuisine} restaurant instead?`,
      { chips: [`Show ${restaurant.cuisine} options`, "Pick for me"] },
    );
  if (/from .+ \d+\b/.test(text) && !restaurant && !limit)
    return ask(
      "I can’t find that exact restaurant. Which other restaurant or cuisine should I try?",
    );
  if (!swap && CUISINES.test(text)) {
    const { restaurants } = call("search_restaurants", {});
    const counts = new Map();
    for (const r of restaurants)
      counts.set(r.cuisine, (counts.get(r.cuisine) || 0) + 1);
    if (!counts.size)
      return refuse(
        `No open restaurants match your diet and allergies in ${u.profile.city} right now.`,
      );
    const list = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return info(
      `Open cuisines in ${u.profile.city} with safe dishes for you:\n` +
        list
          .map(
            ([name, n]) =>
              `• ${name} (${n} ${n === 1 ? "restaurant" : "restaurants"})`,
          )
          .join("\n"),
      { chips: list.slice(0, 4).map(([name]) => `Show ${name} options`) },
    );
  }
  if (!swap && !tokens.length && !restaurant && RESTAURANTS.test(text)) {
    const { restaurants } = call("search_restaurants", {
      cuisine,
      max_eta: eta,
      max_price: limit,
    });
    if (!restaurants.length)
      return refuse(
        `No open${cuisine ? " " + cuisine : ""} restaurants match your filters in ${u.profile.city}.`,
        { chips: ["What cuisines are available?", "Pick for me"] },
      );
    const top = restaurants.slice(0, 5);
    return info(
      `Top open${cuisine ? " " + cuisine : ""} restaurants in ${u.profile.city}:\n` +
        top
          .map(
            (r) =>
              `• ${r.name} (${r.id}) · ${r.cuisine} · ★${r.rating} · from ${rupees(r.min_price)} · ~${r.eta_minutes} min`,
          )
          .join("\n"),
      { chips: top.slice(0, 3).map((r) => `Show menu from ${r.id}`) },
    );
  }
  if (!ctx.tokens.length && !swap) {
    const alt = text.match(CLOSEST_ALTERNATIVES)?.[1];
    if (alt) {
      const label = alt.startsWith("maggi")
        ? "Maggi"
        : alt[0].toUpperCase() + alt.slice(1);
      ctx.tokens = ["noodles"];
      tokens = ctx.tokens;
      ctx.browse = true;
      ctx.substituteNote = `${label} isn’t on the local menus, but here are the closest noodle options near you:`;
    }
  }
  const unconstrained =
    !restaurant &&
    !tokens.length &&
    !/options/.test(text) &&
    !cuisine &&
    !mild &&
    !spicy &&
    !diet &&
    !limit &&
    !eta &&
    !OPEN_ENDED.test(text);
  if (unconstrained)
    return (
      modelSmallTalk(ctx) ??
      ask(
        "I couldn’t match that to a dish. Try something like “masala dosa”, “paneer under ₹300” or a cuisine such as South Indian. What are you in the mood for?",
        { chips: ["Pick for me", "Spicy under ₹300", "Find a dessert"] },
      )
    );
  const { qty } = ctx;
  if (qty > 50) return refuse("Please choose 50 portions or fewer.");
  if (items.length && !swap && eta && current.eta_minutes > eta)
    return refuse(
      "Your existing cart exceeds that delivery time. Clear the cart first to try another restaurant.",
    );
  const remaining =
    (limit ?? Infinity) - current.total + (swap ? old.quantity * old.price : 0);
  const filters = {
    query: tokens[0],
    diet,
    allergens: avoid,
    max_eta: eta,
    min_spice: spicy ? 4 : undefined,
    max_spice: mild ? (swap ? old.spice_level - 1 : 2) : undefined,
    max_price:
      limit != null ? Math.max(0, Math.floor(remaining / qty)) : undefined,
  };
  const { restaurants } = call("search_restaurants", { ...filters, cuisine });
  const candidates = [];
  for (const r of restaurants) {
    if (restaurant && r.id !== restaurant.id) continue;
    if (
      items.length &&
      (!swap || items.length > 1) &&
      items[0].restaurant_id !== r.id
    )
      continue;
    const menu = call("get_menu", { ...filters, restaurant_id: r.id }).dishes;
    for (const d of menu) {
      if (
        tokens.every((t) => d.name.toLowerCase().includes(t)) &&
        (!swap || d.id !== old.id) &&
        (!/\bnonveg\b/.test(text) || d.veg_type === "nonveg")
      )
        candidates.push({ ...d, restaurant: r.name });
    }
  }
  const cap =
    u.profile.budget - current.total + (swap ? old.quantity * old.price : 0);
  const preferred = mealPreference(text);
  const preference =
    ctx.plan?.preference && ctx.plan.preference !== "rating"
      ? ctx.plan.preference
      : textPreference(ctx);
  const priority = (d) =>
    preferred ? Number(preferred.test(d.name)) : dishScore(d, preference);
  candidates.sort(
    (a, b) =>
      Number(a.price * qty > cap) - Number(b.price * qty > cap) ||
      priority(b) - priority(a) ||
      b.rating - a.rating ||
      a.eta_minutes - b.eta_minutes,
  );
  const selected = candidates[0];
  if (!selected) return noMatch(ctx, restaurants, filters);
  if (ctx.browse || ctx.modelSuggestion) {
    const seen = new Set();
    const diverse = [];
    const rest = [];
    for (const d of candidates) {
      const base = d.name.replace(/\s*\([^)]*\)$/, "").toLowerCase();
      if (!seen.has(base)) {
        seen.add(base);
        diverse.push(d);
      } else {
        rest.push(d);
      }
    }
    const top = [...diverse, ...rest].slice(0, 3);
    u.options = top.map((d) => ({ dish_id: d.id, quantity: qty }));
    return optionsReply(top, qty, ctx.substituteNote);
  }
  call("add_to_cart", {
    dish_id: selected.id,
    quantity: qty,
    replace_dish_id: swap ? old.id : undefined,
  });
  return review(ctx);
}
