import { cx } from "../../lib/cx";
import { PLAYER_COLORS } from "../../games/types";
import type { SeatConfig } from "../../games/types";
import { PlayerMark } from "./PlayerMark";
import styles from "./PlayerChip.module.css";

interface PlayerChipProps {
  seat: SeatConfig;
  index: number;
  active?: boolean;
  won?: boolean;
}

export function PlayerChip({ seat, index, active, won }: PlayerChipProps) {
  const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
  return (
    <div
      className={cx(styles.chip, active && styles.active, won && styles.won)}
      style={{ ["--chip-color" as string]: color }}
    >
      {seat.online ? (
        <span className={styles.mark}>
          <PlayerMark {...seat.online} />
        </span>
      ) : (
        <span className={styles.swatch} />
      )}
      <span className={styles.name}>
        {seat.name}
        {seat.kind === "cpu" && <span className={styles.kind}> CPU</span>}
        {seat.kind === "remote" && <span className={styles.kind}> NET</span>}
      </span>
    </div>
  );
}
