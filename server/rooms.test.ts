import { describe, expect, it } from "vitest";
import type { RoomDoc, RoomRequest } from "../src/online/roomTypes";
import { change, leave, newRoom } from "./rooms";

const me = (name: string) => ({ name, account: false });
const create = (over = {}) =>
  newRoom(
    "host",
    { type: "create", game: "gridlock", config: {}, seatTarget: 2, cpuSeats: 0, state: {}, me: me("Sam"), ...over },
    1000,
  );
const join = (room: RoomDoc, uid: string, game: RoomDoc["game"] = "gridlock") =>
  change(room, uid, { type: "join", game, me: me(uid) });
const started = (over = {}) => change(join(create(over), "guest", create(over).game), "host", { type: "start" });
const move = (moveCount: number, mover: number): RoomRequest & { type: "move" } => ({
  type: "move",
  state: { at: moveCount },
  move: { x: moveCount },
  mover,
  moveCount,
});

describe("joining", () => {
  it("refuses another game's room, even to someone in it", () => {
    const room = create({ game: "spellout" });
    expect(() => join(room, "guest")).toThrow("That room is for Spellout");
    expect(() => join(room, "host")).toThrow("Spellout");
  });

  it("gives out each seat once and lets players back in", () => {
    const full = join(create(), "guest");
    expect(full.seats.map((s) => s.uid)).toEqual(["host", "guest"]);
    expect(join(full, "guest")).toBe(full);
    expect(() => join(full, "late")).toThrow("Room is full");
    const playing = change(full, "host", { type: "start" });
    expect(join(playing, "guest")).toBe(playing);
    expect(() => join(playing, "late")).toThrow("Game already started");
  });

  it("counts CPUs as seated", () => {
    const room = create({ game: "undercut", seatTarget: 3, cpuSeats: 1 });
    expect(join(room, "guest", "undercut").seats.map((s) => s.kind)).toEqual(["human", "cpu", "human"]);
    expect(() => create({ cpuSeats: 2 })).toThrow("Too many CPUs");
  });
});

describe("leaving", () => {
  it("frees a guest's seat, and the host's closes the room", () => {
    const room = join(create(), "guest");
    expect(leave(room, "guest")!.seats).toHaveLength(1);
    expect(leave(room, "host")).toBeNull();
    expect(leave(room, "stranger")).toBe(room);
  });

  it("keeps everyone's seat once the game is on", () => {
    const room = started();
    expect(leave(room, "host")).toBe(room);
  });
});

describe("playing", () => {
  it("only the host starts, and only a full room", () => {
    expect(() => change(create(), "host", { type: "start" })).toThrow("Someone left");
    expect(() => change(join(create(), "guest"), "guest", { type: "start" })).toThrow("Only the host");
  });

  it("takes each move once, in order, from its own seat", () => {
    const one = change(started(), "host", move(1, 0));
    expect(one).toMatchObject({ moveCount: 1, lastMover: 0, state: { at: 1 } });
    expect(change(one, "host", move(1, 0))).toBe(one);
    expect(() => change(one, "guest", move(3, 1))).toThrow("went missing");
    expect(() => change(one, "guest", move(2, 0))).toThrow("not your seat");
    expect(() => change(one, "stranger", move(2, 1))).toThrow("not in this room");
  });

  it("lets nobody show a number until everyone has picked", () => {
    let room = started({ game: "undercut" });
    const commit = (seat: number) => ({ type: "commit", round: 0, seat, hash: `h${seat}` }) as const;
    const reveal = (seat: number) => ({ type: "reveal", round: 0, seat, bid: 3, salt: "s" }) as const;
    const settle = { type: "settle", round: 0, state: { hand: 1 } } as const;
    room = change(room, "host", commit(0));
    expect(() => change(room, "host", reveal(0))).toThrow("Not everyone");
    expect(() => change(room, "host", commit(1))).toThrow("not your seat");
    expect(change(room, "host", { ...commit(0), hash: "changed my mind" })).toBe(room);
    room = change(room, "guest", commit(1));
    room = change(room, "host", reveal(0));
    expect(() => change(room, "host", settle)).toThrow("Not everyone");
    room = change(room, "guest", reveal(1));
    room = change(room, "guest", settle);
    expect(room).toMatchObject({ round: 1, commits: {}, reveals: {}, state: { hand: 1 } });
    expect(change(room, "host", settle)).toBe(room);
  });
});
