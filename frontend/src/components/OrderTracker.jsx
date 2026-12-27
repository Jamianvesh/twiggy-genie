import React from "react";
import { Check } from "lucide-react";
import { stageLabels, stages } from "../lib/constants";

/** Five-step delivery progress. Shows a badge instead when cancelled. */
export default function OrderTracker({ status }) {
  if (status === "CANCELLED")
    return <span className="badge danger">Cancelled</span>;
  const current = stages.indexOf(status);
  return (
    <ol className="tracker" aria-label={"Order status: " + stageLabels[status]}>
      {stages.map((stage, i) => (
        <li
          key={stage}
          className={i < current ? "done" : i === current ? "now" : ""}
        >
          <span className="dot">{i < current ? <Check /> : i + 1}</span>
          <small>{stageLabels[stage]}</small>
        </li>
      ))}
    </ol>
  );
}
