import React, { useCallback, useEffect, useState } from "react";
import Header from "./components/Header";
import Chat from "./components/chat/Chat";
import Cart from "./components/cart/Cart";
import LiveOrder from "./components/cart/LiveOrder";
import PreferencesCard from "./components/cart/PreferencesCard";
import Dialogs from "./components/dialogs";
import useGenie from "./hooks/useGenie";
import useLiveUpdates from "./hooks/useLiveUpdates";
import useSession from "./hooks/useSession";
import { api } from "./services/api";

export default function App() {
  const [dialog, open] = useState(null);
  const [message, setMessage] = useState("");
  const [voice, setVoice] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(
    () => localStorage.setupDone !== "1",
  );
  const notice = useCallback((text) => setMessage(text), []);
  const { state, setState, refresh } = useSession(notice);
  const { busy, run, send } = useGenie({
    state,
    setState,
    refresh,
    notice,
    voice,
  });
  useLiveUpdates(state, setState, notice);

  useEffect(() => {
    if (state && location.hash.startsWith("#join=")) open("Join group");
  }, [Boolean(state)]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!state)
    return (
      <div className="splash">
        {message || "Opening Twiggy…"}
        {message && <button onClick={() => location.reload()}>Retry</button>}
      </div>
    );

  const finishSetup = () => {
    localStorage.setupDone = "1";
    setNeedsSetup(false);
  };
  const setup = {
    setup: needsSetup && localStorage.guest === "true",
    skipSetup: finishSetup,
    saveSetup: (form) =>
      run(async () => {
        await api("profile", { ...state.profile, ...form }, "PUT");
        finishSetup();
        notice("Saved. Genie will follow these rules on every dish.");
      }),
  };

  return (
    <>
      <Header state={state} open={open} />
      <main>
        <Chat
          {...{ state, send, busy, voice, setVoice, notice, setup }}
          reset={() => run(() => api("reset", {}))}
        />
        <aside>
          <Cart
            {...{ state, send, busy, open }}
            change={(d, n) =>
              run(() =>
                api("tools/add_to_cart", {
                  dish_id: d.id,
                  quantity: d.quantity + n,
                  mode: "set",
                }),
              )
            }
          />
          <LiveOrder order={state.orders[0]} />
          <PreferencesCard profile={state.profile} open={open} />
        </aside>
      </main>
      {dialog && (
        <Dialogs
          key={dialog}
          {...{ title: dialog, open, state, refresh, send }}
        />
      )}
      <div id="toast" role="alert">
        {message}
      </div>
    </>
  );
}
