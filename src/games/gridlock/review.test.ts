import { describe, expect, it } from "vitest";
import { Analyst, WIN } from "./analysis";
import { createInitialGridlock, gridlockEngine } from "./engine";
import { replay, reviewGame } from "./review";
import { buildSim } from "./sim";
import type { GridlockState } from "./types";

/** A finished game of steady nonsense, the same for each seed. */
function playOut(size: number, seed: number): GridlockState {
  let state = createInitialGridlock(size, 2);
  while (!state.over) {
    const moves = gridlockEngine.getLegalMoves(state, state.currentPlayer);
    seed = (seed * 48271) % 2147483647;
    state = gridlockEngine.applyMove(state, moves[seed % moves.length]);
  }
  return state;
}

describe("replay", () => {
  it("rebuilds every position from the finished one, skipped turns included", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const final = playOut(5, seed);
      expect(replay(final).pop()).toEqual(final);
    }
  });
});

describe("online games", () => {
  it("replay the same after going through a room", () => {
    const final = playOut(6, 9);
    const sent = JSON.parse(JSON.stringify(gridlockEngine.serialize(final)));
    expect(replay(gridlockEngine.deserialize(sent))).toEqual(replay(final));
  });
});

describe("analyst", () => {
  it("rates mirrored first moves the same", () => {
    const lines = new Analyst(buildSim(createInitialGridlock(6, 2))).lines(5000);
    expect(lines).toHaveLength(2);
    expect(lines[0].value).toBe(lines[1].value);
  });

  it("leaves the position as it found it", () => {
    const sim = buildSim(replay(playOut(6, 3))[15]);
    const before = JSON.stringify([sim.chains, [...sim.edges], sim.scores, [...sim.quarterOwner]]);
    new Analyst(sim).lines(3000);
    expect(JSON.stringify([sim.chains, [...sim.edges], sim.scores, [...sim.quarterOwner]])).toBe(before);
  });

  it("proves wins that hold up against every reply", () => {
    // On 3×3 the whole game can be searched, so check each claim by brute force.
    const solve = (s: GridlockState): number =>
      s.over
        ? s.winners.length > 1 ? 0 : s.winners[0] === 0 ? 1 : -1
        : gridlockEngine
            .getLegalMoves(s, s.currentPlayer)
            .map((m) => solve(gridlockEngine.applyMove(s, m)))
            .reduce((a, b) => (s.currentPlayer === 0 ? Math.max(a, b) : Math.min(a, b)));
    const state = replay(playOut(3, 5))[4];
    for (const { move, value } of new Analyst(buildSim(state)).lines(1e6)) {
      const truth = solve(gridlockEngine.applyMove(state, move));
      expect(Math.abs(value) === WIN ? Math.sign(value) : 0).toBe(truth);
    }
  });
});

describe("review", () => {
  const final = playOut(4, 11);
  const review = reviewGame(final);

  it("covers every move and ends on the result", () => {
    const plies = final.chains[0].length + final.chains[1].length - 2;
    expect(review.moves).toHaveLength(plies);
    expect(review.chances).toHaveLength(plies + 1);
    const end = final.winners.length > 1 ? 0.5 : 1 - final.winners[0];
    expect(review.chances[plies]).toBe(end);
  });

  it("only offers a better move when the one played was poor, and it's a legal one", () => {
    const states = replay(final);
    const poor = ["inaccuracy", "mistake", "blunder"];
    expect(review.moves.some((m) => m.better)).toBe(true);
    review.moves.forEach((m, i) => {
      expect(Boolean(m.better)).toBe(poor.includes(m.grade ?? ""));
      if (!m.better) return;
      expect(m.better).not.toEqual(m.to);
      expect(gridlockEngine.getLegalMoves(states[i], m.player)).toContainEqual(m.better);
    });
  });

  it("doesn't grade a move with no alternative", () => {
    const states = replay(final);
    review.moves.forEach((m, i) => {
      if (gridlockEngine.getLegalMoves(states[i], m.player).length === 1) expect(m.grade).toBeNull();
    });
  });
});
