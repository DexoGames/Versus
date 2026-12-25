import type { GridlockState, Point } from "./types";

/**
 * A "book" of Gridlock openings, chess's idea applied to the 6×6 two-player
 * game. Which lines count as different openings comes from 20,000 engine
 * self-play games: see research/gridlock/THEORY.md.
 *
 * An opening is a player's first five edges. The first three pick the family,
 * but the fourth is where games really part ways: each family has one sound
 * main line, which has the plain name, and the rest are weaker sidelines. The
 * fifth only matters when it turns for home to fence off a shape.
 */

export type ArchetypeKey =
  | "slough"
  | "wing"
  | "staircase"
  | "pincer"
  | "cell"
  | "bastion"
  | "gallery"
  | "ell";

export const FAMILY_NAMES: Record<ArchetypeKey, string> = {
  slough: "Slough",
  wing: "Wing",
  staircase: "Staircase",
  pincer: "Pincer",
  cell: "The Cell",
  bastion: "The Bastion",
  gallery: "The Gallery",
  ell: "The Ell",
};

/**
 * Every line by its first edges: F along the first wall, U away from it, B and
 * D back the other way. The longest match wins, and the four-edge lines cover
 * every way to start.
 */
const LINES: Record<string, { key: ArchetypeKey; name: string }> = {
  FFFU: { key: "slough", name: "Slough" },
  FFFF: { key: "slough", name: "Full Slough" },
  FFUU: { key: "wing", name: "Wing" },
  FFUF: { key: "wing", name: "Stepped Wing" },
  FUFU: { key: "staircase", name: "Staircase" },
  FUFF: { key: "staircase", name: "Flat Stair" },
  FUFD: { key: "staircase", name: "Broken Stair" },
  FUUF: { key: "pincer", name: "Pincer" },
  FUUU: { key: "pincer", name: "Long Pincer" },
  // Shapes fenced off near home.
  FUBD: { key: "cell", name: "The Cell" },
  FUBU: { key: "cell", name: "Open Cell" },
  FFUBD: { key: "cell", name: "Side Cell" },
  FUFDB: { key: "cell", name: "Side Cell" },
  FFUUB: { key: "bastion", name: "The Bastion" },
  FFUB: { key: "gallery", name: "The Gallery" },
  FFFUB: { key: "gallery", name: "Long Gallery" },
  FUUB: { key: "gallery", name: "Tall Gallery" },
  FFUBU: { key: "ell", name: "The Ell" },
};

/** Each family's one sound line. */
const MAIN_LINES = ["FFFU", "FFUU", "FUFU", "FUUF", "FUBD"];

const OPENING_EDGES = 5;

export interface PlayerOpening {
  key: ArchetypeKey;
  name: string;
}

export interface OpeningResult {
  players: [PlayerOpening, PlayerOpening];
}

/** The wall a chain sets off along. */
const firstAxis = ([a, b]: Point[]): "x" | "y" => (a.x !== b.x ? "x" : "y");

/** A chain's opening edges as F/U/B/D, the same from either corner or wall. */
function encode(chain: Point[], edges = OPENING_EDGES): string {
  const [home] = chain;
  const along = firstAxis(chain);
  const across = along === "x" ? "y" : "x";
  let line = "";
  for (let i = 1; i <= edges; i++) {
    const step = (axis: "x" | "y") =>
      (chain[i][axis] - chain[i - 1][axis]) * (home[axis] === 0 ? 1 : -1);
    const f = step(along);
    const u = step(across);
    line += f && u ? "X" : f > 0 ? "F" : f < 0 ? "B" : u > 0 ? "U" : "D"; // X: a diagonal
  }
  return line;
}

function classify(chain: Point[]): PlayerOpening | null {
  const line = encode(chain);
  return LINES[line] ?? LINES[line.slice(0, 4)] ?? null;
}

/**
 * How a player's nth edge (from 1) stands by the book: still on a main line,
 * the fourth edge that leaves one, or neither.
 */
export function bookMove(chain: Point[], edge: number): "main" | "sideline" | null {
  if (edge > 4) return null;
  const line = encode(chain, edge);
  if (MAIN_LINES.some((main) => main.startsWith(line))) return "main";
  return edge === 4 && LINES[line] ? "sideline" : null;
}

/** Both players' openings, or null until each has drawn five edges. */
export function identifyOpening(state: GridlockState): OpeningResult | null {
  if (state.config.playerCount !== 2 || state.config.gridSize !== 6) return null;
  const [c0, c1] = state.chains;
  if (Math.min(c0.length, c1.length) <= OPENING_EDGES) return null;

  const p0 = classify(c0);
  const p1 = classify(c1);
  if (!p0 || !p1) return null;
  return { players: [p0, p1] };
}
