import { useCallback, useEffect, useState } from "react";
import { api, login } from "../services/api";
import { defaultProfile } from "../lib/constants";

/** Loads the signed-in (or guest) user's state, creating a guest on first visit. */
export default function useSession(notice) {
  const [state, setState] = useState(null);
  const refresh = useCallback(async () => {
    setState(await api("state"));
  }, []);

  useEffect(() => {
    (async () => {
      if (!localStorage.token) await login("eval/token", defaultProfile);
      await refresh();
    })().catch((e) => notice(e.message));
  }, [refresh, notice]);

  return { state, setState, refresh };
}
