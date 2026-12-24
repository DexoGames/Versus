import type { Json, SeatConfig } from "../games/types";

export type GameId = "gridlock" | "spellout" | "undercut";
export type RoomStatus = "waiting" | "active" | "finished";

export interface RoomSeat {
  /** Auth uid, or "cpu" for host-run CPU seats. */
  uid: string;
  name: string;
  kind: "human" | "cpu";
  /** `name` is a signed-in player's username. Missing or false for guests. */
  account?: boolean;
}

export interface RoomDoc {
  game: GameId;
  status: RoomStatus;
  /** Game-specific settings: gridSize/playerCount or matchTarget. */
  config: Json;
  seats: RoomSeat[];
  /** seats[i].uid, mirrored flat so Firestore rules can check membership. */
  seatUids: string[];
  /** Seats the game needs before the host can start. */
  seatTarget: number;
  hostUid: string;
  /** Serialized engine state — the canonical game position. */
  state: Json | null;
  /** Monotonic move counter for ordering + gap detection. */
  moveCount: number;
  /** The most recent move, so peers can re-validate it locally. */
  lastMove: Json | null;
  lastMover: number;
  /**
   * Undercut commit-reveal: hashed bids land first; actual bids + salts only
   * after every seat has committed, so nobody can peek pre-reveal.
   */
  commits: Record<string, string>;
  reveals: Record<string, { bid: number; salt: string }>;
  round: number;
  createdAt: number;
  updatedAt: number;
  /** Firestore TTL field: abandoned rooms are deleted after this. */
  expireAt: Date;
}

/** The room's seats as this player's match sees them. */
export function matchSeats(doc: RoomDoc, mySeat: number): SeatConfig[] {
  return doc.seats.map((seat, i) => {
    if (seat.kind === "cpu") return { kind: "cpu", name: seat.name, difficulty: 2 };
    return {
      kind: i === mySeat ? "human" : "remote",
      name: i === mySeat ? "You" : seat.name,
      online: { name: seat.name, account: Boolean(seat.account) },
    };
  });
}

/** How long a room lives before its code can be reused (also in firestore.rules). */
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export function isExpired(room: RoomDoc): boolean {
  return Date.now() - room.createdAt > ROOM_TTL_MS;
}

export const ROOM_CODE_LENGTH = 3;

/** Human-friendly room codes: no 0/O or 1/I lookalikes. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRoomCode(length = ROOM_CODE_LENGTH): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z2-9]/g, "");
}

const STATUS_RANK: Record<RoomStatus, number> = { waiting: 0, active: 1, finished: 2 };

/**
 * Is `next` older than `prev`? Snapshots arrive from the listener, polls and
 * our own writes in any order, so a late one must never rewind the game.
 * Seats can come and go while waiting, so there the latest arrival wins.
 */
export function isStale(prev: RoomDoc | null, next: RoomDoc): boolean {
  if (!prev) return false;
  const progress = (d: RoomDoc) => [
    STATUS_RANK[d.status],
    d.round,
    d.moveCount,
    Object.keys(d.commits).length,
    Object.keys(d.reveals).length,
  ];
  const a = progress(prev);
  const b = progress(next);
  const i = a.findIndex((v, k) => v !== b[k]);
  return i !== -1 && b[i] < a[i];
}

/** SHA-256 hex of a bid + salt, the Undercut commitment. */
export async function hashBid(bid: number, salt: string): Promise<string> {
  // Browsers only expose crypto.subtle on https (and localhost).
  if (!crypto.subtle) throw new Error("Online Undercut needs a secure (https) connection");
  const data = new TextEncoder().encode(`${bid}|${salt}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function randomSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
