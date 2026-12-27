import { KNOWN_ALLERGENS, centers, normalize } from "../../commerce/catalog.js";
import { patchProfile } from "../../commerce/profile.js";
import { info, profileSummary, rupees } from "../replies.js";

const DIET =
  /^(?:i(?:’|')?m|i am|im|make me|switch to|my diet is|set (?:my )?diet to) (?:a |an )?(vegetarian|veg|jain|eggetarian|nonveg)[.! ]*$/;
const ALLERGY =
  /^(?:i(?:’|')?m|i am|im) (?:also )?(?:allergic|intolerant) to ([a-z_ ,&-]+?)[.! ]*$/;
const REMOVE_ALLERGY =
  /^(?:remove|clear|delete|i(?:’|')?m no longer allergic to|i am no longer allergic to)\b.*\b(?:allerg\w*)/;
const BUDGET =
  /^(?:set |change |update )?(?:my )?(?:default )?budget (?:to|is|=)?\s*(?:₹|rs\.?|inr)?\s*(\d{1,6})[.! ]*$/;
const CITY =
  /^(?:i(?:’|')?m in|i am in|i live in|change city to|switch city to|set city to|deliver to|move to) ([a-z]+)[.! ]*$/;

const dietName = (d) => (d === "nonveg" ? "non-veg" : d);

function saved(u, change, patch, extra = "") {
  const { cartCleared } = patchProfile(u, patch);
  return info(
    `${change}.${cartCleared ? " I emptied your cart because it no longer fits." : ""}${extra}\n\n` +
      profileSummary(u.profile),
    { chips: ["Pick for me", "Show my cart"] },
  );
}

/**
 * Lets users change their saved profile in chat. Adding safety limits is
 * instant; removing an allergy is left to the Preferences screen so a casual
 * message can never loosen a safety rule.
 */
export function profileCommands({ u, text }) {
  let match = text.match(DIET);
  if (match)
    return saved(u, `Done. I’ll plan for a ${dietName(match[1])} diet`, {
      diet: match[1],
    });
  match = text.match(ALLERGY);
  if (match) {
    const named = match[1]
      .split(/\s*(?:,|and|or|&)\s*/)
      .map(normalize)
      .filter(Boolean);
    const known = named.filter((a) => KNOWN_ALLERGENS.includes(a));
    const unknown = named.filter((a) => !KNOWN_ALLERGENS.includes(a));
    if (!known.length)
      return info(
        `I can only verify these allergens: ${KNOWN_ALLERGENS.join(", ").replaceAll("_", " ")}. I can’t check “${unknown.join(", ")}”, so I won’t pretend to. If it’s serious, please check with the restaurant.`,
      );
    return saved(
      u,
      `Noted. I’ll avoid ${known.join(", ").replaceAll("_", " ")} in everything I suggest`,
      { allergens: [...new Set([...u.profile.allergens, ...known])] },
      unknown.length ? ` I can’t verify ${unknown.join(", ")}.` : "",
    );
  }
  if (REMOVE_ALLERGY.test(text))
    return info(
      "To keep you safe, allergies can only be removed from Preferences (top right). Open Preferences and edit your allergies there.",
    );
  match = text.match(BUDGET);
  if (match) {
    const budget = Number(match[1]);
    if (budget < 1) return info("Please choose a budget of at least ₹1.");
    return saved(u, `Budget set to ${rupees(budget)}`, { budget });
  }
  match = text.match(CITY);
  if (match) {
    const city = Object.keys(centers).find((c) => c.toLowerCase() === match[1]);
    if (!city) return;
    return saved(u, `Switched your delivery city to ${city}`, {
      city,
      lat: undefined,
      lng: undefined,
    });
  }
}
