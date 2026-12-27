import { ask, info, refuse } from "../replies.js";
import { review } from "./checkout.js";

const UNSUPPORTED =
  /\b(?:pizza|burger|pasta|sushi|momos?|tacos?|sandwich|ice cream|coffee|tea|shawarma|fries|cake|pastry|donut|waffle|pancake|milkshake|smoothie)\b/;
const CLEAR =
  /clear (?:my |the )?cart|empty (?:my |the )?cart|remove (?:my |the )?(?:cart|everything|all items)/;
const CHECKOUT =
  /^(?:checkout|check out|preview|place (?:my |the )?order|order now)\b/;
const VIEW =
  /^(?:show|view|see|what.?s in|whats in)?\s*(?:my |the )?(?:cart|basket|bag)\b/;
const EDIT =
  /make (?:it|that)|change (?:the )?(?:quantity|qty)|set (?:the )?(?:quantity|qty) to|^(?:\d+|two|three) please|remove|^double|one more|another one|add (?:one|two|three|four|five|ek|do|teen|char|paanch|\d+) more|one less|decrease|reduce/;
const SWAP = /swap|replace|instead|less spicy/;
const ORDINAL = {
  first: 1,
  second: 2,
  third: 3,
  1: 1,
  2: 2,
  3: 3,
};

/** Reads the cart once per turn so later handlers can plan edits. */
export function loadCart(ctx) {
  ctx.current = ctx.call("view_cart");
  ctx.items = ctx.current.items;
}

/** "1", "second one": choose from the options Genie just offered. */
export function pickOption(ctx) {
  const { u, text, call } = ctx;
  const choice = text.match(
    /^(?:add |order |i will take |i want )?(?:the |option )?(first|second|third|1|2|3)(?: one| option)?[.! ]*$/,
  );
  if (choice && u.options) {
    const selected = u.options[ORDINAL[choice[1]] - 1];
    if (!selected) return ask("Which of the listed options should I add?");
    call("add_to_cart", selected);
    return review(ctx);
  }
  delete u.options;
}

export function unsupportedItems({ text }) {
  if (UNSUPPORTED.test(text))
    return refuse(
      "That isn’t on the menus near you. Want to see what’s available instead?",
      { chips: ["Pick for me", "Show South Indian options"] },
    );
}

/** Cart-level commands: clear, preview, and show. */
export function cartCommands(ctx) {
  const { text, items, plan, call } = ctx;
  if (CLEAR.test(text)) {
    for (const d of items)
      call("add_to_cart", { dish_id: d.id, quantity: 0, mode: "set" });
    return info("Your cart is empty. What next?", {
      chips: ["Pick for me", "Show my orders"],
    });
  }
  const wantsCheckout = CHECKOUT.test(text);
  const wantsCart =
    VIEW.test(text) ||
    (plan?.action === "view_cart" && /basket|cart|bag/.test(text));
  if (!wantsCheckout && !wantsCart) return;
  if (!items.length)
    return ask("Your cart is empty. What would you like to eat?", {
      chips: ["Pick for me", "Spicy under ₹300"],
    });
  if (wantsCheckout) return review(ctx);
  const { current } = ctx;
  return info(
    `Your cart from **${current.restaurant}**:\n` +
      items
        .map((d) => `• ${d.quantity} × ${d.name} · ₹${d.price * d.quantity}`)
        .join("\n") +
      `\n**Total ₹${current.total}** · about ${current.eta_minutes} min`,
    { chips: ["Checkout", "Make it two", "Clear cart"] },
  );
}

/**
 * Works out whether the message targets a cart line (for swaps and quantity
 * edits). Runs after the model plan has been merged into the context.
 */
export function resolveTarget(ctx) {
  const { text, items, tokens } = ctx;
  ctx.swap = Boolean(SWAP.test(text) && items.length);
  const matches = items.filter((d) =>
    tokens.some((t) => d.name.toLowerCase().includes(t)),
  );
  ctx.old =
    matches.length === 1 ? matches[0] : items.length === 1 ? items[0] : null;
}

/** "make it two", "remove the dosa", "one more", "double it". */
export function quantityEdit(ctx) {
  const { text, items, old, swap, qty, limit, current, call } = ctx;
  if (swap || !EDIT.test(text)) return;
  const dec = /one less|decrease|reduce|remove (?:one|1)\b/.test(text);
  const inc =
    /one more|another one|add (?:one|two|three|four|five|ek|do|teen|char|paanch|\d+) more/.test(
      text,
    );
  const removing = !dec && text.includes("remove");
  if (!items.length)
    return ask(
      "Your cart is empty, so there’s nothing to change. What would you like to order?",
    );
  if (!old)
    return ask(
      `Which dish should I ${removing ? "remove" : "change the quantity of"}?`,
    );
  let quantity = qty;
  if (removing) quantity = 0;
  else if (text.includes("double")) quantity = old.quantity * 2;
  else if (dec) quantity = Math.max(0, old.quantity - (qty > 1 ? qty : 1));
  else if (inc)
    quantity = old.quantity + (/another one|one more/.test(text) ? 1 : qty);
  if (quantity > 50) return refuse("I can add at most 50 portions of a dish.");
  if (
    limit != null &&
    current.total + (quantity - old.quantity) * old.price > limit
  )
    return refuse(
      `That would go over ₹${limit}, so I kept your cart unchanged.`,
    );
  const updated = call("add_to_cart", {
    dish_id: old.id,
    quantity,
    mode: "set",
  });
  return updated.items.length
    ? review(ctx)
    : info("Removed. Your cart is empty now.", {
        chips: ["Pick for me", "Show my orders"],
      });
}
