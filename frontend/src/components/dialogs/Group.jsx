import React from "react";
import { api } from "../../services/api";

/** Host view: create, copy or stop a one-hour invite link. */
export function Group({ state, link, copy, run, save, refresh }) {
  if (!state.cart.items.length)
    return <p className="muted">Add the first dish to start a group order.</p>;
  if (!state.group)
    return (
      <>
        <p>
          Invite friends in {state.profile.city} to add dishes from the same
          restaurant. Only you can check out.
        </p>
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              await api("group", {});
              await refresh();
            })
          }
        >
          Create invite link
        </button>
      </>
    );
  return (
    <>
      <p>
        Friends in {state.profile.city} can add dishes for one hour. Only you
        can check out.
      </p>
      <input readOnly value={link} />
      <button onClick={() => copy(link)}>Copy link</button>
      <button onClick={() => save("group", { close: true })}>
        Stop sharing
      </button>
    </>
  );
}

/** Guest view: the host's menu, filtered by the guest's own diet and allergies. */
export function JoinGroup({ shared, join }) {
  if (!shared) return null;
  return (
    <>
      <strong>
        {shared.menu.restaurant.name} · ₹{shared.cart.total}
      </strong>
      <p>
        {shared.cart.items.map((d) => d.quantity + "× " + d.name).join(", ")}
      </p>
      {shared.menu.dishes.map((d) => (
        <button key={d.id} onClick={() => join(d.id)}>
          + {d.name} · ₹{d.price}
        </button>
      ))}
    </>
  );
}
