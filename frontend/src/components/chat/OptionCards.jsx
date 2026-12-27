import React from "react";
import { Flame, Clock, Star, Leaf, Drumstick } from "lucide-react";

const spiceLabel = (level) =>
  ["Mild", "Mild", "Medium", "Spicy", "Hot"][
    Math.max(1, Math.min(5, level)) - 1
  ];

/** Tappable dish suggestions. Choosing one sends its number back to Genie. */
export default function OptionCards({ options, active, send }) {
  return (
    <div className="options">
      {options.map((d, i) => (
        <button
          key={d.name + i}
          className="option"
          disabled={!active}
          onClick={() => send(String(i + 1))}
        >
          <span className="option-number">{i + 1}</span>
          <span className="option-body">
            <strong>{d.name}</strong>
            {d.restaurant && (
              <small className="option-restaurant">{d.restaurant}</small>
            )}
            <span className="meta">
              <span className={"diet " + d.veg_type}>
                {d.veg_type === "veg" ? <Leaf /> : <Drumstick />}
              </span>
              <span title="Spice level">
                <Flame /> {spiceLabel(d.spice_level)}
              </span>
              <span title="Rating">
                <Star /> {d.rating}
              </span>
              <span title="Delivery time">
                <Clock /> {d.eta_minutes} min
              </span>
            </span>
          </span>
          <span className="option-side">
            <b className="price">₹{d.price}</b>
            {active && <span className="option-add">Add +</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
