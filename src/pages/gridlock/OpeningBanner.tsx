import { useRef } from "react";
import { PLAYER_COLORS, type SeatConfig } from "../../games/types";
import { identifyOpening, type OpeningResult } from "../../games/gridlock/openings";
import type { GridlockState } from "../../games/gridlock/types";
import styles from "./OpeningBanner.module.css";

/** The match's opening, latched once identified so it never flickers or re-reads. */
export function useOpening(state: GridlockState): OpeningResult | null {
  const locked = useRef<OpeningResult | null>(null);
  locked.current ??= identifyOpening(state);
  return locked.current;
}

/**
 * A quiet one-line opening read for 6×6 two-player Gridlock, sized for the
 * status row above the board. Renders nothing (the row's space is already
 * reserved) until the opening is identifiable — no book title, no placeholder
 * text.
 */
export function OpeningBanner({
  opening,
  seats,
}: {
  opening: OpeningResult | null;
  seats: SeatConfig[];
}) {
  if (!opening) return null;

  return (
    <span className={styles.line}>
      {opening.players.map((p, i) => (
        <span key={i} className={styles.pair}>
          <span
            className={styles.who}
            style={{ color: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
          >
            {seats[i]?.name ?? `P${i + 1}`}
          </span>
          <span className={styles.playName}>{p.name}</span>
        </span>
      ))}
    </span>
  );
}
