import { useCallback, useEffect, useRef, useState } from "react";
import { whoAmI, type Identity } from "../account/useAccount";
import { GAMES_DATA } from "../data/games";
import type { Json } from "../games/types";
import { ensureAuth, getRealtime, getRest, onlineConfigured } from "./firebase";
import {
  generateRoomCode,
  isExpired,
  isStale,
  normalizeRoomCode,
  ROOM_TTL_MS,
  type GameId,
  type RoomDoc,
  type RoomSeat,
} from "./roomTypes";

/**
 * Room lifecycle + realtime sync over Firestore.
 *
 * Reads: a realtime listener for speed, plus a light poll (and an immediate
 * one whenever the tab wakes or the network returns) so a dead listener only
 * ever costs a few seconds. Writes: REST transactions that check the room
 * before writing, which makes them safe to retry until they land.
 *
 * The engine stays authoritative on every client: peers receive the last move
 * and re-validate it locally before trusting the snapshot, so an illegal
 * write is rejected/flagged rather than silently accepted. Firestore rules
 * (firestore.rules) additionally restrict writes to seated players.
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

const POLL_MS = 5000;
/** Faster poll while the listener is missing updates that polls are finding. */
const LAGGING_POLL_MS = 1500;
/** Slower poll once nothing has happened for a while. */
const IDLE_POLL_MS = 15000;
const IDLE_AFTER_MS = 2 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A hung request counts as a failed one. */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Object.assign(new Error("The server took too long"), { code: "timeout" })),
      REQUEST_TIMEOUT_MS,
    );
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Errors a retry can't fix: our own (no code) and outright refusals. */
function isPermanent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return !(e instanceof TypeError); // TypeError: failed fetch/import
  return ["permission-denied", "not-found", "invalid-argument"].includes(code);
}

async function withRetry<T>(
  run: () => Promise<T>,
  keepGoing: (attempt: number) => boolean,
  onFailure?: () => void,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTimeout(run());
    } catch (e) {
      if (isPermanent(e) || !keepGoing(attempt)) throw e;
      onFailure?.();
      await sleep(Math.min(500 * 2 ** (attempt - 1), 5000));
    }
  }
}

/** For create/join/start, where someone is watching a button. */
const fewTries = (attempt: number) => attempt < 4;

/** Read the room, decide what to change (null = nothing), write it atomically. */
async function transact(
  roomCode: string,
  change: (doc: RoomDoc) => { fields: Record<string, unknown>; next: RoomDoc } | null,
): Promise<RoomDoc> {
  const { db, fs } = await getRest();
  const ref = fs.doc(db, "rooms", roomCode);
  return fs.runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error(`Room ${roomCode} not found`);
    const doc = snap.data() as RoomDoc;
    const result = change(doc);
    if (!result) return doc;
    tx.update(ref, { ...result.fields, updatedAt: Date.now() });
    return result.next;
  });
}

export function useRoom(game: GameId): RoomHandle {
  const [code, setCode] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  // Mirrors for async work and leave(), which must not see stale closures.
  const codeRef = useRef<string | null>(null);
  const roomRef = useRef<RoomDoc | null>(null);
  const uidRef = useRef<string | null>(null);
  const lastChange = useRef(0);
  const sent = useRef(0);
  const sendQueue = useRef<Promise<unknown>>(Promise.resolve());

  /** Take in a room snapshot from any source, ignoring late arrivals. */
  const accept = useCallback((roomCode: string, next: RoomDoc) => {
    if (codeRef.current !== roomCode || isStale(roomRef.current, next)) return;
    if (roomRef.current?.updatedAt !== next.updatedAt) lastChange.current = Date.now();
    roomRef.current = next;
    setRoom(next);
  }, []);

  const drop = useCallback((message: string | null) => {
    codeRef.current = null;
    roomRef.current = null;
    setCode(null);
    setRoom(null);
    setOffline(false);
    setError(message);
  }, []);

  const enter = useCallback(
    (roomCode: string, first: RoomDoc) => {
      codeRef.current = roomCode;
      roomRef.current = null;
      sent.current = 0;
      sendQueue.current = Promise.resolve();
      setCode(roomCode);
      accept(roomCode, first);
    },
    [accept],
  );

  // Follow the room for as long as we're in it.
  useEffect(() => {
    if (!code) return;
    let stopped = false;
    let unsubscribe: (() => void) | null = null;
    let timer: number | undefined;
    let failures = 0;
    let lagging = false;
    lastChange.current = Date.now();

    const listen = async () => {
      try {
        const [db, fs] = await getRealtime();
        if (stopped || unsubscribe) return;
        unsubscribe = fs.onSnapshot(
          fs.doc(db, "rooms", code),
          // Missing rooms are left to the poll: offline, the listener reports
          // an unknown document as missing.
          (snap) => {
            if (stopped || !snap.exists()) return;
            const next = snap.data() as RoomDoc;
            if (next.updatedAt !== roomRef.current?.updatedAt) lagging = false;
            accept(code, next);
          },
          (e) => {
            console.warn("Room listener stopped, will reopen", e);
            unsubscribe = null;
          },
        );
      } catch (e) {
        console.warn("Couldn't open the room listener", e);
      }
    };

    const poll = async () => {
      window.clearTimeout(timer);
      if (!unsubscribe) void listen();
      try {
        const { db, fs } = await getRest();
        const snap = await withTimeout(fs.getDoc(fs.doc(db, "rooms", code)));
        if (stopped) return;
        if (!snap.exists()) {
          drop("That room was closed");
          return;
        }
        failures = 0;
        setOffline(false);
        const before = roomRef.current;
        accept(code, snap.data() as RoomDoc);
        if (roomRef.current !== before && roomRef.current?.updatedAt !== before?.updatedAt) {
          lagging = true;
        }
      } catch (e) {
        if (stopped) return;
        console.warn("Room poll failed", e);
        if (++failures >= 2) setOffline(true);
      }
      schedule();
    };

    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || document.hidden) return; // resumes on visibilitychange
      const idle = Date.now() - lastChange.current > IDLE_AFTER_MS;
      timer = window.setTimeout(() => void poll(), idle ? IDLE_POLL_MS : lagging ? LAGGING_POLL_MS : POLL_MS);
    };

    const wake = () => {
      if (!document.hidden) void poll();
    };

    void listen();
    schedule();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      unsubscribe?.();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("online", wake);
    };
  }, [code, accept, drop]);

  const createRoom = useCallback<RoomHandle["createRoom"]>(
    async (game, config, seatTarget, initialState, cpuSeats = 0) => {
      setBusy(true);
      setError(null);
      try {
        const [uid, me] = await Promise.all([withRetry(ensureAuth, fewTries), whoAmI()]);
        uidRef.current = uid;
        setMyUid(uid);
        const seats: RoomSeat[] = [{ uid, ...me, kind: "human" }];
        for (let i = 0; i < cpuSeats; i++) {
          seats.push({ uid: "cpu", name: `CPU ${i + 1}`, kind: "cpu" });
        }
        const now = Date.now();
        const docData: RoomDoc = {
          game,
          status: "waiting",
          config,
          seats,
          seatUids: seats.map((s) => s.uid),
          seatTarget,
          hostUid: uid,
          state: initialState,
          moveCount: 0,
          lastMove: null,
          lastMover: -1,
          commits: {},
          reveals: {},
          round: 0,
          createdAt: now,
          updatedAt: now,
          expireAt: new Date(now + ROOM_TTL_MS),
        };
        // Claim a free code atomically so a collision can never clobber
        // someone else's room.
        let roomCode = "";
        for (let attempt = 0; attempt < 5 && !roomCode; attempt++) {
          const candidate = generateRoomCode();
          const claimed = await withRetry(async () => {
            const { db, fs } = await getRest();
            const ref = fs.doc(db, "rooms", candidate);
            return fs.runTransaction(db, async (tx) => {
              const existing = await tx.get(ref);
              if (existing.exists()) {
                // Ours already if a retry follows a lost response.
                const found = existing.data() as RoomDoc;
                if (found.hostUid === uid && found.createdAt === now) return true;
                if (!isExpired(found)) return false;
              }
              tx.set(ref, docData);
              return true;
            });
          }, fewTries).catch((e) => {
            // An expired room we may not replace: try another code.
            if ((e as { code?: unknown } | null)?.code === "permission-denied") return false;
            throw e;
          });
          if (claimed) roomCode = candidate;
        }
        if (!roomCode) throw new Error("Couldn't find a free room code — try again");
        enter(roomCode, docData);
        return roomCode;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [enter],
  );

  const joinRoom = useCallback<RoomHandle["joinRoom"]>(
    async (rawCode) => {
      setBusy(true);
      setError(null);
      try {
        const roomCode = normalizeRoomCode(rawCode);
        const [uid, me] = await Promise.all([withRetry(ensureAuth, fewTries), whoAmI()]);
        uidRef.current = uid;
        setMyUid(uid);
        const joined = await withRetry(
          () =>
            transact(roomCode, (data) => {
              // Rooms from older versions may not say which game they're for.
              const other = GAMES_DATA.find((g) => g.id === data.game && g.id !== game);
              if (other) throw new Error(`Room ${roomCode} is a ${other.title} game`);
              if (data.seatUids.includes(uid)) return null; // rejoin
              if (isExpired(data)) throw new Error(`Room ${roomCode} not found`);
              if (data.status !== "waiting") throw new Error("Game already started");
              if (data.seats.length >= data.seatTarget) throw new Error("Room is full");
              const fields = {
                seats: [...data.seats, { uid, ...me, kind: "human" as const }],
                seatUids: [...data.seatUids, uid],
              };
              return { fields, next: { ...data, ...fields } };
            }),
          fewTries,
        );
        enter(roomCode, joined);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [game, enter],
  );

  /**
   * Write to the current room, in order, retrying until it lands or we leave.
   * `change` re-runs against the live room each time, so it must return null
   * when there's nothing left to do.
   */
  const send = useCallback(
    (
      change: (doc: RoomDoc) => { fields: Record<string, unknown>; next: RoomDoc } | null,
      keepGoing: (attempt: number) => boolean = () => true,
    ): Promise<void> => {
      const roomCode = codeRef.current;
      if (!roomCode) return Promise.reject(new Error("Not in a room"));
      const run = async () => {
        try {
          const next = await withRetry(
            () => transact(roomCode, change),
            (attempt) => codeRef.current === roomCode && keepGoing(attempt),
            () => codeRef.current === roomCode && setOffline(true),
          );
          if (codeRef.current !== roomCode) return;
          setOffline(false);
          setError(null);
          accept(roomCode, next);
        } catch (e) {
          if (codeRef.current !== roomCode) return;
          console.error("Couldn't update the room", e);
          setError(e instanceof Error ? e.message : String(e));
        }
      };
      const result = sendQueue.current.then(run);
      sendQueue.current = result;
      return result;
    },
    [accept],
  );

  const setIdentity = useCallback<RoomHandle["setIdentity"]>(
    ({ name, account }) =>
      send((doc) => {
        const mine = doc.seats.find((s) => s.uid === uidRef.current);
        if (doc.status !== "waiting" || !mine) return null;
        if (mine.name === name && Boolean(mine.account) === account) return null;
        const seats = doc.seats.map((s) => (s === mine ? { ...s, name, account } : s));
        return { fields: { seats }, next: { ...doc, seats } };
      }, fewTries),
    [send],
  );

  const startGame = useCallback(async () => {
    setBusy(true);
    await send((doc) => {
      if (doc.status !== "waiting") return null;
      if (doc.seats.length < doc.seatTarget) throw new Error("Someone left the room");
      const fields = { status: "active" as const };
      return { fields, next: { ...doc, ...fields } };
    }, fewTries);
    setBusy(false);
  }, [send]);

  const sendMove = useCallback<RoomHandle["sendMove"]>(
    (state, lastMove, lastMover) => {
      // Numbered here, not on the server, so a retry can't count twice and
      // Gridlock's quick double move still gets two numbers.
      const moveCount = Math.max(sent.current, roomRef.current?.moveCount ?? 0) + 1;
      sent.current = moveCount;
      return send((doc) => {
        if (doc.moveCount >= moveCount) {
          // Already there: this move landed earlier, or one from before a
          // reload did. Either way, have the sync adopt the server's position.
          sent.current = 0;
          return null;
        }
        const fields = { state, lastMove, lastMover, moveCount };
        return { fields, next: { ...doc, ...fields } };
      });
    },
    [send],
  );

  const sentCount = useCallback(() => sent.current, []);

  const sendCommit = useCallback<RoomHandle["sendCommit"]>(
    (round, seatIndex, hash) =>
      send((doc) => {
        if (doc.round !== round || doc.commits[seatIndex]) return null;
        return {
          fields: { [`commits.${seatIndex}`]: hash },
          next: { ...doc, commits: { ...doc.commits, [seatIndex]: hash } },
        };
      }),
    [send],
  );

  const sendReveal = useCallback<RoomHandle["sendReveal"]>(
    (round, seatIndex, bid, salt) =>
      send((doc) => {
        if (doc.round !== round || doc.reveals[seatIndex]) return null;
        return {
          fields: { [`reveals.${seatIndex}`]: { bid, salt } },
          next: { ...doc, reveals: { ...doc.reveals, [seatIndex]: { bid, salt } } },
        };
      }),
    [send],
  );

  const checkpointRound = useCallback<RoomHandle["checkpointRound"]>(
    (state, round) =>
      send((doc) => {
        if (doc.round !== round) return null;
        const fields = { state, round: round + 1, commits: {}, reveals: {} };
        return { fields, next: { ...doc, ...fields } };
      }),
    [send],
  );

  const leave = useCallback(() => {
    const leftCode = codeRef.current;
    const leftRoom = roomRef.current;
    const uid = uidRef.current;
    drop(null);
    if (!leftCode || !leftRoom || !uid || leftRoom.status !== "waiting") return;

    // Best effort: free the seat (guest) or close the room (host).
    void (async () => {
      try {
        if (leftRoom.hostUid === uid) {
          const { db, fs } = await getRest();
          await fs.deleteDoc(fs.doc(db, "rooms", leftCode));
          return;
        }
        await transact(leftCode, (data) => {
          if (data.status !== "waiting") return null;
          const fields = {
            seats: data.seats.filter((s) => s.uid !== uid),
            seatUids: data.seatUids.filter((id) => id !== uid),
          };
          return { fields, next: { ...data, ...fields } };
        });
      } catch (e) {
        console.warn("Couldn't clean up room on leave", e);
      }
    })();
  }, [drop]);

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
