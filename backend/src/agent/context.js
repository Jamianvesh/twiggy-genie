import { invoke } from "../mcp/tools.js";
import { parse } from "./parse.js";

/**
 * Builds the per-turn context shared by every handler.
 * Handlers read parsed constraints from it and call tools only through
 * `call`, so every tool use is traced and validated by the typed schemas.
 */
export function createContext(u, input, trace, plan) {
  const call = (name, args = {}) => {
    trace(name, args);
    return invoke(u, name, args);
  };
  return { u, input, plan, call, ...parse(input) };
}
