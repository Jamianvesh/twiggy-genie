import React from "react";
import { Sparkles } from "lucide-react";
import Markdown from "../../lib/Markdown";
import OrderTracker from "../OrderTracker";
import OptionCards from "./OptionCards";
import ToolTrace from "./ToolTrace";

function Typing() {
  return (
    <span className="typing" aria-label="Genie is typing">
      <i />
      <i />
      <i />
    </span>
  );
}

function StatusCard({ card, orders }) {
  // Prefer the live status over the snapshot saved with the message.
  const live = orders.find((o) => o.order_id === card.order_id);
  return (
    <div className="status-card">
      <OrderTracker status={live?.status ?? card.status} />
    </div>
  );
}

/** One chat turn: the user's message, Genie's tool trace and Genie's reply. */
export default function Message({ turn, isLast, orders, send }) {
  const { input, trace, text, engine, kind, card } = turn;
  if (kind === "update") return <div className="update">{text}</div>;
  return (
    <>
      {input && <div className="bubble mine">{input}</div>}
      <div className="reply">
        <span className="avatar" aria-hidden="true">
          <Sparkles />
        </span>
        <div className="reply-body">
          <ToolTrace trace={trace} engine={engine} />
          <div className={"bubble kind-" + (kind ?? "info")}>
            {card?.options ? (
              <>
                <p>
                  {card.intro ||
                    "Here are my top picks — tap one to add it to your cart:"}
                </p>
                <OptionCards
                  options={card.options}
                  active={isLast}
                  send={send}
                />
              </>
            ) : text ? (
              <Markdown text={text} />
            ) : (
              <Typing />
            )}
            {card?.order_id && <StatusCard card={card} orders={orders} />}
          </div>
        </div>
      </div>
    </>
  );
}
