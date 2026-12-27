import React from "react";
import { login } from "../../services/api";

/** Sign-in and sign-up share one form; sign-up copies the guest profile. */
export default function Auth({ title, profile, open, run }) {
  const signup = title === "Create account";

  function onSubmit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await login("auth/" + (signup ? "signup" : "login"), {
        ...profile,
        ...data,
      });
      location.reload();
    });
  }

  return (
    <>
      <form onSubmit={onSubmit}>
        <label>
          Email
          <input type="email" required name="email" autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={8}
            required
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder="At least 8 characters"
          />
        </label>
        <small>
          Each account has its own cart and orders.{" "}
          {signup && "Your preferences will be copied."}
        </small>
        <button className="primary">{title}</button>
      </form>
      <button onClick={() => open(signup ? "Sign in" : "Create account")}>
        {signup ? "Already registered? Sign in" : "Create an account"}
      </button>
    </>
  );
}
