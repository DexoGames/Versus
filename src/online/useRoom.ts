import { useCallback, useEffect, useRef, useState } from "react";
import { whoAmI, type Identity } from "../account/useAccount";
import type { Json } from "../games/types";
import { onlineConfigured, Refused, RoomConnection, type Reply } from "./connection";
import { playerToken } from "./player";
import {
  generateRoomCode,
  isStale,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  type GameId,
  type RoomDoc,
  type RoomRequest,
} from "./roomTypes";

/**
 * Room lifecycle for the game pages, over a connection to the room server
 * (server/index.ts) that mends itself.
 *
 * The engine stays authoritative on every client: peers receive the last move
 * and re-validate it locally before trusting the snapshot, so an illegal
 * write is rejected/flagged rather than silently accepted. The server
 * additionally only lets players play their own seats.
 */

export interface RoomHandle {
  configured: boolean;
  code: string | null;
  room: RoomDoc | null;
  myUid: string | null;
  /** My seat index, -1 if not seated. */
  mySeat: number;
  isHost: boolean;
  error: string | null;
  /** The server can't be reached right now; retrying in the background. */
  offline: boolean;
  busy: boolean;
  createRoom: (
    game: GameId,
    config: Json,
    seatTarget: number,
    initialState: Json,
    cpuSeats?: number,
  ) => Promise<string>;
  joinRoom: (code: string) => Promise<void>;
  /** Rename my seat, for signing in or out while the room is waiting. */
  setIdentity: (me: Identity) => Promise<void>;
  startGame: () => Promise<void>;
  /** Push a validated move + resulting state. */
  sendMove: (state: Json, move: Json, mover: number) => Promise<void>;
  /** Highest move number this session has sent. */
  sentCount: () => number;
  /** Undercut: commit + reveal secret bids for hand `round`. */
  sendCommit: (round: number, seatIndex: number, hash: string) => Promise<void>;
  sendReveal: (round: number, seatIndex: number, bid: number, salt: string) => Promise<void>;
  /** Close hand `round`. Any player may; the first one to land wins. */
  checkpointRound: (state: Json, round: number) => Promise<void>;
  /**
   * Stop following the room. While it is still waiting, a guest also gives
   * up their seat and the host closes the room for everyone.
   */
  leave: () => void;
}

/** What a match should say about the connection, or null when all is well. */
export function connectionStatus(room: RoomHandle): string | null {
  return room.error ?? (room.offline ? "Connection lost, reconnecting…" : null);
}

/** How long to keep someone waiting on a button. */
const PATIENCE_MS = 15000;

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useRoom(game: GameId): RoomHandle {
  const [code, setCode] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  // Mirrors for async work and leave(), which must not see stale closures.
  const connRef = useRef<RoomConnection | null>(null);
  const roomRef = useRef<RoomDoc | null>(null);
  const sent = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      connRef.current?.close();
      connRef.current = null;
    };
  }, []);

  /** Take in the room from any message, ignoring late arrivals. */
  const accept = useCallback((conn: RoomConnection, next: RoomDoc) => {
    if (connRef.current !== conn || isStale(roomRef.current, next)) return;
    roomRef.current = next;
    setRoom(next);
  }, []);

  const drop = useCallback((message: string | null, leaving = false) => {
    connRef.current?.close(leaving);
    connRef.current = null;
    roomRef.current = null;
    setCode(null);
    setRoom(null);
    setOffline(false);
    setError(message);
  }, []);

  /** Connect to a room and make or join it, then follow it until we leave. */
  const enter = useCallback(
    async (roomCode: string, request: RoomRequest) => {
      const conn: RoomConnection = new RoomConnection(roomCode, playerToken(), {
        onRoom: (next) => accept(conn, next),
        onClosed: () => connRef.current === conn && drop("That room was closed"),
        onOffline: (is) => connRef.current === conn && setOffline(is),
      });
      try {
        const { room: first } = await conn.ask(request, PATIENCE_MS);
        if (!mounted.current) throw new Error("Left the page");
        connRef.current?.close();
        connRef.current = conn;
        roomRef.current = null;
        sent.current = 0;
        setMyUid(conn.uid);
        setCode(roomCode);
        accept(conn, first);
      } catch (e) {
        conn.close();
        throw e;
      }
    },
    [accept, drop],
  );

  /** For create and join, where someone is watching a button. */
  const whileBusy = useCallback(async <T,>(run: () => Promise<T>): Promise<T> => {
    setBusy(true);
    setError(null);
    try {
      return await run();
    } catch (e) {
      setError(messageOf(e));
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  const createRoom = useCallback<RoomHandle["createRoom"]>(
    (game, config, seatTarget, initialState, cpuSeats = 0) =>
      whileBusy(async () => {
        const me = await whoAmI();
        for (let attempt = 0; attempt < 5; attempt++) {
          const roomCode = generateRoomCode();
          try {
            await enter(roomCode, { type: "create", game, config, seatTarget, cpuSeats, state: initialState, me });
            return roomCode;
          } catch (e) {
            if (!(e instanceof Refused && e.taken)) throw e;
          }
        }
        throw new Error("Couldn't find a free room code — try again");
      }),
    [enter, whileBusy],
  );

  const joinRoom = useCallback<RoomHandle["joinRoom"]>(
    (rawCode) =>
      whileBusy(async () => {
        const roomCode = normalizeRoomCode(rawCode);
        if (roomCode.length !== ROOM_CODE_LENGTH) throw new Error("Room not found");
        await enter(roomCode, { type: "join", game, me: await whoAmI() });
      }),
    [game, enter, whileBusy],
  );

  /** Ask for a change to the current room. It is asked again until it lands or we leave. */
  const send = useCallback(
    async (request: RoomRequest, patience?: number): Promise<Reply | null> => {
      const conn = connRef.current;
      if (!conn) throw new Error("Not in a room");
      try {
        const reply = await conn.ask(request, patience);
        if (connRef.current !== conn) return null;
        // Beaten to it, by a move from before a reload: have the sync adopt
        // the server's position.
        if (!reply.landed) sent.current = 0;
        setError(null);
        accept(conn, reply.room);
        return reply;
      } catch (e) {
        if (connRef.current === conn) {
          console.error("Couldn't update the room", e);
          setError(messageOf(e));
        }
        return null;
      }
    },
    [accept],
  );

  const setIdentity = useCallback<RoomHandle["setIdentity"]>(
    async (me) => void (await send({ type: "rename", me }, PATIENCE_MS)),
    [send],
  );

  const startGame = useCallback(async () => {
    setBusy(true);
    await send({ type: "start" }, PATIENCE_MS);
    setBusy(false);
  }, [send]);

  const sendMove = useCallback<RoomHandle["sendMove"]>(
    async (state, move, mover) => {
      // Numbered here, not on the server, so asking again can't count twice
      // and Gridlock's quick double move still gets two numbers.
      const moveCount = Math.max(sent.current, roomRef.current?.moveCount ?? 0) + 1;
      sent.current = moveCount;
      await send({ type: "move", state, move, mover, moveCount });
    },
    [send],
  );

  const sentCount = useCallback(() => sent.current, []);

  const sendCommit = useCallback<RoomHandle["sendCommit"]>(
    async (round, seat, hash) => void (await send({ type: "commit", round, seat, hash })),
    [send],
  );

  const sendReveal = useCallback<RoomHandle["sendReveal"]>(
    async (round, seat, bid, salt) => void (await send({ type: "reveal", round, seat, bid, salt })),
    [send],
  );

  const checkpointRound = useCallback<RoomHandle["checkpointRound"]>(
    async (state, round) => void (await send({ type: "settle", state, round })),
    [send],
  );

  const leave = useCallback(() => drop(null, true), [drop]);

  const mySeat = room && myUid ? room.seats.findIndex((s) => s.uid === myUid) : -1;

  return {
    configured: onlineConfigured,
    code,
    room,
    myUid,
    mySeat,
    isHost: Boolean(room && myUid && room.hostUid === myUid),
    error,
    offline,
    busy,
    createRoom,
    joinRoom,
    setIdentity,
    startGame,
    sendMove,
    sentCount,
    sendCommit,
    sendReveal,
    checkpointRound,
    leave,
  };
}
