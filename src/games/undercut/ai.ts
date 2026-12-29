import type { Difficulty } from "../types";
import { resolveRound } from "./engine";
import { readPlayer } from "./reading";
import { choices, combinations, playHand, type Position } from "./theory";
import type { UndercutState } from "./types";

/**
 * The CPUs' numbers. Nobody can be safe in Undercut by always doing the same
 * thing, so every one of them picks from a mix. They differ in how good it is:
 *
 * - Easy sees one hand at a time, has little idea what you'll do, and likes
 *   the look of a big number.
 * - Medium also plays for this hand's points and not the round, but works them
 *   out better.
 * - Hard plays the solved game (theory.ts) and half trusts what it reads in
 *   you, but forgets itself now and then and plays like Medium.
 * - Extreme plays the solved game, and leans away from it to punish any habits
 *   it finds in you (reading.ts).
 *
 * Each beats the one before it in about three matches out of four (ai.test.ts
 * holds them to it).
 *
 * None of them looks at a number that's locked in but not yet shown.
 */
export function chooseUndercutBid(state: UndercutState, player: number, difficulty: Difficulty): number {
  const mix = bidMix(state, player, difficulty);
  let roll = Math.random();
  const at = mix.findIndex((p) => (roll -= p) < 0);
  return choices(state.lastBids[player])[at < 0 ? mix.indexOf(Math.max(...mix)) : at];
}

/** How likely each of the player's choices is. */
export function bidMix(state: UndercutState, player: number, difficulty: Difficulty): number[] {
  const restless = Math.min(0.6, standoff(state) * 0.2);
  return ownMix(state, player, difficulty).map((p, _, all) => p * (1 - restless) + restless / all.length);
}

/**
 * How many times running the same tie has just been repeated. With three or
 * four playing, there are ties that nobody gains by leaving first (6, 4, 6, 4),
 * and perfect players would sit in one forever.
 */
function standoff({ history }: UndercutState): number {
  const last = history[history.length - 1];
  if (!last || last.winner >= 0) return 0;
  let same = 0;
  while (history[history.length - 2 - same]?.bids.every((bid, i) => bid === last.bids[i])) same++;
  return same;
}

function ownMix(state: UndercutState, player: number, difficulty: Difficulty): number[] {
  const position: Position = { target: state.config.roundTarget, scores: state.scores, lastBids: state.lastBids };
  if (difficulty <= 2) return glance(position, player, difficulty === 1 ? EASY : MEDIUM);
  const reads = state.scores.map((_, i) => {
    if (i === player) return null;
    const read = readPlayer(state, i);
    return difficulty === 3 ? { ...read, trust: read.trust * CAUTION } : read;
  });
  const best = playHand(position, reads)[player];
  if (difficulty === 4) return best;
  return glance(position, player, MEDIUM).map((p, k) => p * LAPSE + best[k] * (1 - LAPSE));
}

/** How often Hard forgets the round and just plays for the hand, as Medium does. */
const LAPSE = 0.4;
/** How far Hard relies on a read, next to Extreme. */
const CAUTION = 0.5;

interface Beginner {
  /** Points of difference it takes to be fairly sure one number beats another. */
  vagueness: number;
  /** Extra points it imagines for each step up. */
  greed: number;
}

const EASY: Beginner = { vagueness: 3, greed: 0.4 };
const MEDIUM: Beginner = { vagueness: 2, greed: 0 };

/** Plays for the points in this hand, guessing the others could pick anything. */
function glance({ lastBids }: Position, player: number, { vagueness, greed }: Beginner): number[] {
  const others = lastBids.filter((_, i) => i !== player).map(choices);
  const hands = combinations(others);
  const worth = choices(lastBids[player]).map((mine) => {
    const points = hands.reduce((sum, theirs) => {
      const { winner, winningNumber } = resolveRound([mine, ...theirs]);
      return sum + (winner === 0 ? winningNumber : winner > 0 ? -winningNumber / others.length : 0);
    }, 0);
    return points / hands.length + greed * mine;
  });
  const top = Math.max(...worth);
  const weights = worth.map((w) => Math.exp((w - top) / vagueness));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}
