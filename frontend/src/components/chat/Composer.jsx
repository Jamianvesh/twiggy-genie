import React, { useState } from "react";
import { Mic, ArrowUp } from "lucide-react";

/** Text input with voice dictation and a send button. */
export default function Composer({ busy, send, notice }) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);

  function dictate() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech)
      return notice("Voice input needs a supported browser such as Chrome.");
    const recognition = new Speech();
    recognition.lang = "en-IN";
    recognition.onresult = (e) => setInput(e.results[0][0].transcript);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => notice("Check your microphone permissions.");
    recognition.start();
    setListening(true);
  }

  function submit(e) {
    e.preventDefault();
    if (busy || !input.trim()) return;
    send(input);
    setInput("");
  }

  return (
    <form id="composer" onSubmit={submit}>
      <input
        aria-label="Message Genie"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        maxLength={600}
        required
        placeholder={
          listening ? "Listening…" : "Ask Genie for anything delicious…"
        }
        autoComplete="off"
      />
      <button
        id="mic"
        type="button"
        disabled={listening}
        title="Speak your order"
        aria-label="Voice input"
        onClick={dictate}
      >
        <Mic />
      </button>
      <button className="primary" disabled={busy} aria-label="Send">
        <ArrowUp />
      </button>
    </form>
  );
}
