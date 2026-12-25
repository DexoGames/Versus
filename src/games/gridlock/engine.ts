import type { GameEngine, Json, WinResult } from "../types";
import {
  applySimMove,
  buildSim,
  createInitialState,
  movesForPlayer,
} from "./sim";
import type { GridlockMove, GridlockState, Point } from "./types";

export { createInitialState as createInitialGridlock };

function getLegalMoves(state: GridlockState, player: number): Point[] {
  if (state.over) return [];
  return movesForPlayer(buildSim(state), player);
}

export const gridlockEngine: GameEngine<GridlockState, GridlockMove> = {
  currentPlayer: (state) => state.currentPlayer,

  getLegalMoves,

  applyMove(state, move) {
    if (state.over) throw new Error("Game is over");
    const sim = buildSim(state);
    const legal = movesForPlayer(sim, sim.currentPlayer);
    if (!legal.some((m) => m.x === move.x && m.y === move.y)) {
      throw new Error(`Illegal Gridlock move (${move.x},${move.y})`);
    }
    const mover = sim.currentPlayer;
    const undo = applySimMove(sim, move);
    return {
      config: state.config,
      chains: sim.chains,
      regions: undo.areaVertices
        ? [...state.regions, { id: state.regions.length, player: mover, vertices: undo.areaVertices }]
        : state.regions,
      scores: sim.scores,
      currentPlayer: sim.currentPlayer,
      turnCount: sim.turnCount,
      over: sim.over,
      winners: sim.winners,
      winReason: sim.winReason,
    };
  },

  checkWinner(state): WinResult {
    if (!state.over) return { over: false, winners: [], reason: null };
    return { over: true, winners: state.winners, reason: state.winReason };
  },

  // Firestore rejects nested arrays, so chains (Point[][]) travel as
  // [{ points: Point[] }].
  serialize: (state) =>
    ({
      ...state,
      chains: state.chains.map((points) => ({ points })),
    }) as unknown as Json,
  deserialize: (json) => {
    const raw = json as unknown as Omit<GridlockState, "chains"> & {
      chains: { points: Point[] }[];
    };
    return { ...raw, chains: raw.chains.map((c) => c.points) };
  },
};
