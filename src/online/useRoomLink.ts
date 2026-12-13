import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { getDisplayName } from "./firebase";
import type { RoomHandle } from "./useRoom";

/**
 * Keeps `?room=CODE` in step with the room this page is in:
 * - arriving with ?room=CODE auto-joins (or re-seats you after a reload),
 * - creating/joining a room writes the code into the URL, so the address bar
 *   is the share link and a refresh lands you back in your seat,
 * - leaving the room clears it again.
 *
 * Returns the code from the URL (for the initial lobby tab / join box).
 */
export function useRoomLink(room: RoomHandle): string | null {
  const [searchParams, setSearchParams] = useSearchParams();
  const roomParam = searchParams.get("room");

  // Once per code: StrictMode re-runs effects, and a failed join (room gone,
  // full) shouldn't retry in a loop.
  const attempted = useRef<string | null>(null);
  useEffect(() => {
    if (roomParam && attempted.current !== roomParam) {
      attempted.current = roomParam;
    } else {
      return;
    }
    if (room.configured && !room.code && !room.busy && !room.error) {
      void room.joinRoom(roomParam, getDisplayName() || "Guest").catch(() => {
        // Surfaced via room.error in the lobby.
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomParam, room.configured]);

  const prevCode = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevCode.current;
    prevCode.current = room.code;
    const next = new URLSearchParams(searchParams);
    if (room.code && roomParam !== room.code) {
      next.set("room", room.code);
      setSearchParams(next, { replace: true });
    } else if (!room.code && prev && roomParam) {
      next.delete("room");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.code]);

  return roomParam;
}
