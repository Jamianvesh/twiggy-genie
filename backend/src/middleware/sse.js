// Server-sent events helper shared by the chat and live-update routes.
export function openStream(res) {
  res.set({
    "Content-Type": "text/event-stream",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  return (data) => res.write("data: " + JSON.stringify(data) + "\n\n");
}
