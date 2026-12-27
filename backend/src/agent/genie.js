import { createContext } from "./context.js";
import { confirmPending, declinePending } from "./handlers/checkout.js";
import { guardrails, smallTalk } from "./handlers/conversation.js";
import { profileCommands } from "./handlers/profile.js";
import { orderCommands, reorder } from "./handlers/orders.js";
import {
  cartCommands,
  loadCart,
  pickOption,
  quantityEdit,
  resolveTarget,
  unsupportedItems,
} from "./handlers/cart.js";
import { mergePlan, searchAndOrder, vagueRequest } from "./handlers/search.js";

/**
 * Genie's turn pipeline. Each handler either returns a reply (ending the
 * turn) or returns nothing so the next one runs. Order matters:
 *
 *  1. consent   a "yes" only ever acts on a pending confirmation
 *  2. safety    injection attempts are refused before anything else is read
 *  3. chat      greetings, help, profile changes, order tracking and history
 *  4. cart      edits and checkout, always on a freshly read cart
 *  5. search    find safe dishes, then offer options or build the cart
 *
 * Checkout itself is code, never the model: place_order only runs from
 * confirmPending, using the confirmation id stored by preview_order.
 */
const pipeline = [
  confirmPending,
  declinePending,
  guardrails,
  smallTalk,
  profileCommands,
  orderCommands,
  loadCart,
  pickOption,
  unsupportedItems,
  cartCommands,
  reorder,
  vagueRequest,
  mergePlan,
  resolveTarget,
  quantityEdit,
  searchAndOrder,
];

export function answer(u, input, trace, plan) {
  const ctx = createContext(u, input, trace, plan);
  for (const handler of pipeline) {
    const result = handler(ctx);
    if (result) return result;
  }
  throw new Error("Genie pipeline ended without a reply");
}
