import { useEffect, useState } from "react";
import { getDisplayName } from "../online/firebase";
import type { Player } from "./dexo-account.js";
import { configured } from "./dexo-account-config.js";

/** Loads the shared sign-in module (built in the Accounts project) on its own, after the page. */
export const loadAccount = () => import("./dexo-account.js");

/** Accounts slower than this to load are treated as signed out until they arrive. */
const GIVE_UP_MS = 4000;

/** Follows the signed-in player: null while signed out, or offline. */
function followAccount(fn: (player: Player | null) => void): () => void {
  if (!configured) {
    fn(null);
    return () => {};
  }
  let off = () => {};
  let gone = false;
  let known = false;
  const giveUp = () => {
    if (!gone && !known) fn(null);
  };
  const timer = setTimeout(giveUp, GIVE_UP_MS);
  void loadAccount()
    .then((m) => {
      if (gone) return;
      const stop = m.onUser((player) => {
        known = true;
        if (!gone) fn(player);
      });
      if (gone) stop();
      else off = stop;
    })
    .catch(giveUp);
  return () => {
    gone = true;
    clearTimeout(timer);
    off();
  };
}

/** The signed-in player, null while signed out, or undefined until we know. */
export function useAccount(): Player | null | undefined {
  const [player, setPlayer] = useState<Player | null | undefined>(undefined);
  useEffect(() => followAccount(setPlayer), []);
  return player;
}

/** How a player appears to others online. */
export interface Identity {
  name: string;
  /** A signed-in player's username, rather than a name a guest typed in. */
  account: boolean;
}

export function identityOf(player: Player | null): Identity {
  return player?.username
    ? { name: player.username, account: true }
    : { name: getDisplayName().trim() || "Guest", account: false };
}

/** Who to sit down as, once we know whether anyone is signed in. */
export function whoAmI(): Promise<Identity> {
  return new Promise((resolve) => {
    let stop = () => {};
    let done = false;
    stop = followAccount((player) => {
      done = true;
      resolve(identityOf(player));
      stop();
    });
    if (done) stop(); // answered before there was anything to stop
  });
}
