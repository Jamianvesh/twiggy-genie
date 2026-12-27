import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import Account from "./Account";
import Auth from "./Auth";
import Dialog from "./Dialog";
import { Group, JoinGroup } from "./Group";
import Orders from "./Orders";
import Preferences from "./Preferences";

/** Routes a dialog title to its content and shares the error and action helpers. */
export default function Dialogs({ title, open, state, refresh, send }) {
  const [message, notify] = useState("");
  const [shared, setShared] = useState(null);
  const joining = location.hash.startsWith("#join=");

  const run = async (fn) => {
    try {
      notify("");
      await fn();
    } catch (e) {
      notify(e.message);
    }
  };
  const join = (dish_id) =>
    run(async () =>
      setShared(await api("join", { link: location.hash.slice(6), dish_id })),
    );
  const copy = (value) =>
    run(async () => {
      await navigator.clipboard.writeText(value);
      notify("Copied");
    });
  const save = (path, data, method) =>
    run(async () => {
      await api(path, data, method);
      await refresh();
      open(path === "profile" && joining ? "Join group" : null);
    });

  useEffect(() => {
    if (title === "Join group") join();
  }, []);

  const link = location.origin + "/#join=" + state.group;
  const signin = title === "Sign in" || title === "Create account";

  return (
    <Dialog title={title} close={open} error={message}>
      {title === "Delivery & preferences" && (
        <Preferences
          profile={state.profile}
          submit={(p) => save("profile", p, "PUT")}
          notify={notify}
        />
      )}
      {signin && (
        <Auth title={title} profile={state.profile} open={open} run={run} />
      )}
      {title === "Account" && <Account copy={copy} run={run} />}
      {title === "Orders" && (
        <Orders orders={state.orders} send={send} close={open} />
      )}
      {title === "Group order" && (
        <Group {...{ state, link, copy, run, save, refresh }} />
      )}
      {title === "Join group" && <JoinGroup shared={shared} join={join} />}
    </Dialog>
  );
}
