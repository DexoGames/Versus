import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./MatchLayout.module.css";

interface MatchLayoutProps {
  /** Player chips row. Omit when the board already shows standings. */
  players?: ReactNode;
  /** Status/turn banner text. Omit when the board is self-explanatory; pass "" to
      keep its line free for text that may come later. */
  status?: ReactNode;
  children: ReactNode;
  /** Overlay (game-over card) rendered above the board. */
  overlay?: ReactNode;
  /** Fill the height GamePageFrame's `fit` leaves; the arena is a size container. */
  fit?: boolean;
  /** With `fit`: let small screens scroll, for content that can't squeeze in. */
  scrolls?: boolean;
}

export function MatchLayout({ players, status, children, overlay, fit, scrolls }: MatchLayoutProps) {
  return (
    <div className={cx(styles.match, fit && styles.fit, scrolls && styles.scrolls)}>
      {players && <div className={styles.players}>{players}</div>}
      {status !== undefined && <p className={styles.status}>{status}</p>}
      <div className={styles.arena}>
        {children}
        {overlay}
      </div>
    </div>
  );
}
