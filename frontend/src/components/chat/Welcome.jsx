import React from "react";
import {
  MessageSquareText,
  ShieldCheck,
  ListChecks,
  Truck,
  RotateCcw,
} from "lucide-react";
import bowl from "../../assets/bowl.svg";
import { mealOfDay } from "../../lib/constants";
import QuickSetup from "./QuickSetup";

const steps = [
  [MessageSquareText, "Tell Genie", "Say what you crave in your own words"],
  [ListChecks, "Review the cart", "See items, price and delivery time"],
  [ShieldCheck, "Say yes", "Nothing is ordered until you confirm"],
  [Truck, "Track live", "Updates arrive right here in the chat"],
];

/** Empty-chat landing: pitch, usual reorder, prompts, first-run setup, steps. */
export default function Welcome({
  send,
  profile,
  setup,
  saveSetup,
  skipSetup,
  busy,
  lastOrder,
}) {
  const meal = mealOfDay();
  const prompts = [
    [
      "🌶️",
      "Spicy under ₹300",
      "Ready within 30 minutes",
      "Order something spicy under ₹300 in 30 minutes",
    ],
    ["🥗", "Something light", "A mild lunch", "Get me a mild lunch"],
    ["🍨", "A sweet treat", "Desserts under ₹200", "Find a dessert under ₹200"],
    ["✨", "Pick for me", "A " + meal + " idea", "Recommend a " + meal],
  ];
  return (
    <div id="welcome">
      <div className="hero">
        <div>
          <span className="tag">✦ YOUR FOOD ASSISTANT</span>
          <h1>
            What are you
            <br />
            craving today?
          </h1>
          <p>
            Tell me your mood, budget or cravings. I’ll find safe matches for
            your diet and allergies, and check with you first.
          </p>
        </div>
        <img src={bowl} alt="A smiling bowl of noodles with chopsticks" />
      </div>
      {lastOrder && (
        <button
          className="usual-banner"
          disabled={busy}
          onClick={() => send("Reorder my usual")}
        >
          <RotateCcw />
          <span>
            <strong>Order your usual from {lastOrder.restaurant}</strong>
            <small>
              {lastOrder.items
                .map((d) => `${d.quantity} × ${d.name}`)
                .join(", ")}
            </small>
          </span>
          <b>₹{lastOrder.total} →</b>
        </button>
      )}
      <h3>Try asking Genie</h3>
      <div className="suggestions">
        {prompts.map(([emoji, title, note, prompt]) => (
          <button key={title} onClick={() => send(prompt)}>
            <span>{emoji}</span>
            {title}
            <small>{note}</small>
          </button>
        ))}
      </div>
      <p className="hinglish">
        Hinglish works too:{" "}
        <button onClick={() => send("kuch teekha 300 ke andar")}>
          “kuch teekha 300 ke andar”
        </button>
      </p>
      {setup && (
        <QuickSetup
          profile={profile}
          save={saveSetup}
          skip={skipSetup}
          busy={busy}
        />
      )}
      <h3>How it works</h3>
      <ol className="steps">
        {steps.map(([Icon, title, note]) => (
          <li key={title}>
            <Icon />
            <strong>{title}</strong>
            <small>{note}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
