import { describe, expect, it } from "vitest";
import { computeStats, dayKey, type PlayedGame } from "./stats";

const at = (n: number) => new Date(2026, 11, 1, 12, n).getTime();
const cpu = (n: number, result: PlayedGame["result"], more: Partial<PlayedGame> = {}): PlayedGame => ({
  game: "gridlock", mode: "cpu", difficulty: 2, result, at: at(n), ...more,
});

describe("computeStats", () => {
  it("counts streaks in the order games were played", () => {
    const s = computeStats([cpu(5, "win"), cpu(1, "win"), cpu(4, "draw"), cpu(2, "win"), cpu(3, "win")]);
    expect([s.streak, s.bestStreak]).toEqual([1, 3]);
    expect(s.form).toEqual(["win", "win", "win", "draw", "win"]);
    expect(s.days.get(dayKey(new Date(at(1))))).toBe(5);
  });
  it("keeps online games out of the CPU records", () => {
    const s = computeStats([cpu(1, "win"), cpu(2, "loss"), cpu(3, "win", { mode: "online", difficulty: null })]);
    expect(s.cpu[2].gridlock).toEqual({ win: 1, loss: 1, draw: 0 });
    expect(s.games.gridlock).toEqual({ win: 2, loss: 1, draw: 0 });
  });
  it("finds each game's highlights", () => {
    const s = computeStats([
      cpu(1, "win", { details: { mine: 8, theirs: 6, opening: "wing" } }),
      cpu(2, "win", { details: { mine: 7.5, theirs: 1, opening: "cell" } }),
      cpu(3, "loss", { details: { mine: 0, theirs: 13, opening: "cell" } }),
      cpu(4, "win", { game: "spellout", details: { word: "quartz" } }),
      cpu(5, "win", { game: "spellout", details: { word: "ox" } }),
      cpu(6, "loss", { game: "spellout", details: { misspelt: true } }),
      cpu(7, "win", { game: "undercut", details: { picks: [1, 0, 2, 0, 0, 0, 0, 0, 0, 0], undercuts: 1 } }),
      cpu(8, "win", { game: "undercut", details: { picks: [1, 0, 0, 0, 0, 0, 0, 0, 0, 4], undercuts: 2 } }),
      cpu(9, "win", { game: "undercut" }),
    ]);
    expect(s.biggestWin).toMatchObject({ mine: 7.5, theirs: 1 });
    expect(s.opening).toBe("cell");
    expect([s.longestWord, s.wordsFinished, s.misspelt]).toEqual(["quartz", 2, 1]);
    expect(s.picks).toEqual([2, 0, 2, 0, 0, 0, 0, 0, 0, 4]);
    expect(s.undercuts).toBe(3);
  });
  it("copes with no games", () => {
    expect(computeStats([])).toMatchObject({ streak: 0, form: [], picks: null, biggestWin: null });
  });
});
