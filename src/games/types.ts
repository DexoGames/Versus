/** Shared contract implemented by every game's pure logic module. */

export type PlayerKind = "human" | "cpu" | "remote";

export interface WinResult {
  over: boolean;
  /** Player indices sharing the win; length > 1 means a draw between them. */
  winners: number[];
  /** Short machine-friendly reason, e.g. "insurmountable", "board-full". */
  reason: string | null;
}

export type Json = Record<string, unknown>;

/**
 * A game engine is pure and deterministic: state in, state out. React renders
 * the state; the CPU and online layers drive the same functions, so local,
 * CPU and online play share one source of truth.
 */
export interface GameEngine<State, Move> {
  /** Player whose input is expected next. */
  currentPlayer(state: State): number;
  getLegalMoves(state: State, player: number): Move[];
  /** Pure: returns a new state, never mutates. Throws on illegal moves. */
  applyMove(state: State, move: Move): State;
  checkWinner(state: State): WinResult;
  serialize(state: State): Json;
  deserialize(json: Json): State;
}

/** CPU difficulty tiers, shared across games (games may expose a subset). */
export type Difficulty = 1 | 2 | 3 | 4;

export interface DifficultyInfo {
  level: Difficulty;
  label: string;
  /** CPU persona name, carried over from the Unity build's named AIs. */
  persona: string;
}

/** One tier per difficulty. `persona` is the CPU's name everywhere it shows. */
export const DIFFICULTIES: DifficultyInfo[] = [
  { level: 1, label: "Easy", persona: "Richard" },
  { level: 2, label: "Medium", persona: "Paul" },
  { level: 3, label: "Hard", persona: "John" },
  { level: 4, label: "Extreme", persona: "George" },
];

export function difficultyInfo(level: Difficulty): DifficultyInfo {
  return DIFFICULTIES.find((d) => d.level === level) ?? DIFFICULTIES[0];
}

/**
 * Per-player palette — kept distinct from the per-game theme accents
 * (orange/blue/green) so a chain or bid token never blends into the page.
 * Mirrors --player-* in globals.css.
 */
export const PLAYER_COLORS = ["#ff4f81", "#35d0be", "#b06bff", "#ffc83a"];

export interface SeatConfig {
  kind: PlayerKind;
  name: string;
  difficulty?: Difficulty;
  /** Who an online player is to everyone else, where `name` may be "You". */
  online?: { name: string; account: boolean };
}

/** Seats for a game on this device: you against CPUs, or everyone passing it round. */
export function localSeats(mode: string, difficulty: Difficulty, playerCount: number): SeatConfig[] {
  if (mode !== "cpu") {
    return Array.from({ length: playerCount }, (_, i) => ({ kind: "human", name: `Player ${i + 1}` }));
  }
  const { persona } = difficultyInfo(difficulty);
  const seats: SeatConfig[] = [{ kind: "human", name: "You" }];
  for (let i = 1; i < playerCount; i++) {
    seats.push({ kind: "cpu", name: playerCount > 2 ? `${persona} ${i}` : persona, difficulty });
  }
  return seats;
}
