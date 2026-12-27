import React, { useEffect, useRef } from "react";
import {
  Volume2,
  VolumeX,
  SquarePen,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Composer from "./Composer";
import Message from "./Message";
import Welcome from "./Welcome";

const waitingLabels = {
  yes: ["Yes, place order", "Not now"],
  again: ["Yes, confirm total", "Not now"],
  cancel: ["Yes, cancel order", "Keep order"],
};

/** Streaming conversation with Genie, quick replies and the confirmation buttons. */
export default function Chat({
  state,
  send,
  busy,
  reset,
  voice,
  setVoice,
  notice,
  setup,
}) {
  const feed = useRef();
  const { messages, waiting, orders } = state;
  const last = messages.at(-1);
  const chips = !busy && last?.chips?.length ? last.chips : [];

  useEffect(() => {
    if (messages.length || waiting)
      feed.current.scrollTop = feed.current.scrollHeight;
    else feed.current.scrollTop = 0;
  }, [messages, waiting]);

  return (
    <section className="chat panel">
      <div className="bar">
        <span className="genie">
          <Sparkles />
        </span>
        <div>
          <strong>Genie</strong>
          <small className="online">
            ● Online
            <span className="hide-sm"> · asks before every order</span>
          </small>
        </div>
        <div className="stretch" />
        <button
          id="sound"
          title="Read replies aloud"
          aria-label="Read replies aloud"
          aria-pressed={voice}
          onClick={() => {
            if (voice) window.speechSynthesis?.cancel();
            setVoice(!voice);
          }}
        >
          {voice ? <Volume2 /> : <VolumeX />}
        </button>
        <button id="fresh" disabled={busy} onClick={reset}>
          <SquarePen />
          New chat
        </button>
      </div>
      <div id="feed" ref={feed} aria-live="polite">
        {!messages.length && (
          <Welcome
            send={send}
            busy={busy}
            profile={state.profile}
            lastOrder={orders.find((o) => !o.cancelled)}
            {...setup}
          />
        )}
        <div id="messages">
          {messages.map((turn, i) => (
            <Message
              key={i}
              turn={turn}
              isLast={i === messages.length - 1 && !waiting}
              orders={orders}
              send={send}
            />
          ))}
          {waiting && !busy && (
            <div className="row choices">
              <button className="primary" onClick={() => send("yes")}>
                {waitingLabels[waiting][0]}
              </button>
              <button onClick={() => send("no")}>
                {waitingLabels[waiting][1]}
              </button>
            </div>
          )}
          {chips.length > 0 && (
            <div className="row chips">
              {chips.map((chip) => (
                <button key={chip} onClick={() => send(chip)}>
                  {chip}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <Composer busy={busy} send={send} notice={notice} />
      <div className="note">
        <ShieldCheck /> Genie never places an order without your explicit yes
      </div>
    </section>
  );
}
