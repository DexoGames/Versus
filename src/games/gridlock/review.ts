import { Analyst, WIN, type Line } from "./analysis";
import { gridlockEngine } from "./engine";
import { bookMove } from "./openings";
import { applySimMove, buildSim, createInitialState, edgeKey, movesForPlayer, undoSimMove, type Sim } from "./sim";
import type { GridlockState, Point } from "./types";

/**
 * Looks back over a finished two-player game: how good each move was, what was
 * better, and who was winning. Ideas and numbers come from
 * research/gridlock/THEORY.md.
 */

export type Grade =
  | "brilliant"
  | "great"
  | "best"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "blunder";

/** The one thing worth saying about a move. `points` are cells. */
export type Note =
  | { kind: "refused" | "borrowed" | "bigCapture" | "missed" | "worse"; points: number }
  | { kind: "onlyMove" | "cheapCell" | "sideline" | "hadWin" | "losing" };

export interface ReviewedMove {
  player: number;
  from: Point;
  to: Point;
  /** Null when there was nothing to judge: one legal move, or a settled game. */
  grade: Grade | null;
  /** A better move, when there was one. */
  better: Point | null;
  note: Note | null;
}

export interface Review {
  moves: ReviewedMove[];
  /** Player 0's chance of winning (0 to 1) at the start and after each move. */
  chances: number[];
  /** 0 to 100 per player, or null if they never had a real choice. */
  accuracy: (number | null)[];
}

/** Positions searched per move. Around two seconds a game on a laptop. */
const NODES = 40_000;

/** Every position of a finished game, from the empty board to the last. */
export function replay(final: GridlockState): GridlockState[] {
  const { gridSize, playerCount } = final.config;
  const states = [createInitialState(gridSize, playerCount)];
  for (let i = 0; !states[i].over; i++) {
    const player = states[i].currentPlayer;
    const next = final.chains[player][states[i].chains[player].length];
    if (!next) break;
    states.push(gridlockEngine.applyMove(states[i], next));
  }
  return states;
}

/**
 * A lead in cells as a chance of winning, fitted to self-play games. The same
 * lead is worth more the later it is.
 */
function chance(value: number, ply: number, cells: number): number {
  if (Math.abs(value) === WIN) return value > 0 ? 1 : 0;
  const scale = Math.max(0.8, 2.4 - (1.25 * ply) / cells);
  return 1 / (1 + Math.exp(-value / 4 / scale));
}

/** The most `player` can capture with the rest of this turn. */
function turnCapture(sim: Sim, player: number, first?: Point): number {
  if (sim.over || sim.currentPlayer !== player) return 0;
  const lastOfTurn = sim.turnCount === 1;
  let most = 0;
  for (const move of first ? [first] : movesForPlayer(sim, player)) {
    const undo = applySimMove(sim, move);
    const rest = lastOfTurn ? 0 : turnCapture(sim, player);
    most = Math.max(most, undo.claimedQuarters.length / 4 + rest);
    undoSimMove(sim, undo);
  }
  return most;
}

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

export function reviewGame(final: GridlockState, onProgress?: (done: number) => void): Review {
  const states = replay(final);
  const plies = states.length - 1;
  const cells = (final.config.gridSize - 1) ** 2;
  const played = states.slice(0, -1).map((s) => {
    const chain = s.chains[s.currentPlayer];
    return { player: s.currentPlayer, from: chain[chain.length - 1], to: final.chains[s.currentPlayer][chain.length] };
  });

  // Backwards, so the end of the game informs how its start is judged.
  const analyst = new Analyst(buildSim(states[0]));
  const undos = played.map(({ to }) => analyst.play(to));
  const lines: Line[][] = [];
  for (let i = plies - 1; i >= 0; i--) {
    analyst.takeBack(undos[i]);
    lines[i] = analyst.lines(NODES);
    onProgress?.((plies - i) / plies);
  }

  const chances = lines.map((options, i) => {
    const values = options.map((l) => l.value);
    const best = played[i].player === 0 ? Math.max(...values) : Math.min(...values);
    return chance(best, i, cells);
  });
  const { winners } = states[plies];
  chances.push(winners.length === 1 ? 1 - winners[0] : 0.5);

  const scores: number[][] = [[], []];
  const moves = played.map((move, i): ReviewedMove => {
    const { player, to } = move;
    // Each option's chance for whoever is moving, best first.
    const options = lines[i]
      .map((l) => {
        const c = chance(l.value, i, cells);
        return { ...l, chance: player === 0 ? c : 1 - c };
      })
      .sort((a, b) => b.chance - a.chance);
    const mine = options.find((o) => same(o.move, to))!;
    const best = options[0];
    const loss = best.chance - mine.chance;
    const settled = options.every((o) => o.chance === best.chance && (o.chance === 0 || o.chance === 1));
    if (options.length === 1 || settled) return { ...move, grade: null, better: null, note: null };

    // Lichess's curve from chance lost to accuracy.
    scores[player].push(Math.min(100, Math.max(0, 103.1668 * Math.exp(-4.354 * loss) - 3.1669)));

    const sim = buildSim(states[i]);
    const capture = (m: Point) => {
      const undo = applySimMove(sim, m);
      undoSimMove(sim, undo);
      return undo.claimedQuarters.length / 4;
    };
    const taken = capture(to);
    const done = (grade: Grade, note: Note | null = null): ReviewedMove => ({
      ...move,
      grade,
      better: grade === "inaccuracy" || grade === "mistake" || grade === "blunder" ? best.move : null,
      note,
    });

    const edge = states[i].chains[player].length;
    const book = cells === 25 ? bookMove(final.chains[player], edge) : null;

    if (loss > 0.05) {
      const grade = loss > 0.2 ? "blunder" : loss > 0.1 ? "mistake" : "inaccuracy";
      if (book === "main" && grade === "inaccuracy") return done("book");
      if (book === "sideline") return done(grade, { kind: "sideline" });

      const missed = turnCapture(sim, player, best.move) - turnCapture(sim, player, to);
      if (missed >= 1) return done(grade, { kind: "missed", points: missed });
      if (taken > 0 && taken <= 1 && capture(best.move) === 0) return done(grade, { kind: "cheapCell" });

      if (best.chance === 1) return done(grade, { kind: "hadWin" });
      if (mine.chance === 0) return done(grade, { kind: "losing" });
      const points = Math.round(Math.abs(best.value - mine.value) / 2) / 2;
      return done(grade, points > 0 ? { kind: "worse", points } : null);
    }

    if (book === "main") return done("book");

    if (loss < 0.005) {
      // Turning down points that would have cost the game's balance.
      const tempting = options.filter((o) => best.chance - o.chance > 0.2).map((o) => capture(o.move));
      const refused = Math.max(0, ...tempting);
      if (taken === 0 && refused >= 1) return done("brilliant", { kind: "refused", points: refused });
    }

    const region = taken > 0 ? states[i + 1].regions[states[i + 1].regions.length - 1] : null;
    let note: Note | null = null;
    if (region && taken >= 2) {
      const theirs = new Set(
        states[i].chains[1 - player].slice(1).map((p, k) => edgeKey(states[i].chains[1 - player][k], p)),
      );
      const { vertices } = region;
      const borrowed = vertices.filter((v, k) => theirs.has(edgeKey(v, vertices[(k + 1) % vertices.length])));
      if (borrowed.length * 2 >= vertices.length) note = { kind: "borrowed", points: taken };
    }
    if (!note && taken >= 5) note = { kind: "bigCapture", points: taken };

    if (loss < 0.005) {
      if (best.chance - options[1].chance > 0.35) return done("great", note ?? { kind: "onlyMove" });
      return done("best", note);
    }
    return done("good", note);
  });

  return {
    moves,
    chances,
    accuracy: scores.map((s) => (s.length ? s.reduce((a, b) => a + b, 0) / s.length : null)),
  };
}
