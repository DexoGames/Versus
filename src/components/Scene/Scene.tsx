import type { GameInfo } from "../../data/games";
import { cx } from "../../lib/cx";
import styles from "./Scene.module.css";

/** A picture of each game being played. Takes its colours from --tile, --hot and so on (Scene.module.css). */
export function Scene({ game, onColour }: { game: GameInfo["id"]; onColour?: boolean }) {
  return (
    <svg className={cx(styles.scene, onColour && styles.onColour)} viewBox={game === "gridlock" ? "-15 -15 390 390" : "-12 -12 504 384"} aria-hidden="true">
      {game === "gridlock" && <Gridlock />}
      {game === "spellout" && <Spellout />}
      {game === "undercut" && <Undercut />}
    </svg>
  );
}

const DOTS = [0, 1, 2, 3, 4, 5];
const GAP = 72;

/** A real position, 33 moves into a game between two CPUs: level on 5 each and fighting over the middle. */
function Gridlock() {
  return (
    <>
      <path className={styles.grid} d={DOTS.map((i) => `M${i * GAP} 0V360M0 ${i * GAP}H360`).join("")} />
      <path className={styles.landA} d="M288 360L216 360L216 288L216 216L288 216L360 216L360 288L288 288ZM216 216L144 216L144 144L216 144L288 144L288 216Z" />
      <path className={styles.landB} d="M0 0L72 0L144 0L144 72L144 144L72 144L72 72L0 72ZM216 72L216 0L288 0L288 72ZM216 144L216 72L144 72L144 144Z" />
      <path className={styles.lineA} pathLength="1" d="M360 360L288 360L288 288L360 288L360 216L288 216L216 216L216 288L216 360L288 360L216 288L288 288L288 216L288 144L216 144L144 144L144 216L216 216" />
      <path className={styles.lineB} pathLength="1" d="M0 0L0 72L72 72L72 144L144 144L144 72L144 0L72 0L0 0L72 72L144 72L216 72L288 72L288 0L216 0L216 72L216 144" />
      <path
        className={styles.dots}
        d={DOTS.flatMap((x) => DOTS.map((y) => `M${x * GAP - 4} ${y * GAP - 4}h8v8h-8z`)).join("")}
      />
      <Head className={styles.headA} x={216} y={216} />
      <Head className={styles.headB} x={216} y={144} />
    </>
  );
}

/** Where a player's line has got to, ringed as it is on the board. */
function Head({ className, x, y }: { className: string; x: number; y: number }) {
  return (
    <>
      <rect className={styles.ring} x={x - 13} y={y - 13} width="26" height="26" />
      <rect className={className} x={x - 8} y={y - 8} width="16" height="16" />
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
