import { describe, expect, it } from "vitest";
import { isStale, type RoomDoc } from "./roomTypes";

const doc = (over: Partial<RoomDoc> = {}) =>
  ({ status: "active", round: 1, moveCount: 0, commits: {}, reveals: {}, ...over }) as RoomDoc;

describe("isStale", () => {
  it("accepts the first and repeated snapshots", () => {
    expect(isStale(null, doc())).toBe(false);
    expect(isStale(doc(), doc())).toBe(false);
  });

  it("accepts a new hand even though its commits were cleared", () => {
    const full = doc({ commits: { 0: "a", 1: "b" } });
    expect(isStale(full, doc({ round: 2 }))).toBe(false);
    expect(isStale(doc({ round: 2 }), full)).toBe(true);
  });

  it("rejects late moves, commits and status", () => {
    expect(isStale(doc({ moveCount: 3 }), doc({ moveCount: 2 }))).toBe(true);
    expect(isStale(doc({ commits: { 0: "a" } }), doc())).toBe(true);
    expect(isStale(doc(), doc({ status: "waiting" }))).toBe(true);
  });
});
