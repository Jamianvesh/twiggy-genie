import { useCallback, useState } from "react";
import { events } from "../services/api";

/**
 * Sends a chat turn and streams the reply into state as it arrives.
 * `run` serialises actions so only one request is in flight at a time.
 */
export default function useGenie({ state, setState, refresh, notice, voice }) {
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action) => {
      if (busy) return;
      setBusy(true);
      try {
        await action();
        await refresh();
      } catch (e) {
        notice(e.message);
        await refresh().catch(() => {});
      } finally {
        setBusy(false);
      }
    },
    [busy, refresh, notice],
  );

  const send = useCallback(
    (input) =>
      run(async () => {
        const base = state.messages;
        const turn = { input, text: "", trace: [] };
        const render = () =>
          setState((prev) => ({
            ...prev,
            waiting: null,
            messages: [...base, { ...turn, trace: [...turn.trace] }],
          }));
        render();
        await events("chat", { message: input }, (e) => {
          if (e.tool) turn.trace.push(e.tool);
          if (e.chunk) turn.text += e.chunk;
          if (e.engine) turn.engine = e.engine;
          if (e.done) {
            turn.kind = e.done;
            turn.card = e.card;
            turn.chips = e.chips;
          }
          render();
        });
        if (voice && window.speechSynthesis)
          speechSynthesis.speak(
            new SpeechSynthesisUtterance(turn.text.replaceAll("**", "")),
          );
      }),
    [run, state, setState, voice],
  );

  return { busy, run, send };
}
