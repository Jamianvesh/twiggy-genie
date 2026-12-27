import React from "react";
import Line from "../Line";
import OrderTracker from "../OrderTracker";
import { isActive } from "../../lib/constants";

/** Order history with live progress, cancel (while eligible) and reorder. */
export default function Orders({ orders, send, close }) {
  if (!orders.length)
    return <p className="muted">Your first order will appear here.</p>;
  const ask = (message) => {
    close(null);
    send(message);
  };
  return orders.map((o) => (
    <article key={o.order_id} className="order">
      <Line name={"#" + o.order_id} value={"₹" + o.total} />
      <small>{o.restaurant}</small>
      <OrderTracker status={o.status} />
      <ul>
        {o.items.map((d) => (
          <li key={d.id}>
            {d.quantity} × {d.name}
          </li>
        ))}
      </ul>
      <div className="row">
        {["PLACED", "ACCEPTED"].includes(o.status) && (
          <button onClick={() => ask("Cancel order " + o.order_id)}>
            Cancel order
          </button>
        )}
        {!isActive(o) && o.status === "DELIVERED" && (
          <button onClick={() => ask("Reorder my usual")}>Order again</button>
        )}
      </div>
    </article>
  ));
}
