import { cx } from "../../lib/cx";
import type { Identity } from "../../account/useAccount";
import styles from "./PlayerMark.module.css";

/** An online player's initial: a solid tile for an account, a dashed outline for a guest. */
export function PlayerMark({ name, account }: Identity) {
  const label = account ? "Account" : "Guest";
  return (
    <span
      className={cx(styles.mark, !account && styles.guest)}
      role="img"
      aria-label={label}
      title={account ? name : label}
    >
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

/** Lines a CPU up with the marked players around it. */
export function CpuMark() {
  return (
    <span className={cx(styles.mark, styles.cpu)} aria-hidden="true">
      <i className="fas fa-robot"></i>
    </span>
  );
}
