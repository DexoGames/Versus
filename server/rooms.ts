import { GAMES_DATA } from "../src/data/games";
import type { RoomDoc, RoomRequest, RoomSeat } from "../src/online/roomTypes";

/**
 * What players may do to a room. Whether a move is legal is up to the players:
 * each one checks every move through the game's own engine.
 */

/** A request the player should be told was turned down. */
export class Refusal extends Error {
  constructor(
    message: string,
    /** The room code belongs to another room. */
    readonly taken = false,
  ) {
    super(message);
  }
}

type Create = Extract<RoomRequest, { type: "create" }>;

export function newRoom(uid: string, request: Create, now: number): RoomDoc {
  const { game, config, seatTarget, cpuSeats, state } = request;
  if (!GAMES_DATA.some((g) => g.id === game)) throw new Refusal("Unknown game");
  if (![2, 3, 4].includes(seatTarget)) throw new Refusal("Rooms are for 2 to 4 players");
  if (!Number.isInteger(cpuSeats) || cpuSeats < 0 || cpuSeats >= seatTarget) throw new Refusal("Too many CPUs");
  const seats = [seatFor(uid, request.me)];
  for (let i = 1; i <= cpuSeats; i++) seats.push({ uid: "cpu", name: `CPU ${i}`, kind: "cpu" });
  return {
    game,
    status: "waiting",
    config,
    seats,
    seatTarget,
    hostUid: uid,
    state,
    moveCount: 0,
    lastMove: null,
    lastMover: -1,
    commits: {},
    reveals: {},
    round: 0,
    createdAt: now,
  };
}

function seatFor(uid: string, { name, account }: { name: string; account: boolean }): RoomSeat {
  return { uid, name: String(name).slice(0, 20), kind: "human", account: Boolean(account) };
}

/**
 * The room after `request`, or the same object if there is nothing left to do,
 * so requests are safe to send again.
 */
export function change(room: RoomDoc, uid: string, request: Exclude<RoomRequest, Create>): RoomDoc {
  const mySeat = room.seats.findIndex((s) => s.uid === uid);

  if (request.type === "join") {
    if (room.game !== request.game) {
      throw new Refusal(`That room is for ${GAMES_DATA.find((g) => g.id === room.game)!.title}`);
    }
    if (mySeat !== -1) return room;
    if (room.status !== "waiting") throw new Refusal("Game already started");
    if (room.seats.length >= room.seatTarget) throw new Refusal("Room is full");
    return { ...room, seats: [...room.seats, seatFor(uid, request.me)] };
  }

  if (mySeat === -1) throw new Refusal("You're not in this room");
  const isHost = uid === room.hostUid;

  if (request.type === "rename") {
    if (room.status !== "waiting") return room;
    return { ...room, seats: room.seats.map((s, i) => (i === mySeat ? seatFor(uid, request.me) : s)) };
  }
  if (request.type === "start") {
    if (!isHost) throw new Refusal("Only the host can start");
    if (room.status !== "waiting") return room;
    if (room.seats.length < room.seatTarget) throw new Refusal("Someone left the room");
    return { ...room, status: "active" };
  }

  if (room.status !== "active") throw new Refusal("The game hasn't started");
  /** Everyone plays their own seat, and the host the CPUs' too. */
  const checkSeat = (seat: number) => {
    if (seat !== mySeat && !(isHost && room.seats[seat]?.kind === "cpu")) throw new Refusal("That's not your seat");
  };

  if (request.type === "move") {
    const { state, move, mover, moveCount } = request;
    checkSeat(mover);
    if (room.moveCount >= moveCount) return room;
    if (moveCount !== room.moveCount + 1) throw new Refusal("A move went missing");
    return { ...room, state, lastMove: move, lastMover: mover, moveCount };
  }

  // Undercut: every seat commits to a hidden number, then all are revealed.
  if (request.round !== room.round) return room;
  const everySeat = (done: Record<string, unknown>) => Object.keys(done).length >= room.seatTarget;
  switch (request.type) {
    case "commit": {
      const { seat, hash } = request;
      checkSeat(seat);
      if (room.commits[seat]) return room;
      return { ...room, commits: { ...room.commits, [seat]: hash } };
    }
    case "reveal": {
      const { seat, bid, salt } = request;
      checkSeat(seat);
      if (room.reveals[seat]) return room;
      if (!everySeat(room.commits)) throw new Refusal("Not everyone has picked a number");
      return { ...room, reveals: { ...room.reveals, [seat]: { bid, salt } } };
    }
    case "settle":
      if (!everySeat(room.reveals)) throw new Refusal("Not everyone has shown their number");
      return { ...room, state: request.state, round: room.round + 1, commits: {}, reveals: {} };
    default:
      throw new Refusal("Unknown request");
  }
}

/** Before the start, a guest gives up their seat and the host closes the room (null). */
export function leave(room: RoomDoc, uid: string): RoomDoc | null {
  if (room.status !== "waiting" || !room.seats.some((s) => s.uid === uid)) return room;
  if (uid === room.hostUid) return null;
  return { ...room, seats: room.seats.filter((s) => s.uid !== uid) };
}
