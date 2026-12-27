import React from "react";
import { Copy, LogOut } from "lucide-react";
import { api } from "../../services/api";

export default function Account({ copy, run }) {
  const signOut = () =>
    run(async () => {
      await api("logout", {});
      localStorage.removeItem("token");
      location.reload();
    });
  return (
    <>
      <p>
        Use this token as the bearer token to connect Claude Desktop, Cursor or
        MCP Inspector to <code>{location.origin}/mcp</code>.
      </p>
      <button onClick={() => copy(localStorage.token)}>
        <Copy /> Copy MCP bearer token
      </button>
      <button onClick={signOut}>
        <LogOut /> Sign out
      </button>
    </>
  );
}
