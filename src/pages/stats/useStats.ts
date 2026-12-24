import { useCallback, useEffect, useState } from "react";
import type { Friend } from "../../account/dexo-account.js";
import { send, waiting, type Record3 } from "../../account/results";
import { loadAccount, useAccount } from "../../account/useAccount";
import { computeStats, type PlayedGame, type Stats } from "./stats";

export type Rival = Friend & Record3 & { src: string };

export interface StatsView {
  stats: Stats | null;
  rivals: Rival[];
  /** Playing without an account, so this is only what's on this device. */
  guest: boolean;
  failed: boolean;
  retry: () => void;
}

export function useStats(): StatsView {
  const account = useAccount();
  const id = account === undefined ? undefined : (account?.id ?? null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [rivals, setRivals] = useState<Rival[]>([]);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (id === undefined) return;
    setFailed(false);
    setRivals([]);
    if (id === null) return setStats(computeStats(waiting()));
    setStats(null);
    let gone = false;
    void (async () => {
      try {
        const { rpc, pictureOf } = await loadAccount();
        await send(rpc)?.catch(() => {}); // still counted below
        const [games, friends] = await Promise.all([
          rpc<PlayedGame[]>("versus_games"),
          rpc<(Friend & Record3)[]>("versus_rivals"),
        ]);
        if (gone) return;
        setStats(computeStats([...games, ...waiting()]));
        setRivals(friends.map((f) => ({ ...f, src: pictureOf(f) })));
      } catch {
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [id, tries]);

  return { stats, rivals, guest: id === null, failed, retry: useCallback(() => setTries((n) => n + 1), []) };
}
