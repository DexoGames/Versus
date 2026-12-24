import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./MatchLayout.module.css";

interface MatchLayoutProps {
  /** Player chips row. Omit when the board already shows standings. */
  players?: ReactNode;
  /** Status/turn banner text. Omit when the board is self-explanatory. */
  status?: ReactNode;
  children: ReactNode;
  /** Overlay (game-over card) rendered above the board. */
  overlay?: ReactNode;
  footer?: ReactNode;
  /** Fill the height GamePageFrame's `fit` leaves; the arena is a size container. */
  fit?: boolean;
  /** With `fit`: let small screens scroll, for content that can't squeeze in. */
  scrolls?: boolean;
}

export function MatchLayout({ players, status, children, overlay, footer, fit, scrolls }: MatchLayoutProps) {
  return (
    <div className={cx(styles.match, fit && styles.fit, scrolls && styles.scrolls)}>
      {players && <div className={styles.players}>{players}</div>}
      {status && <p className={styles.status}>{status}</p>}
      <div className={styles.arena}>
        {children}
        {overlay}
      </div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
}
