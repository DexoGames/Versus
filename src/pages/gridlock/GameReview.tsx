import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { Button } from "../../components/Button/Button";
import { replay, type Grade, type Note, type Review } from "../../games/gridlock/review";
import type { GridlockState } from "../../games/gridlock/types";
import { PLAYER_COLORS, type SeatConfig } from "../../games/types";
import { cx } from "../../lib/cx";
import { GRADES, GradeBadge, gradeInfo } from "./GradeBadge";
import { GridlockBoard } from "./GridlockBoard";
import { useReview } from "./useReview";
import styles from "./GameReview.module.css";

interface GameReviewProps {
  /** A finished two-player game. */
  final: GridlockState;
  seats: SeatConfig[];
  onRematch?: () => void;
}

const cells = (n: number) => `${n} ${n === 1 ? "cell" : "cells"}`;

function noteText(note: Note, opponent: string): string {
  const you = opponent === "You";
  switch (note.kind) {
    case "refused": return `Turned down ${cells(note.points)} to build something bigger.`;
    case "onlyMove": return "The only good move here.";
    case "borrowed": return `Took ${cells(note.points)} using ${you ? "your" : `${opponent}'s`} walls.`;
    case "bigCapture": return `Took ${cells(note.points)} in one go.`;
    case "missed": return `Missed ${cells(note.points)}.`;
    case "cheapCell": return "Took a cheap cell too soon.";
    case "sideline": return "Strays from the opening's main line.";
    case "hadWin": return "Missed a forced win.";
    case "losing": return `Lets ${you ? "you" : opponent} force a win.`;
    case "worse": return `About ${cells(note.points)} worse.`;
  }
}

const BLANK: Review = { moves: [], chances: [0.5, 0.5], accuracy: [null, null] };

/** Steps back through a finished game with every move graded. */
export function GameReview({ final, seats, onRematch }: GameReviewProps) {
  const states = useMemo(() => replay(final), [final]);
  const last = states.length - 1;
  const { review, progress, failed } = useReview(final);
  const [step, setStep] = useState(0);
  const go = (to: number) => setStep(Math.max(0, Math.min(last, to)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
      else if (e.key === "ArrowRight") setStep((s) => Math.min(last, s + 1));
      else if (e.key === "Home") setStep(0);
      else if (e.key === "End") setStep(last);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const state = states[step];
  const move = step > 0 ? review?.moves[step - 1] : undefined;

  /** The next move of this grade by this player, looping round. */
  const jumpTo = (player: number, grade: Grade) => {
    const at = review!.moves.flatMap((m, i) => (m.player === player && m.grade === grade ? [i + 1] : []));
    go(at.find((s) => s > step) ?? at[0]);
  };

  return (
    <div className={styles.review}>
      <div className={styles.board}>
        <GridlockBoard
          state={state}
          legalMoves={[]}
          seats={seats}
          fresh={step > 0 && state.regions.length > states[step - 1].regions.length}
          reviewed={move}
        />
      </div>

      <div className={styles.panel}>
        {/* a blank review holds the space, so the real one arriving moves nothing */}
        <div className={styles.read}>
          <div className={cx(styles.findings, !review && styles.blank)}>
            <Summary review={review ?? BLANK} seats={seats} onJump={jumpTo} />
            <ChanceGraph review={review ?? BLANK} seats={seats} step={review ? step : 0} onSeek={go} />
          </div>
          {!review && (
            <div className={styles.loading} role="status">
              {failed ? (
                "Couldn't review this game"
              ) : (
                <>
                  Reviewing…
                  <span className={styles.bar}>
                    <span style={{ width: `${progress * 100}%` }} />
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className={styles.controls}>
          <div className={styles.move} aria-live="polite">
            {move?.grade && (
              <>
                <GradeBadge grade={move.grade} />
                <p>
                  <strong>{gradeInfo(move.grade).label}</strong>
                  {move.note && <> {noteText(move.note, seats[1 - move.player].name)}</>}
                </p>
              </>
            )}
          </div>
          <div className={styles.nav}>
            <NavButton icon="fa-backward-step" label="First move" disabled={step === 0} onClick={() => go(0)} />
            <NavButton icon="fa-chevron-left" label="Previous move" disabled={step === 0} onClick={() => go(step - 1)} />
            <span className={styles.count}>
              {step}/{last}
            </span>
            <NavButton icon="fa-chevron-right" label="Next move" disabled={step === last} onClick={() => go(step + 1)} />
            <NavButton icon="fa-forward-step" label="Last move" disabled={step === last} onClick={() => go(last)} />
          </div>
        </div>

        {onRematch && (
          <Button className={styles.rematch} onClick={onRematch}>
            Rematch
          </Button>
        )}
      </div>
    </div>
  );
}

function NavButton({ icon, label, disabled, onClick }: {
  icon: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <i className={`fas ${icon}`}></i>
    </button>
  );
}

function Summary({ review, seats, onJump }: {
  review: Review;
  seats: SeatConfig[];
  onJump: (player: number, grade: Grade) => void;
}) {
  const count = (player: number, grade: Grade) =>
    review.moves.filter((m) => m.player === player && m.grade === grade).length;
  const cell = (player: number, grade: Grade, label: string) => {
    const n = count(player, grade);
    return (
      <td>
        <button
          type="button"
          disabled={n === 0}
          aria-label={`${seats[player].name}: ${n} ${label}`}
          onClick={() => onJump(player, grade)}
        >
          {n}
        </button>
      </td>
    );
  };
  const accuracy = (player: number) => {
    const a = review.accuracy[player];
    return a === null ? "-" : Math.round(a);
  };

  return (
    <table className={styles.summary}>
      <thead>
        <tr>
          <th scope="col" style={{ color: PLAYER_COLORS[0] }}>{seats[0].name}</th>
          <td />
          <th scope="col" style={{ color: PLAYER_COLORS[1] }}>{seats[1].name}</th>
        </tr>
      </thead>
      <tbody>
        <tr className={styles.accuracy}>
          <td>{accuracy(0)}</td>
          <th scope="row">Accuracy</th>
          <td>{accuracy(1)}</td>
        </tr>
        {GRADES.map(({ grade, label }) => (
          <tr key={grade}>
            {cell(0, grade, label)}
            <th scope="row">
              <span>
                <GradeBadge grade={grade} />
                {label}
              </span>
            </th>
            {cell(1, grade, label)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Moves worth finding again on the graph. */
const TURNING_POINTS: ReadonlySet<Grade | null> = new Set<Grade>(["brilliant", "great", "mistake", "blunder"]);

/** Who was winning, move by move: player 0's share rises from the bottom. */
function ChanceGraph({ review, seats, step, onSeek }: {
  review: Review;
  seats: SeatConfig[];
  step: number;
  onSeek: (step: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { chances, moves } = review;
  const last = chances.length - 1;
  const line = chances.map((c, i) => `${i},${100 - c * 100}`).join(" ");
  const shown = hover ?? step;
  const percent = Math.round(chances[shown] * 100);

  const stepAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last)));
  };

  return (
    <div className={styles.graph}>
      <p className={styles.chance}>
        <span>{percent}%</span>
        Chance to win
        <span>{100 - percent}%</span>
      </p>
      <div
        className={styles.plot}
        role="slider"
        tabIndex={0}
        aria-label="Move"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={step}
        aria-valuetext={`Move ${step}: ${seats[0].name} ${Math.round(chances[step] * 100)}%`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          onSeek(stepAt(e));
        }}
        onPointerMove={(e) => {
          const at = stepAt(e);
          setHover(at);
          if (e.buttons) onSeek(at);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" aria-hidden="true">
          <rect width={last} height={100} fill={PLAYER_COLORS[1]} fillOpacity={0.4} />
          <polygon points={`0,100 ${line} ${last},100`} fill="var(--black-soft)" />
          <polygon points={`0,100 ${line} ${last},100`} fill={PLAYER_COLORS[0]} fillOpacity={0.4} />
          <line className={styles.even} x1={0} x2={last} y1={50} y2={50} />
          <polyline className={styles.line} points={line} />
          {hover !== null && <line className={styles.hover} x1={hover} x2={hover} y1={0} y2={100} />}
          <line className={styles.cursor} x1={step} x2={step} y1={0} y2={100} />
        </svg>
        {moves.map(
          (m, i) =>
            TURNING_POINTS.has(m.grade) && (
              <span
                key={i}
                className={styles.point}
                data-grade={m.grade}
                style={{ left: `${((i + 1) / last) * 100}%`, top: `${100 - chances[i + 1] * 100}%` }}
              />
            ),
        )}
      </div>
    </div>
  );
}
