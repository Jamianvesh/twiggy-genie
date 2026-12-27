import {
  ask,
  info,
  ordersReply,
  refuse,
  reply,
  statusReply,
  rupees,
} from "../replies.js";
import { status } from "../../commerce/orders.js";
import { review } from "./checkout.js";

const ORDER_ID = /[a-f0-9]{16}/;
const CANCEL = /\bcancel (?:my |the |this )?(?:last |latest )?order\b/;
const TRACK = /\b(?:track|status|where is|where.s (?:my )?(?:food|order))\b/;
const WHEN = /\b(?:eta|how long|when will|kab)\b/;
const HISTORY =
  /\b(?:my orders|past orders|order history|previous orders|what did i (?:order|eat))\b/;
const REORDER =
  /\b(?:my usual|the usual|usual order|order again|reorder|same as (?:last time|before)|repeat (?:my )?(?:last )?order)\b/;

const active = (o) => !["DELIVERED", "CANCELLED"].includes(o.status);

/** Tracking, cancelling and listing past orders. */
export function orderCommands(ctx) {
  const { u, text, plan, call, tokens } = ctx;
  if (HISTORY.test(text)) {
    if (!u.orders.length)
      return info(
        "You haven’t placed any orders yet. Tell me what you’re craving!",
      );
    return ordersReply(
      u.orders.slice(0, 5).map((o) => ({ ...o, status: status(o) })),
    );
  }
  const wantsCancel = CANCEL.test(text);
  const wantsStatus =
    TRACK.test(text) ||
    (!tokens.length && WHEN.test(text)) ||
    (plan?.action === "track_order" &&
      /deliver|order|courier|rider|kab|pahuncha/.test(text));
  if (!wantsCancel && !wantsStatus) return;
  if (!u.orders.length)
    return info(
      "You don’t have any orders yet. Tell me what you’re craving and I’ll set one up.",
    );
  const id = text.match(ORDER_ID)?.[0];
  const order = call("track_order", id ? { order_id: id } : {});
  if (!wantsCancel) return statusReply(order);
  if (!["PLACED", "ACCEPTED"].includes(order.status))
    return refuse(
      `Order #${order.order_id} is already ${order.status.replaceAll("_", " ").toLowerCase()}, so I can’t cancel it. Orders can only be cancelled before preparation starts.`,
    );
  u.waiting = "cancel";
  u.pendingCancel = order.order_id;
  return reply(
    "question",
    `Cancel order #${order.order_id} (${order.items.map((d) => d.quantity + " × " + d.name).join(", ")}, ${rupees(order.total)})? Reply yes to cancel it, or no to keep it.`,
  );
}

/** Rebuilds the last order into the cart and shows a fresh preview. */
export function reorder(ctx) {
  const { u, text, items, call } = ctx;
  if (!REORDER.test(text)) return;
  const last = u.orders.find((o) => !o.cancelled);
  if (!last)
    return ask(
      "You have no past order to repeat yet. What would you like to try?",
    );
  if (items.length)
    return ask(
      "Your cart already has items. Should I clear it before reordering?",
    );
  const skipped = [];
  let reason = "";
  for (const d of last.items) {
    try {
      call("add_to_cart", { dish_id: d.id, quantity: d.quantity });
    } catch (e) {
      if (!e.status) throw e;
      skipped.push(d.name);
      reason = e.message;
    }
  }
  if (skipped.length === last.items.length)
    return refuse(`I couldn’t repeat that order: ${reason.toLowerCase()}.`);
  return review(
    ctx,
    skipped.length
      ? `I left out ${skipped.join(", ")} (${reason.toLowerCase()}).`
      : "Your usual, coming right up.",
  );
}
