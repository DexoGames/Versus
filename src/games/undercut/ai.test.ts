import { describe, expect, it } from "vitest";
import type { Difficulty } from "../types";
import { bidMix, chooseUndercutBid } from "./ai";
import { bidRange, createInitial, undercutEngine } from "./engine";
import { readPlayer } from "./reading";
import { playHand, solveMatrix, standing } from "./theory";
import type { UndercutState } from "./types";

type Chooser = (state: UndercutState, player: number) => number;

const cpu = (level: Difficulty): Chooser => (state, player) => chooseUndercutBid(state, player, level);
/** Plays the solved game and never reads anyone. */
const solved: Chooser = (state, player) => {
  const mix = playHand({ target: 10, scores: state.scores, lastBids: state.lastBids })[player];
  let roll = Math.random();
  const at = mix.findIndex((p) => (roll -= p) < 0);
  return bidRange(state, player)[0] + Math.max(0, at);
};
/** Opens on 4 and never moves. */
const stubborn: Chooser = () => 4;

function play(players: Chooser[], matchTarget = 3): UndercutState {
  let state = createInitial({ playerCount: players.length, roundTarget: 10, matchTarget });
  while (!state.over) {
    if (state.history.length > 1000) throw new Error(`Stuck: ${state.lastBids}`);
    const player = undercutEngine.currentPlayer(state);
    state = undercutEngine.applyMove(state, players[player](state, player));
  }
  return state;
}

/** Share of matches the first wins, swapping seats every game. */
function winRate(a: Chooser, b: Chooser, matches = 300): number {
  let won = 0;
  for (let i = 0; i < matches; i++) {
    const seat = i % 2;
    if (play(seat ? [b, a] : [a, b]).winners[0] === seat) won++;
  }
  return won / matches;
}

describe("solved Undercut", () => {
  it("solves a known game: rock, paper, scissors", () => {
    const { value, row, column } = solveMatrix([[0, -1, 1], [1, 0, -1], [-1, 1, 0]]);
    expect(value).toBeCloseTo(0);
    for (const p of [...row, ...column]) expect(p).toBeCloseTo(1 / 3);
  });

  it("is fair, and the same from either side", () => {
    expect(standing(10, 4, 4, 3, 3)).toBeCloseTo(0.5);
    expect(standing(10, 6, 2, 4, 5) + standing(10, 2, 6, 5, 4)).toBeCloseTo(1);
    expect(standing(10, 6, 2, 4, 4)).toBeGreaterThan(0.6);
  });

  it("opens on 3, 4 or 5, each about a third of the time", () => {
    const [mix] = playHand({ target: 10, scores: [0, 0], lastBids: [0, 0] });
    expect(mix[2] + mix[3] + mix[4]).toBeCloseTo(1);
    for (const p of mix.slice(2, 5)) expect(p).toBeGreaterThan(0.25);
  });
});

describe("the CPUs", () => {
  it("only pick numbers they're allowed, whatever the table", () => {
    for (const count of [2, 3, 4]) {
      for (const level of [1, 2, 3, 4] as const) {
        expect(() => play(new Array<Chooser>(count).fill(cpu(level)), 1)).not.toThrow();
      }
    }
  });

  it("don't sit in a tie forever", () => {
    let state = createInitial({ playerCount: 4, roundTarget: 10, matchTarget: 1 });
    for (let hand = 0; hand < 4; hand++) {
      for (const bid of [6, 4, 6, 4]) state = undercutEngine.applyMove(state, bid);
    }
    for (const player of [0, 1, 2, 3]) expect(Math.max(...bidMix(state, player, 4))).toBeLessThan(0.8);
  });

  it("don't look at a number that's locked in but not shown", () => {
    const before = createInitial({ playerCount: 2, roundTarget: 10, matchTarget: 3 });
    for (const level of [1, 2, 3, 4] as const) {
      const mixes = [2, 9].map((bid) => bidMix(undercutEngine.applyMove(before, bid), 1, level));
      expect(mixes[0]).toEqual(mixes[1]);
    }
  });

  it("each beat the one below", () => {
    for (const level of [2, 3, 4] as const) {
      expect(winRate(cpu(level), cpu((level - 1) as Difficulty))).toBeGreaterThan(0.6);
    }
  }, 60_000);

  it("Extreme spots a habit and punishes it", () => {
    expect(winRate(cpu(4), stubborn, 60)).toBeGreaterThan(0.9);
    let state = createInitial({ playerCount: 2, roundTarget: 10, matchTarget: 50 });
    while (state.history.length < 12 || state.lastBids[0] === 0) {
      const player = undercutEngine.currentPlayer(state);
      state = undercutEngine.applyMove(state, player === 0 ? stubborn(state, 0) : solved(state, 1));
    }
    const read = readPlayer(state, 0);
    expect(read.mix[1]).toBeGreaterThan(0.7); // staying put, of down, stay and up
    expect(read.trust).toBeGreaterThan(0.6);
  });

  it("Extreme gives next to nothing away to someone playing perfectly", () => {
    expect(winRate(cpu(4), solved)).toBeGreaterThan(0.38);
  }, 30_000);
});
