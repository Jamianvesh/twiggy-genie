import React, { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { allergenChoices, cities, diets, label } from "../../lib/constants";

/** First-visit personalisation: city, diet, allergies and budget in one step. */
export default function QuickSetup({ profile, save, skip, busy }) {
  const [form, setForm] = useState({
    city: profile.city,
    diet: profile.diet,
    allergens: profile.allergens,
    budget: profile.budget,
  });
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const toggle = (a) =>
    set({
      allergens: form.allergens.includes(a)
        ? form.allergens.filter((x) => x !== a)
        : [...form.allergens, a],
    });

  return (
    <form
      className="setup"
      onSubmit={(e) => {
        e.preventDefault();
        save({ ...form, budget: Number(form.budget) || profile.budget });
      }}
    >
      <div className="setup-head">
        <Sparkles />
        <div>
          <strong>Make Genie yours in 10 seconds</strong>
          <small>
            I’ll apply this to every dish I suggest. Change it anytime.
          </small>
        </div>
      </div>
      <div className="setup-grid">
        <label>
          City
          <select
            value={form.city}
            onChange={(e) => set({ city: e.target.value })}
          >
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Budget per order (₹)
          <input
            type="number"
            min="1"
            max="100000"
            required
            value={form.budget}
            onChange={(e) => set({ budget: e.target.value })}
          />
        </label>
      </div>
      <fieldset>
        <legend>I eat</legend>
        <div className="pills">
          {Object.entries(diets).map(([key, name]) => (
            <button
              type="button"
              key={key}
              aria-pressed={form.diet === key}
              className={form.diet === key ? "pill on" : "pill"}
              onClick={() => set({ diet: key })}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Allergic to</legend>
        <div className="pills">
          {allergenChoices.map((a) => (
            <button
              type="button"
              key={a}
              aria-pressed={form.allergens.includes(a)}
              className={form.allergens.includes(a) ? "pill on" : "pill"}
              onClick={() => toggle(a)}
            >
              {form.allergens.includes(a) && <Check />}
              {label(a)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="setup-actions">
        <button className="primary" disabled={busy}>
          Save and start
        </button>
        <button type="button" className="quiet" onClick={skip}>
          Skip for now
        </button>
      </div>
    </form>
  );
}
