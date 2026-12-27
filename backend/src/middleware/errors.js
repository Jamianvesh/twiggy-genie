import { z } from "zod";

/** Last-resort error handler. Internals are logged but never sent to clients. */
export function errorHandler(err, req, res, next) {
  const invalid = err instanceof z.ZodError;
  const message = invalid
    ? err.issues[0].message
    : err.status && err.status < 500
      ? err.message
      : "Service error. Please retry.";
  if (!err.status && !invalid) console.error(err.name, err.code);
  if (res.headersSent)
    return res.end("data: " + JSON.stringify({ error: message }) + "\n\n");
  if (err.status === 401) res.set("WWW-Authenticate", "Bearer");
  res.status(err.status || (invalid ? 400 : 500)).json({ error: message });
}
