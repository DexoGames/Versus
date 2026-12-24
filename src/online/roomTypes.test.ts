import { describe, expect, it } from "vitest";
import { generateRoomCode, isExpired, isStale, matchSeats, ROOM_TTL_MS, type RoomDoc } from "./roomTypes";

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

describe("room codes", () => {
  it("are 3 characters", () => {
    expect(generateRoomCode()).toMatch(/^[A-Z2-9]{3}$/);
  });

  it("can be reused only once the room is a day old", () => {
    expect(isExpired(doc({ createdAt: Date.now() - ROOM_TTL_MS + 5000 }))).toBe(false);
    expect(isExpired(doc({ createdAt: Date.now() - ROOM_TTL_MS - 5000 }))).toBe(true);
  });
});

describe("matchSeats", () => {
  it("shows me as You but keeps who everyone is", () => {
    const room = doc({
      seats: [
        { uid: "a", name: "PixelFox", kind: "human", account: true },
        { uid: "b", name: "Marcus", kind: "human" },
        { uid: "cpu", name: "CPU 1", kind: "cpu" },
      ],
    });
    expect(matchSeats(room, 0)).toEqual([
      { kind: "human", name: "You", online: { name: "PixelFox", account: true } },
      { kind: "remote", name: "Marcus", online: { name: "Marcus", account: false } },
      { kind: "cpu", name: "CPU 1", difficulty: 2 },
    ]);
  });
});
