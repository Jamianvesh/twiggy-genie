import React from "react";
import { cities, diets } from "../../lib/constants";

/** Full profile editor: address, coordinates, diet, allergies and budget. */
export default function Preferences({ profile: p, submit, notify }) {
  function locate(e) {
    const form = e.currentTarget.form;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form.elements.lat.value = coords.latitude;
        form.elements.lng.value = coords.longitude;
      },
      () => notify("Location unavailable"),
    );
  }

  function onSubmit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const key of ["lat", "lng", "budget"])
      if (data[key]) data[key] = Number(data[key]);
      else delete data[key];
    data.allergens = data.allergens
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    submit(data);
  }

  return (
    <form onSubmit={onSubmit}>
      <label>
        City
        <select
          name="city"
          defaultValue={p.city}
          onChange={(e) => {
            const f = e.target.form;
            f.elements.lat.value = "";
            f.elements.lng.value = "";
          }}
        >
          {cities.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Address
        <input
          name="address"
          required
          maxLength={250}
          defaultValue={p.address}
        />
      </label>
      <small>ETA uses the city centre unless you set coordinates.</small>
      <div className="row">
        {["lat", "lng"].map((k) => (
          <label key={k}>
            {k === "lat" ? "Latitude" : "Longitude"}
            <input
              type="number"
              step="any"
              name={k}
              defaultValue={p[k] ?? ""}
            />
          </label>
        ))}
      </div>
      <button type="button" onClick={locate}>
        Use my location
      </button>
      <label>
        Diet
        <select name="diet" defaultValue={p.diet}>
          {Object.entries(diets).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        Allergies, comma separated
        <input
          name="allergens"
          placeholder="peanut, dairy, gluten…"
          defaultValue={p.allergens.join(", ")}
        />
      </label>
      <label>
        Default budget (₹)
        <input
          required
          name="budget"
          type="number"
          min="1"
          max="100000"
          defaultValue={p.budget}
        />
      </label>
      <small>Saving revokes group links and clears an incompatible cart.</small>
      <button className="primary">Save preferences</button>
    </form>
  );
}
