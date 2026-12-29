import type { GameInfo } from "../../data/games";
import { cx } from "../../lib/cx";
import styles from "./Scene.module.css";

const COLS = [0, 60, 120, 180, 240, 300, 360, 420, 480];
const ROWS = [0, 60, 120, 180, 240, 300, 360];

/** A picture of each game being played. Takes its colours from --tile, --hot and so on (Scene.module.css). */
export function Scene({ game, onColour }: { game: GameInfo["id"]; onColour?: boolean }) {
  return (
    <svg className={cx(styles.scene, onColour && styles.onColour)} viewBox="-12 -12 504 384" aria-hidden="true">
      {game === "gridlock" && <Gridlock />}
      {game === "spellout" && <Spellout />}
      {game === "undercut" && <Undercut />}
    </svg>
  );
}

function Gridlock() {
  return (
    <>
      <path
        className={styles.grid}
        d={COLS.map((x) => `M${x} 0V360`).join("") + ROWS.map((y) => `M0 ${y}H480`).join("")}
      />
      <path className={styles.landA} d="M60 180H240V240L180 300H60Z" />
      <path className={styles.landB} d="M300 60H420V180H360L300 120Z" />
      <path className={styles.lineA} pathLength="1" d="M0 360L60 300V180H240V240L180 300H60" />
      <path className={styles.lineB} pathLength="1" d="M480 0L420 60V180H360L300 120V60H420" />
      <circle className={styles.headA} cx="60" cy="300" r="15" />
      <circle className={styles.headB} cx="420" cy="60" r="15" />
    </>
  );
}

const TILES = [
  { letter: "V", at: "M6 16L146 4L142 164L0 170Z", x: 73, y: 88 },
  { letter: "E", at: "M168 0L308 12L312 160L172 168Z", x: 240, y: 86 },
  { letter: "R", at: "M334 14L472 2L478 166L330 158Z", x: 404, y: 86 },
  { letter: "S", at: "M2 194L140 188L146 348L8 356Z", x: 74, y: 272 },
  { letter: "U", at: "M170 186L306 194L310 356L166 346Z", x: 238, y: 272 },
  { letter: "?", at: "M332 184L476 192L468 360L338 350Z", x: 404, y: 274 },
];

function Spellout() {
  return (
    <>
      {TILES.map((t, i) => (
        <g key={t.letter} className={cx(styles.tile, t.letter === "?" && styles.hot)} style={{ animationDelay: `${i * 70}ms` }}>
          <path d={t.at} />
          <text x={t.x} y={t.y}>{t.letter}</text>
        </g>
      ))}
    </>
  );
}

const CARDS = [
  { number: 7, at: "M-6 74L140 52L160 286L10 306Z", x: 74, y: 178, tilt: -5 },
  { number: 4, at: "M138 30L294 18L306 262L150 262Z", x: 216, y: 140, tilt: 0 },
  { number: 2, at: "M302 92L480 106L464 370L294 358Z", x: 388, y: 232, tilt: 5 },
];

function Undercut() {
  return (
    <>
      {CARDS.map((c, i) => (
        <g key={c.number} className={cx(styles.tile, styles.card, c.number === 2 && styles.hot)} style={{ animationDelay: `${i * 110}ms` }}>
          <path d={c.at} />
          <text x={c.x} y={c.y} transform={`rotate(${c.tilt} ${c.x} ${c.y})`}>{c.number}</text>
        </g>
      ))}
    </>
  );
}
