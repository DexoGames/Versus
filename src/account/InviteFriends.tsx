import { useCallback, useEffect, useRef, useState } from "react";
import type { GameId } from "../online/roomTypes";
import type { Friend } from "./dexo-account.js";
import styles from "./Friends.module.css";
import { lobby } from "./party";
import { loadAccount, useAccount } from "./useAccount";

/** Long enough to answer; after that they can be asked again. */
const ASK_AGAIN_MS = 30_000;

/** Friends to invite to this room. `first` is asked straight away. */
export function InviteFriends({ game, code, first }: { game: GameId; code: string; first: string | null }) {
  const signedIn = Boolean(useAccount());
  const [friends, setFriends] = useState<(Friend & { src: string })[]>([]);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const sent = useRef(false);

  const send = useCallback(
    async (friend: string) => {
      const mark = (on: boolean) =>
        setAsked((was) => {
          const next = new Set(was);
          if (on) next.add(friend);
          else next.delete(friend);
          return next;
        });
      mark(true);
      setFailed(false);
      try {
        const { rpc } = await loadAccount();
        await rpc("invite_friend", { friend, app_name: "versus", game_name: game, room: code });
        sent.current = true;
        setTimeout(() => mark(false), ASK_AGAIN_MS);
      } catch {
        mark(false);
        setFailed(true);
      }
    },
    [game, code],
  );

  useEffect(() => {
    if (!signedIn) return;
    let gone = false;
    void loadAccount()
      .then(async (m) => {
        const all = await m.myFriends();
        if (!gone) setFriends(all.map((f) => ({ ...f, src: m.pictureOf(f) })));
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [signedIn]);

  useEffect(() => {
    if (first) void send(first);
    lobby.invite = { game, send: (friend) => void send(friend) };
    return () => {
      lobby.invite = null;
      // The room has filled, started or closed, so there's nothing left to join.
      if (sent.current) void loadAccount().then((m) => m.rpc("clear_invites")).catch(() => {});
    };
  }, [first, game, send]);

  if (!friends.length) return null;
  return (
    <div className={styles.invite}>
      {friends.map((f) => (
        <button key={f.id} type="button" disabled={asked.has(f.id)} onClick={() => void send(f.id)}>
          <img src={f.src} alt="" />
          <span>{f.username}</span>
          <small>{asked.has(f.id) ? "Invited" : "Invite"}</small>
        </button>
      ))}
      {failed && <p role="alert">Couldn't send that invite. Try again.</p>}
    </div>
  );
}
