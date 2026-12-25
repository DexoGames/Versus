import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GAMES_DATA } from "../data/games";
import type { Invite } from "./dexo-account.js";
import styles from "./Friends.module.css";
import { accept, dismiss } from "./party";
import { useAccountModule } from "./useAccount";

const idOf = (i: Invite) => `${i.from} ${i.code}`;

/** Invites from friends, over whatever page you're on. */
export function Invites() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const navigate = useNavigate();
  const here = new URLSearchParams(useLocation().search).get("room");

  useAccountModule((m) =>
    m.onNews("versus", (news) => {
      const next = news?.invites ?? [];
      setInvites(next);
      // Once an answered invite is gone, the same one again is a new ask.
      setAnswered((was) => was.filter((id) => next.some((i) => idOf(i) === id)));
    }),
  );

  const showing = invites.filter((i) => i.code !== here && !answered.includes(idOf(i))).slice(0, 3);
  return (
    <div className={styles.invites} role="status">
      {showing.map((invite) => {
        const game = GAMES_DATA.find((g) => g.id === invite.game);
        if (!game) return null;
        const answer = (run: () => void) => () => {
          setAnswered((was) => [...was, idOf(invite)]);
          run();
        };
        return (
          <div key={idOf(invite)} className={styles.card} style={{ ["--game" as string]: game.accent }}>
            <i className={`fas ${game.icon}`}></i>
            <p>
              <b>{invite.username}</b> invited you to {game.title}
            </p>
            <button type="button" className={styles.join} onClick={answer(() => accept(navigate, invite))}>
              Join
            </button>
            <button
              type="button"
              className={styles.no}
              aria-label="Dismiss"
              onClick={answer(() => void dismiss(invite).catch(() => {}))}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
