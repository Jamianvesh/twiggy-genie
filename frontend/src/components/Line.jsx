import React from "react";

/** A label and value on one row. */
export default function Line({ name, value }) {
  return (
    <div className="row">
      <span>{name}</span>
      <b>{value}</b>
    </div>
  );
}
