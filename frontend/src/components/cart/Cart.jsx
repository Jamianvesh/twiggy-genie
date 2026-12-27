import React from "react";
import {
  ShoppingBag,
  Users,
  ArrowRight,
  Minus,
  Plus,
  Clock,
  Trash2,
} from "lucide-react";
import { countItems } from "../../lib/constants";

function BudgetMeter({ total, budget }) {
  const percent = Math.min(100, Math.round((total / budget) * 100));
  const over = total > budget;
  return (
    <div className={"meter" + (over ? " over" : "")}>
      <div className="meter-bar">
        <span style={{ width: percent + "%" }} />
      </div>
      <small>
        {over
          ? `₹${total - budget} over your ₹${budget} budget`
          : `₹${budget - total} left of your ₹${budget} budget`}
      </small>
    </div>
  );
}

/** Live cart: items with quantity steppers, budget meter and checkout. */
export default function Cart({ state, open, change, send, busy }) {
  const { cart } = state;
  return (
    <section className="panel cart">
      <div className="bar">
        <ShoppingBag />
        <strong>Your cart</strong>
        <span id="count">{countItems(cart)}</span>
        <div className="stretch" />
        {cart.items.length > 0 && (
          <button
            id="clear-cart"
            disabled={busy}
            title="Clear cart"
            aria-label="Clear cart"
            onClick={() => send("clear cart")}
          >
            <Trash2 />
            Clear
          </button>
        )}
        <button id="share" onClick={() => open("Group order")}>
          <Users />
          Group
        </button>
      </div>
      <div id="basket">
        {cart.items.length ? (
          <>
            <div className="restaurant">
              <strong>{cart.restaurant}</strong>
              <small>
                <Clock /> about {cart.eta_minutes} min
              </small>
            </div>
            <ul className="lines">
              {cart.items.map((d) => (
                <li key={d.id}>
                  <div>
                    <span className="name">{d.name}</span>
                    <b>₹{d.price * d.quantity}</b>
                  </div>
                  <div className="stepper">
                    <button
                      aria-label={"Decrease " + d.name}
                      disabled={busy}
                      onClick={() => change(d, -1)}
                    >
                      <Minus />
                    </button>
                    <span>{d.quantity}</span>
                    <button
                      aria-label={"Increase " + d.name}
                      disabled={busy}
                      onClick={() => change(d, 1)}
                    >
                      <Plus />
                    </button>
                    <small>₹{d.price} each</small>
                  </div>
                </li>
              ))}
            </ul>
            <div className="total">
              <span>Total</span>
              <b>₹{cart.total}</b>
            </div>
            <BudgetMeter total={cart.total} budget={cart.budget} />
            <button
              disabled={busy}
              className="primary"
              onClick={() => send("Preview")}
            >
              Review order <ArrowRight />
            </button>
          </>
        ) : (
          <div className="empty">
            <ShoppingBag />
            <strong>Your cart is empty</strong>
            <small>Tell Genie what you’re craving to start filling it.</small>
          </div>
        )}
      </div>
    </section>
  );
}
