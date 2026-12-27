import { Router } from "express";
import { tools, invoke } from "../mcp/tools.js";
import { save } from "../storage.js";

const router = Router();

// Same typed tools as the MCP server, exposed over plain HTTP for the UI and tests.
router.post("/tools/:name", async (req, res) => {
  const { name } = req.params;
  const result = invoke(req.record.user, name, req.body);
  if (tools[name].write) await save(req.record);
  res.json(result);
});

export default router;
