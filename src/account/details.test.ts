import { describe, expect, it } from "vitest";
import { createInitialGridlock } from "../games/gridlock/engine";
import { createInitialSpellout } from "../games/spellout/engine";
import { createInitial, undercutEngine } from "../games/undercut/engine";
import { gridlockDetails, spelloutDetails, undercutDetails } from "./details";

describe("details", () => {
  it("compares my area with the best opponent's", () => {
    const state = { ...createInitialGridlock(6, 3), scores: [2, 5.5, 4] };
    expect(gridlockDetails(state, 1, null)).toMatchObject({ mine: 5.5, theirs: 4 });
  });
  it("credits a word to whoever finished it, and a misspelling to whoever made it", () => {
    const done = { ...createInitialSpellout(), over: true, fragment: "quartz", winners: [0], reason: "completed-word" as const };
    expect([spelloutDetails(done, 0), spelloutDetails(done, 1)]).toEqual([{ word: "quartz" }, {}]);
    const dead = { ...done, reason: "dead-letter" as const };
    expect([spelloutDetails(dead, 0), spelloutDetails(dead, 1)]).toEqual([{}, { misspelt: true }]);
  });
  it("counts my picks and undercuts", () => {
    let state = createInitial({ playerCount: 2, roundTarget: 10, matchTarget: 1 });
    for (const bid of [4, 5, 3, 5, 3, 4]) state = undercutEngine.applyMove(state, bid);
    expect(undercutDetails(state, 1)).toEqual({ picks: [0, 0, 0, 1, 2, 0, 0, 0, 0, 0], undercuts: 2 });
    expect(undercutDetails(state, 0)).toEqual({ picks: [0, 0, 2, 1, 0, 0, 0, 0, 0, 0], undercuts: 0 });
  });
});
