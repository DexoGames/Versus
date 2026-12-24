import { useEffect, useState } from "react";
import type { Player } from "./dexo-account.js";
import { configured } from "./dexo-account-config.js";

/** Loads the shared sign-in module (built in the Accounts project) on its own, after the page. */
export const loadAccount = () => import("./dexo-account.js");

/** The signed-in player, or null while signed out or still loading. */
export function useAccount(): Player | null {
  const [player, setPlayer] = useState<Player | null>(null);
  useEffect(() => {
    if (!configured) return;
    let off = () => {};
    let gone = false;
    void loadAccount()
      .then((m) => {
        if (!gone) off = m.onUser(setPlayer);
      })
      .catch(() => {}); // offline: play on without an account
    return () => {
      gone = true;
      off();
    };
  }, []);
  return player;
}
