import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { answer } from "../agent/genie.js";
import { interpret } from "../agent/model.js";
import { cart } from "../commerce/orders.js";
import { openStream } from "../middleware/sse.js";
import { save } from "../storage.js";

const router = Router();
const message = z.string().trim().min(1).max(600);
const CHUNK = /.{1,18}(?:\s|$)|\S+\s*/gs;

const limiter = rateLimit({ windowMs: 60000, limit: 120 });

/**
 * One chat turn: interpret (optional model), run Genie's policy pipeline,
 * persist, then stream tool calls, text chunks and a final summary event.
 */
router.post("/chat", limiter, async (req, res) => {
  const input = message.parse(req.body.message);
  const send = openStream(res);
  const record = req.record;
  const original = structuredClone(record.user);
  const trace = [];
  const { plan, engine, usage } = await interpret(record.user, input);
  let result;
  try {
    result = answer(
      record.user,
      input,
      (name, args) => {
        const step = { name, args: { ...args } };
        delete step.args.confirmation_id;
        trace.push(step);
        send({ tool: step, engine });
      },
      plan,
    );
  } catch (e) {
    // Roll back any partial change, then explain in plain language.
    record.user = original;
    delete original.waiting;
    result = {
      kind: "refusal",
      text: e.status
        ? e.message + ". Nothing was changed."
        : "Sorry, I couldn’t work that out. Could you rephrase it, for example “2 masala dosas under ₹300”?",
    };
  }
  const u = record.user;
  u.messages = [...u.messages, { input, ...result, trace, engine }].slice(-25);
  await save(record);
  for (const chunk of result.text.match(CHUNK) || []) {
    send({ chunk });
    if (!process.env.TEST_DB) await new Promise((done) => setTimeout(done, 18));
  }
  send({
    done: result.kind,
    cart: cart(u),
    engine,
    usage,
    card: result.card,
    chips: result.chips,
    waiting: u.waiting ?? null,
  });
  res.end();
});

export default router;
