import { useEffect } from "react";
import { events } from "../services/api";
import { isActive, stageLabels } from "../lib/constants";

/**
 * Streams order-status and group-cart changes into the chat while an order
 * is in flight or a group invite is open. Status changes appear as messages.
 */
export default function useLiveUpdates(state, setState, notice) {
  const watching = state?.orders.some(isActive) || Boolean(state?.group);

  useEffect(() => {
    if (!watching) return;
    const controller = new AbortController();
    let timer;

    const merge = (prev, update) => {
      const changes = update.orders.filter((o) =>
        prev.orders.some(
          (p) => p.order_id === o.order_id && p.status !== o.status,
        ),
      );
      const cartChanged =
        JSON.stringify(update.cart) !== JSON.stringify(prev.cart);
      return {
        ...prev,
        waiting: cartChanged ? null : prev.waiting,
        cart: update.cart,
        orders: [
          ...update.orders,
          ...prev.orders.filter(
            (o) => !update.orders.some((n) => n.order_id === o.order_id),
          ),
        ],
        messages: [
          ...prev.messages,
          ...changes.map((o) => ({
            kind: "update",
            text: `Order #${o.order_id} · ${stageLabels[o.status] ?? o.status}`,
          })),
        ],
      };
    };

    function listen() {
      events(
        "events",
        null,
        (u) => setState((prev) => merge(prev, u)),
        controller.signal,
      )
        .catch(() => {
          if (!controller.signal.aborted)
            notice("Reconnecting to order updates…");
        })
        .finally(() => {
          if (!controller.signal.aborted) timer = setTimeout(listen, 1500);
        });
    }
    listen();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [watching, setState, notice]);
}
