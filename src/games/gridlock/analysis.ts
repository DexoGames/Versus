import { applySimMove, movesForPlayer, undoSimMove, type Sim } from "./sim";
import type { Point } from "./types";

/**
 * A deeper search than the CPU's, for reviewing two-player games. Same rules
 * (it walks the shared sim), plus iterative deepening and a table of positions
 * already searched. Values are cells ahead for player 0, times four; a proven
 * win is ±WIN.
 */

export const WIN = 1000;

const TABLE_BITS = 18;
const SLOTS = 1 << TABLE_BITS;
const EXACT = 0;
const LOWER = 1;
const UPPER = 2;
const OUT_OF_TIME = Symbol("out of time");

/** Fixed random numbers for hashing, two 32-bit halves per item. */
function randoms(count: number, seed: number): Int32Array {
  const out = new Int32Array(count);
  let s = seed;
  for (let i = 0; i < count; i++) {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    out[i] = t ^ (t >>> 14);
  }
  return out;
}

const EDGE = [randoms(1 << 16, 1), randoms(1 << 16, 2)];
const HEAD = [randoms(512, 3), randoms(512, 4)];
const QUARTER = [randoms(1024, 5), randoms(1024, 6)];
const TURN = [randoms(4, 7), randoms(4, 8)];

export interface Line {
  move: Point;
  value: number;
}

export class Analyst {
  private readonly checks = new Int32Array(SLOTS);
  private readonly values = new Int16Array(SLOTS);
  private readonly depths = new Int8Array(SLOTS).fill(-1);
  private readonly flags = new Uint8Array(SLOTS);
  private readonly moves = new Uint8Array(SLOTS);
  private a = 0;
  private b = 0;
  private nodes = 0;
  private limit = 0;

  constructor(private readonly sim: Sim) {
    sim.chains.forEach((chain, p) => {
      this.toggleHead(p, chain[chain.length - 1]);
    });
    for (const key of sim.edges) this.toggle(EDGE, key);
    sim.quarterOwner.forEach((p, i) => p >= 0 && this.toggle(QUARTER, p * 512 + i));
  }

  private toggle(table: Int32Array[], i: number) {
    this.a ^= table[0][i];
    this.b ^= table[1][i];
  }

  private toggleHead(player: number, dot: Point) {
    this.toggle(HEAD, player * 256 + dot.x * 16 + dot.y);
  }

  play(move: Point) {
    const { sim } = this;
    const player = sim.currentPlayer;
    const chain = sim.chains[player];
    this.toggleHead(player, chain[chain.length - 1]);
    const undo = applySimMove(sim, move);
    this.toggleHead(player, move);
    this.toggle(EDGE, undo.edgeKey);
    for (const q of undo.claimedQuarters) this.toggle(QUARTER, player * 512 + q);
    return undo;
  }

  takeBack(undo: ReturnType<typeof applySimMove>) {
    const { sim } = this;
    const { player } = undo;
    const chain = sim.chains[player];
    this.toggleHead(player, chain[chain.length - 1]);
    undoSimMove(sim, undo);
    this.toggleHead(player, chain[chain.length - 1]);
    this.toggle(EDGE, undo.edgeKey);
    for (const q of undo.claimedQuarters) this.toggle(QUARTER, player * 512 + q);
  }

  private search(depth: number, alpha: number, beta: number): number {
    const { sim } = this;
    if (sim.over) return sim.winners.length > 1 ? 0 : sim.winners[0] === 0 ? WIN : -WIN;
    if (depth <= 0) return (sim.scores[0] - sim.scores[1]) * 4;
    if (++this.nodes > this.limit) throw OUT_OF_TIME;

    const turn = sim.currentPlayer * 2 + sim.turnCount;
    const slot = (this.a ^ TURN[0][turn]) & (SLOTS - 1);
    const check = this.b ^ TURN[1][turn];
    let first = 255;
    if (this.depths[slot] >= 0 && this.checks[slot] === check) {
      const v = this.values[slot];
      const flag = this.flags[slot];
      first = this.moves[slot];
      if (this.depths[slot] >= depth || Math.abs(v) === WIN) {
        if (flag === EXACT || (flag === LOWER && v >= beta) || (flag === UPPER && v <= alpha)) return v;
      }
    }

    const max = sim.currentPlayer === 0;
    const moves = movesForPlayer(sim, sim.currentPlayer);
    if (moves.length > 1) {
      const rank = (m: Point) =>
        m.x * 16 + m.y === first ? 2 : sim.visits[m.x * sim.n + m.y] > 0 ? 1 : 0;
      moves.sort((m, k) => rank(k) - rank(m));
    }
    const a0 = alpha;
    const b0 = beta;
    let best = max ? -Infinity : Infinity;
    let bestMove = 255;
    for (const move of moves) {
      const undo = this.play(move);
      let v: number;
      try {
        v = this.search(depth - 1, alpha, beta);
      } finally {
        this.takeBack(undo);
      }
      if (max ? v > best : v < best) {
        best = v;
        bestMove = move.x * 16 + move.y;
      }
      if (max) alpha = Math.max(alpha, v);
      else beta = Math.min(beta, v);
      if (alpha >= beta) break;
    }
    this.checks[slot] = check;
    this.values[slot] = best;
    this.depths[slot] = Math.min(depth, 127);
    this.flags[slot] = best <= a0 ? UPPER : best >= b0 ? LOWER : EXACT;
    this.moves[slot] = bestMove;
    return best;
  }

  /**
   * Forgets estimates but keeps proven wins. Estimates left over from another
   * position were searched to a different depth, so they'd favour whichever
   * move they happen to be about.
   */
  private forget() {
    for (let i = 0; i < SLOTS; i++) {
      if (Math.abs(this.values[i]) !== WIN) this.depths[i] = -1;
    }
  }

  /**
   * Every legal move from here with its value, all searched to the same depth
   * so they compare fairly. Stops at the node limit or once all are proven.
   */
  lines(limit: number): Line[] {
    const { sim } = this;
    this.nodes = 0;
    this.limit = limit;
    this.forget();
    const moves = movesForPlayer(sim, sim.currentPlayer);
    let lines: Line[] = moves.map((move) => ({ move, value: 0 }));
    // Two moves deeper each time, averaging the last two: the score swings with
    // whose turn the search happens to end on.
    let last: number[] | null = null;
    for (let depth = 1; depth < 120; depth += 2) {
      const values: number[] = [];
      try {
        for (const move of moves) {
          const undo = this.play(move);
          try {
            values.push(this.search(depth, -Infinity, Infinity));
          } finally {
            this.takeBack(undo);
          }
        }
      } catch (e) {
        if (e !== OUT_OF_TIME) throw e;
        break;
      }
      const prev = last;
      lines = moves.map((move, i) => ({
        move,
        value: Math.abs(values[i]) === WIN || !prev || Math.abs(prev[i]) === WIN ? values[i] : (values[i] + prev[i]) / 2,
      }));
      last = values;
      if (values.every((v) => Math.abs(v) === WIN)) break;
    }
    return lines;
  }
}
