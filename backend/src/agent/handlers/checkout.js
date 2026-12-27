import { ask, info, reply, previewReply, rupees } from "../replies.js";

const YES =
  /^(?:(?:yes|yep|yeah|yup|sure|confirm|haan|han|ha)(?:[ ,]+(?:please|place (?:it|the order|order)|confirm|go ahead|do it))?|place it|place the order|go ahead|confirm order|ji haan)[.! ]*$/;
const NO =
  /^(?:no|nope|nah|nahi|stop|don[’']?t order|not now|never ?mind|abort)[.! ]*$/;

/** Shows the order preview and arms the single-use confirmation. */
export function review(ctx, note) {
  const preview = ctx.call("preview_order");
  ctx.u.waiting = "yes";
  return previewReply(preview, note);
}

/** Handles an explicit "yes" for a pending order or cancellation. */
export function confirmPending({ u, text, call }) {
  if (!YES.test(text)) return;
  if (u.waiting === "cancel" && u.pendingCancel) {
    const order = call("cancel_order", { order_id: u.pendingCancel });
    delete u.pendingCancel;
    delete u.waiting;
    return reply(
      "cancelled",
      `Done. Order #${order.order_id} is cancelled. Your cart is untouched.`,
    );
  }
  if (!u.waiting || !u.preview)
    return ask(
      "There’s nothing waiting for confirmation. What would you like to eat?",
    );
  const result = call("place_order", {
    confirmation_id: u.preview.confirmation_id,
    confirm_high_value: u.waiting === "again",
  });
  if (result.status === "RECONFIRM_REQUIRED") {
    u.waiting = "again";
    const reason =
      result.total > 2000
        ? "above ₹2,000"
        : `above your ${rupees(u.profile.budget)} budget`;
    return reply(
      "reconfirm",
      `This order is ${rupees(result.total)}, which is ${reason}. Are you sure? Reply yes again to place it.`,
    );
  }
  return reply(
    "placed",
    `Order #${result.order_id} placed for ${rupees(result.total)} from ${result.restaurant}. ` +
      `Estimated arrival is about ${result.eta_minutes} min. I’ll post live updates here.`,
    { chips: ["Track my order", "Order something else"] },
  );
}

/**
 * Anything other than "yes" cancels a pending confirmation. A plain "no"
 * gets an acknowledgement; other messages continue through the pipeline.
 */
export function declinePending({ u, text }) {
  const waiting = u.waiting;
  if (waiting) delete u.preview;
  delete u.waiting;
  delete u.pendingCancel;
  if (!NO.test(text) && !(waiting && /^cancel[.! ]*$/.test(text))) return;
  if (waiting === "cancel") return info("Okay, I’ll keep your order as it is.");
  return info(
    waiting
      ? "Okay, I’ve stopped checkout. Your cart is unchanged."
      : "No problem. Tell me whenever you’re hungry.",
    { chips: ["Pick for me", "Show my cart"] },
  );
}
