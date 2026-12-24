import { describe, expect, it } from "vitest";
import { createInitialGridlock, gridlockEngine } from "./engine";
import { identifyOpening } from "./openings";
import type { GridlockState, Point } from "./types";

/** Plays "x,y" dots in turn order from the start. */
const play = (moves: string) =>
  moves.split(" ").reduce<GridlockState>(
    (s, m) => gridlockEngine.applyMove(s, { x: +m[0], y: +m[2] }),
    createInitialGridlock(6, 2),
  );

const names = (state: GridlockState) => identifyOpening(state)?.players.map((p) => p.name);

/** A position with only the chains filled in, drawn from each home corner. */
function withLines(a: string, b: string, bAlong: "x" | "y" = "x"): GridlockState {
  const walk = (from: Point, line: string, along: "x" | "y") => {
    const chain = [from];
    const dir = { x: from.x ? -1 : 1, y: from.y ? -1 : 1 };
    const across = along === "x" ? "y" : "x";
    for (const c of line) {
      const p = { ...chain[chain.length - 1] };
      const axis = c === "F" || c === "B" ? along : across;
      p[axis] += c === "F" || c === "U" ? dir[axis] : -dir[axis];
      chain.push(p);
    }
    return chain;
  };
  return {
    ...createInitialGridlock(6, 2),
    chains: [walk({ x: 5, y: 0 }, a, "x"), walk({ x: 0, y: 5 }, b, bAlong)],
  };
}

describe("openings", () => {
  it("names both sides as soon as each has five edges, and never changes its mind", () => {
    const opening = "4,0 1,5 2,5 3,0 3,1 3,5 4,5 3,2 4,2";
    expect(identifyOpening(play(opening))).toBeNull();
    const state = play(`${opening} 5,5`);
    expect(names(state)).toEqual(["The Bastion", "Full Slough"]);
    expect(names(play(`${opening} 5,5 5,4 5,2 5,1`))).toEqual(["The Bastion", "Full Slough"]);
  });

  it("names every possible start", () => {
    const starts = "FFFF FFFU FFUF FFUU FFUB FUFF FUFU FUFD FUUF FUUU FUUB FUBU FUBD".split(" ");
    for (const s of starts) expect(names(withLines(`${s}F`, `${s}U`))).toHaveLength(2);
  });

  it("reads the same line the same way along either wall", () => {
    for (const line of ["FFUBU", "FUFDB", "FFFUB", "FUUFF"]) {
      const [a, b] = names(withLines(line, line, "y"))!;
      expect(a).toBe(b);
    }
  });

  it("lets the fifth edge turn a line into a shape", () => {
    expect(names(withLines("FFUUU", "FFUUB"))).toEqual(["Wing", "The Bastion"]);
    expect(names(withLines("FFUBU", "FFUBD"))).toEqual(["The Ell", "Side Cell"]);
  });

  it("is accepted when both head for the same corner, declined along opposite walls", () => {
    expect(identifyOpening(withLines("FFFFF", "FFFUU", "y"))!.book).toBe("Slough Accepted");
    expect(identifyOpening(withLines("FFFFF", "FFFUU", "x"))!.book).toBe("Slough Declined");
    expect(identifyOpening(withLines("FFUUU", "FUFUF", "y"))!.book).toBe("Winged Staircase Accepted");
  });

  it("only covers 6×6 with two players", () => {
    const state = withLines("FFUUU", "FFUUU");
    expect(identifyOpening({ ...state, config: { gridSize: 6, playerCount: 3 } })).toBeNull();
  });
});
