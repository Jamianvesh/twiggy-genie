import React from "react";
import { Wrench } from "lucide-react";

const friendly = (name) => name.replaceAll("_", " ");

/** Collapsible list of the MCP tools Genie called for this reply. */
export default function ToolTrace({ trace, engine }) {
  if (!trace?.length) return null;
  return (
    <details className="trace">
      <summary>
        <Wrench />
        {trace.length} tool {trace.length === 1 ? "call" : "calls"}
        {engine && <span className="engine">{engine}</span>}
      </summary>
      <ol>
        {trace.map(({ name, args }, i) => (
          <li key={i}>
            <b>{friendly(name)}</b>
            <code>{JSON.stringify(args)}</code>
          </li>
        ))}
      </ol>
    </details>
  );
}
