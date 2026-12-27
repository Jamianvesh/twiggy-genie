import React from "react";
import OrderTracker from "../OrderTracker";
import { stageLabels } from "../../lib/constants";

/** Pinned live status of the most recent order (pushed by the server). */
export default function LiveOrder({ order }) {
  if (!order) return <div id="tracking" />;
  return (
    <div id="tracking" className="panel live">
      <strong>
        Latest order · {stageLabels[order.status] ?? order.status}
      </strong>
      <small>
        #{order.order_id} · {order.restaurant} · ₹{order.total}
      </small>
      <OrderTracker status={order.status} />
    </div>
  );
}
