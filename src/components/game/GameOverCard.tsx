import { useEffect, useRef } from "react";
import { modeOf } from "../../account/counting";
import type { Details } from "../../account/details";
import { count } from "../../account/dexo-count.js";
import { recordResult, toResult } from "../../account/results";
import type { GameId } from "../../online/roomTypes";
import { Button } from "../Button/Button";
import { PLAYER_COLORS, type SeatConfig } from "../../games/types";
import { conjugate } from "../../lib/grammar";
import styles from "./GameOverCard.module.css";

interface GameOverCardProps {
  game: GameId;
  /** The room for online games, so a reload can't count the same game twice. */
  online?: { code: string | null; createdAt?: number };
  /** What to remember about the game, from the given seat. */
  details: (me: number) => Details;
  winners: number[];
  seats: SeatConfig[];
  /** Extra flavour line, e.g. Spellout's "BRINE would've worked". */
  detail?: string | null;
  /** Hidden for online games (a rematch needs a fresh room). */
  onRematch?: () => void;
  /** Opens a review of the game, where there is one. */
  onReview?: () => void;
  onBackToLobby: () => void;
  /** Records the game without showing the card yet. */
  hidden?: boolean;
}

export function GameOverCard({
  game,
  online,
  details,
  winners,
  seats,
  detail,
  onRematch,
  onReview,
  onBackToLobby,
  hidden,
}: GameOverCardProps) {
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    recordResult({ game, winners, seats, online, details });
    count("finish", game, modeOf(seats, Boolean(online)), toResult({ game, winners, seats, online })?.result ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (hidden) return null;

  // A subset of players sharing the win (3p Spellout dead letter, shared
  // frozen Gridlock) reads as a joint win, not a draw.
  const isDraw = winners.length === 0 || winners.length === seats.length;
  const title =
    winners.length === 1
      ? `${conjugate(seats[winners[0]].name, "win")}!`
      : isDraw
        ? "Draw!"
        : `${winners.map((w) => seats[w].name).join(" & ")} win!`;
  const color =
    winners.length === 1
      ? PLAYER_COLORS[winners[0]]
      : "var(--gold)";

  return (
    <div className={styles.overlay}>
      <div className={styles.card} style={{ ["--winner" as string]: color }}>
        <p className={styles.kicker}>Game over</p>
        <h3 className={styles.title}>
          {title}
        </h3>
        {detail && <p className={styles.detail}>{detail}</p>}
        <div className={styles.actions}>
          {onRematch && <Button onClick={onRematch}>Rematch</Button>}
          {onReview && (
            <Button variant={onRematch ? "secondary" : "primary"} onClick={onReview}>
              Review
            </Button>
          )}
          <Button variant="secondary" onClick={onBackToLobby}>
            Back to lobby
          </Button>
        </div>
      </div>
    </div>
  );
}
