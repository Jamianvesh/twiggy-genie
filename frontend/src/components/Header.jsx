import React from "react";
import {
  MapPin,
  ChevronDown,
  ReceiptText,
  CircleUserRound,
  ShoppingBag,
} from "lucide-react";
import { countItems } from "../lib/constants";

export default function Header({ state, open }) {
  const account = localStorage.guest === "true" ? "Sign in" : "Account";
  return (
    <header>
      <nav>
        <a href="/" className="brand">
          <span>✳</span>twiggy
        </a>
        <button id="location" onClick={() => open("Delivery & preferences")}>
          <MapPin />
          <span>{state.profile.city}</span>
          <ChevronDown />
        </button>
        <div className="stretch" />
        <button id="orders" onClick={() => open("Orders")}>
          <ReceiptText />
          Orders
        </button>
        <button id="account" onClick={() => open(account)}>
          <CircleUserRound />
          <span>{account}</span>
        </button>
        <button
          id="bag"
          aria-label="Cart"
          onClick={() =>
            document
              .querySelector("aside")
              .scrollIntoView({ behavior: "smooth" })
          }
        >
          <ShoppingBag />
          <b>{countItems(state.cart)}</b>
        </button>
      </nav>
    </header>
  );
}
