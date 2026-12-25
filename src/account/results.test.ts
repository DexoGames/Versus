import { describe, expect, it, vi } from "vitest";
import type { SeatConfig } from "../games/types";
import { recordResult, toResult, waiting } from "./results";

// Never loads the real account module.
vi.mock("./useAccount", () => ({ loadAccount: () => new Promise(() => {}) }));

const me: SeatConfig = { kind: "human", name: "You" };
const cpu: SeatConfig = { kind: "cpu", name: "John", difficulty: 3 };
const remote: SeatConfig = { kind: "remote", name: "Sam" };

describe("toResult", () => {
  it("reads wins, losses and draws from my seat", () => {
    const of = (winners: number[]) => toResult({ game: "gridlock", winners, seats: [me, cpu] })?.result;
    expect([of([0]), of([1]), of([]), of([0, 1])]).toEqual(["win", "loss", "draw", "draw"]);
  });
  it("counts a shared win as a win", () => {
    expect(toResult({ game: "spellout", winners: [0, 2], seats: [me, cpu, cpu] })?.result).toBe("win");
  });
  it("keeps the CPU's level", () => {
    expect(toResult({ game: "gridlock", winners: [0], seats: [me, cpu] })).toMatchObject({ mode: "cpu", difficulty: 3 });
  });
  it("skips shared-screen games", () => {
    expect(toResult({ game: "gridlock", winners: [0], seats: [me, me] })).toBeNull();
  });
  it("gives an online game the same id after a reload", () => {
    const game = { game: "undercut" as const, winners: [1], seats: [remote, me, cpu], online: { code: "ABCDE", createdAt: 1700000000000 } };
    expect(toResult(game)).toEqual({ id: "ABCDE-1700000000000", game: "undercut", mode: "online", difficulty: null, result: "win" });
  });
});

describe("recordResult", () => {
  it("counts an online game once, however often it's recorded", () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => saved.set(k, v),
    });
    // A result from an older version, with no time on it, stays as it was.
    const old = { id: "old", game: "gridlock", mode: "cpu", difficulty: 1, result: "win" };
    saved.set("versus-results", JSON.stringify([old]));
    const game = { game: "spellout" as const, winners: [0], seats: [me, remote], online: { code: "ABC", createdAt: 1 } };
    recordResult(game);
    recordResult(game);
    expect(waiting().map((r) => r.id)).toEqual(["old", "ABC-1"]);
    expect(waiting()[0]).toEqual(old);
    vi.unstubAllGlobals();
  });
});
