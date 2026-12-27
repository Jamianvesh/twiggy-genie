import React from "react";
import { SlidersHorizontal, MapPin } from "lucide-react";
import { diets, label } from "../../lib/constants";

/** Compact summary of the diet, allergy and budget rules Genie enforces. */
export default function PreferencesCard({ profile: p, open }) {
  return (
    <section className="panel prefs">
      <div className="bar">
        <SlidersHorizontal />
        <strong>Safety rules</strong>
        <div className="stretch" />
        <button id="edit" onClick={() => open("Delivery & preferences")}>
          Edit
        </button>
      </div>
      <div id="settings">
        <div className="pills static">
          <span className="pill on">{diets[p.diet]}</span>
          {p.allergens.map((a) => (
            <span key={a} className="pill danger">
              No {label(a)}
            </span>
          ))}
          <span className="pill">Budget ₹{p.budget}</span>
        </div>
        <small className="address">
          <MapPin /> {p.address}, {p.city}
        </small>
      </div>
    </section>
  );
}
