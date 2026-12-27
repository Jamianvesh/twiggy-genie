import express from "express";
import helmet from "helmet";
import { fileURLToPath } from "node:url";
import { authenticate } from "./storage.js";
import { mcp } from "./mcp/http.js";
import { errorHandler } from "./middleware/errors.js";
import publicRoutes from "./routes/public.js";
import accountRoutes from "./routes/account.js";
import groupRoutes from "./routes/group.js";
import toolRoutes from "./routes/tools.js";
import chatRoutes from "./routes/chat.js";
import eventRoutes from "./routes/events.js";

const app = express();
export default app;

if (process.env.VERCEL) app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": null },
    },
  }),
  express.json({ limit: "16kb" }),
  express.static(
    fileURLToPath(new URL("../../frontend/dist/", import.meta.url)),
  ),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
);

// Public: sign-up, login and the evaluation token.
app.use("/api", publicRoutes);

// MCP endpoint (Streamable HTTP, stateless, bearer token per user).
app.post("/mcp", authenticate, mcp);
app.all("/mcp", authenticate, (req, res) =>
  res.set("Allow", "POST").sendStatus(405),
);

// Everything below requires a valid bearer token.
app.use("/api", authenticate);
app.use(
  "/api",
  accountRoutes,
  groupRoutes,
  toolRoutes,
  chatRoutes,
  eventRoutes,
);

app.use(errorHandler);
