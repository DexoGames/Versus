import { BID_MAX, resolveRound } from "./engine";

/**
 * Two-player Undercut, solved. A round is a small zero-sum game: where it
 * stands is both scores and both last numbers, and scores only ever go up. So
 * working back from the end gives the exact chance of winning from anywhere,
 * and with it the best mix of numbers to play. Rounds don't affect each other,
 * so playing each one well is playing the match well.
 */

/** Solves a zero-sum game (payoffs to the row player) by the simplex method. */
export function solveMatrix(payoff: number[][]): { value: number; row: number[]; column: number[] } {
  const rows = payoff.length;
  const cols = payoff[0].length;
  // Most positions have one clear best number each, which is quick to spot.
  const worst = payoff.map((r) => Math.min(...r));
  const safest = worst.indexOf(Math.max(...worst));
  const holds = payoff[safest].findIndex((v, j) => v === worst[safest] && payoff.every((r) => r[j] <= v));
  if (holds >= 0) {
    const only = (n: number, at: number) => Array.from({ length: n }, (_, i) => (i === at ? 1 : 0));
    return { value: worst[safest], row: only(rows, safest), column: only(cols, holds) };
  }
  // Payoffs must be above zero for this form of the problem.
  const shift = 1 - Math.min(...payoff.map((r) => Math.min(...r)));
  // Columns: the column player's numbers, a slack per row, then the total.
  const table = payoff.map((r, i) => [
    ...r.map((v) => v + shift),
    ...payoff.map((_, k) => (k === i ? 1 : 0)),
    1,
  ]);
  const goal = [...new Array<number>(cols).fill(-1), ...new Array<number>(rows + 1).fill(0)];
  const basis = payoff.map((_, i) => cols + i);
  const last = cols + rows;

  for (;;) {
    const enter = goal.findIndex((v, i) => i < last && v < -1e-11);
    if (enter < 0) break;
    let leave = -1;
    for (let i = 0; i < rows; i++) {
      if (table[i][enter] <= 1e-11) continue;
      if (leave < 0) leave = i;
      else {
        const d = table[i][last] / table[i][enter] - table[leave][last] / table[leave][enter];
        if (d < -1e-13 || (d < 1e-13 && basis[i] < basis[leave])) leave = i;
      }
    }
    const pivot = table[leave];
    const by = pivot[enter];
    for (let k = 0; k <= last; k++) pivot[k] /= by;
    for (const line of [...table, goal]) {
      if (line === pivot) continue;
      const times = line[enter];
      if (times) for (let k = 0; k <= last; k++) line[k] -= times * pivot[k];
    }
    basis[leave] = enter;
  }

  const total = goal[last];
  const column = new Array<number>(cols).fill(0);
  basis.forEach((b, i) => {
    if (b < cols) column[b] = table[i][last] / total;
  });
  return { value: 1 / total - shift, row: goal.slice(cols, last).map((v) => Math.max(0, v) / total), column };
}

/** The numbers a player can choose from, given their last (0 at the start of a round). */
export function choices(last: number): number[] {
  const all = Array.from({ length: BID_MAX }, (_, i) => i + 1);
  return last ? all.filter((n) => Math.abs(n - last) <= 1) : all;
}

const solved = new Map<number, Float64Array>();

/** Everything worth knowing about a round to `target`: the first player's chance of winning from each position. */
function solveRound(target: number): Float64Array {
  const cached = solved.get(target);
  if (cached) return cached;
  const table = new Float64Array(target * target * BID_MAX * BID_MAX).fill(0.5);
  solved.set(target, table);

  for (let total = 2 * (target - 1); total >= 0; total--) {
    // Level or ahead only: being behind is the same position from the other side.
    for (let a = Math.ceil(total / 2); a <= Math.min(target - 1, total); a++) {
      const b = total - a;
      const solve = (x: number, y: number) =>
        solveMatrix(choices(x).map((m) => choices(y).map((n) => chance(target, [a, b], [m, n])))).value;
      const at = (x: number, y: number) => index(target, a, b, x, y);
      // Only a tie leaves the scores alone, so settle the tied positions first.
      for (let change = 1; a !== b && change > 1e-7; ) {
        change = 0;
        for (let n = 1; n <= BID_MAX; n++) {
          const v = solve(n, n);
          change = Math.max(change, Math.abs(v - table[at(n, n)]));
          table[at(n, n)] = v;
        }
      }
      for (let x = 1; x <= BID_MAX; x++) {
        for (let y = 1; y <= BID_MAX; y++) {
          if (x !== y) table[at(x, y)] = solve(x, y);
          table[index(target, b, a, y, x)] = 1 - table[at(x, y)];
        }
      }
    }
  }
  return table;
}

const index = (target: number, a: number, b: number, x: number, y: number) =>
  ((a * target + b) * BID_MAX + x - 1) * BID_MAX + y - 1;

/** The scores once these numbers land. */
export function after(scores: number[], bids: number[]): number[] {
  const { winner, winningNumber } = resolveRound(bids);
  return scores.map((s, i) => (i === winner ? s + winningNumber : s));
}

/** The first player's chance of winning the round after these numbers land on these scores. */
export function chance(target: number, scores: number[], [x, y]: number[]): number {
  const [a, b] = after(scores, [x, y]);
  return standing(target, a, b, x, y);
}

/** The first player's chance of winning the round from here, with both playing their best. */
export function standing(target: number, a: number, b: number, x: number, y: number): number {
  if (a >= target) return 1;
  if (b >= target) return 0;
  return solveRound(target)[index(target, a, b, x, y)];
}

/** Where a round stands between hands. */
export interface Position {
  target: number;
  scores: number[];
  /** Everyone's last number; 0s at the start of a round. */
  lastBids: number[];
}

/** What someone is expected to do. */
export interface Read {
  /** How likely each of their choices is. */
  mix: number[];
  /** 0 to 1: how far to rely on it, over them playing their best. */
  trust: number;
}

/** Every way of taking one from each list. */
export function combinations(lists: number[][]): number[][] {
  return lists.reduce<number[][]>((all, list) => all.flatMap((a) => list.map((n) => [...a, n])), [[]]);
}

/**
 * How everyone should mix their choices this hand. With a read on someone,
 * they are taken to follow it for `trust` of the time and to play their best
 * against you for the rest, so the answer profits from the read without
 * becoming easy to read itself.
 */
export function playHand(position: Position, reads: (Read | null)[] = []): number[][] {
  return position.scores.length === 2 ? duel(position, reads) : crowd(position, reads);
}

function duel({ target, scores, lastBids }: Position, reads: (Read | null)[]): number[][] {
  const me = reads[0] ? 1 : 0;
  const them = 1 - me;
  const theirs = choices(lastBids[them]);
  let payoff = choices(lastBids[me]).map((m) =>
    theirs.map((n) => chance(target, [scores[me], scores[them]], [m, n])),
  );
  const read = reads[them];
  if (read) {
    payoff = payoff.map((line) => {
      const expected = line.reduce((sum, v, j) => sum + v * read.mix[j], 0);
      return line.map((v) => read.trust * expected + (1 - read.trust) * v);
    });
  }
  const { row, column } = solveMatrix(payoff);
  return me === 0 ? [row, column] : [column, row];
}

/** The difference in the chance of winning that players end up caring about. */
const FINE = 0.01;

/**
 * Three or four players can't be solved outright, so each position is judged
 * by looking a few hands ahead, and past that by everyone's chances one on one.
 */
function crowd({ target, scores, lastBids }: Position, reads: (Read | null)[]): number[][] {
  const options = lastBids.map(choices);
  const outcomes = options.reduce((all, o) => all * o.length, 1);
  const ahead = lookahead(outcomes);
  // Enough rounds to settle; fewer for a four-player opening, with its 10,000 outcomes.
  const rounds = Math.max(60, Math.min(300, 300_000 / outcomes));
  return settle(options, (bids) => outlook(target, after(scores, bids), bids, ahead), rounds, reads).mixes;
}

/** How many hands ahead to look: fewer the more ways this one can go, to answer without a wait. */
const lookahead = (outcomes: number) => (outcomes <= 27 ? 2 : outcomes <= 1000 ? 1 : 0);

const outlooks = new Map<number, number[]>();

/** Everyone's chance of winning the round from here, looking this many hands ahead. */
function outlook(target: number, scores: number[], bids: number[], ahead: number): number[] {
  const won = scores.findIndex((s) => s >= target);
  if (won >= 0) return scores.map((_, i) => (i === won ? 1 : 0));
  if (!ahead) return shares(target, scores, bids);
  // The same position in any seating order is one entry.
  const spot = (i: number) => scores[i] * BID_MAX + bids[i] - 1;
  const seats = scores.map((_, i) => i).sort((a, b) => spot(b) - spot(a));
  const key = seats.reduce((k, i) => k * target * BID_MAX + spot(i), ahead * 8 + scores.length);
  let known = outlooks.get(key);
  if (!known) {
    const from = seats.map((i) => scores[i]);
    const next = (then: number[]) => outlook(target, after(from, then), then, ahead - 1);
    known = settle(seats.map((i) => choices(bids[i])), next, 50).worth;
    if (outlooks.size > 50_000) outlooks.clear();
    outlooks.set(key, known);
  }
  const chances: number[] = [];
  seats.forEach((i, at) => (chances[i] = known[at]));
  return chances;
}
/**
 * Thinks a hand through over and over, everyone drifting towards what does
 * best against the others' mixes and getting fussier as it goes, until the
 * mixes hold still. Players in the same spot end up with the same mix, and
 * that mix allows for them clashing.
 */
function settle(
  options: number[][],
  outcome: (bids: number[]) => number[],
  rounds: number,
  reads: (Read | null)[] = [],
): { mixes: number[][]; worth: number[] } {
  const players = options.length;
  const picks = combinations(options.map((o) => o.map((_, k) => k)));
  const worths = picks.map((pick) => outcome(pick.map((k, i) => options[i][k])));
  const mixes = options.map((o) => o.map(() => 1 / o.length));
  const values = options.map((o) => o.map(() => 0));

  for (let round = 1; round <= rounds; round++) {
    const played = mixes.map((mix, i) => {
      const read = reads[i];
      return read ? mix.map((p, k) => read.trust * read.mix[k] + (1 - read.trust) * p) : mix;
    });
    for (const v of values) v.fill(0);
    for (let h = 0; h < picks.length; h++) {
      const pick = picks[h];
      const worth = worths[h];
      for (let i = 0; i < players; i++) {
        let likely = 1;
        for (let j = 0; j < players; j++) if (j !== i) likely *= played[j][pick[j]];
        values[i][pick[i]] += likely * worth[i];
      }
    }
    const vague = FINE * Math.max(1, (12 * (rounds - 2 * round)) / rounds);
    const pull = 2 / (round + 8);
    mixes.forEach((mix, i) => {
      const top = Math.max(...values[i]);
      const better = normalise(values[i].map((v) => Math.exp((v - top) / vague)));
      for (let k = 0; k < mix.length; k++) mix[k] += pull * (better[k] - mix[k]);
    });
  }
  const worth = options.map(() => 0);
  picks.forEach((pick, h) => {
    const likely = pick.reduce((all, k, i) => all * mixes[i][k], 1);
    worths[h].forEach((w, i) => (worth[i] += likely * w));
  });
  return { mixes, worth };
}

/** Each player's rough chance of winning the round: how they'd do against everyone else in turn. */
function shares(target: number, scores: number[], bids: number[]): number[] {
  return normalise(
    scores.map((s, i) =>
      scores.reduce((all, t, j) => (j === i ? all : all * standing(target, s, t, bids[i], bids[j])), 1),
    ),
  );
}

/** Scales weights to add up to 1, or evens them out if they're all 0. */
export function normalise(weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => (total > 0 ? w / total : 1 / weights.length));
}
