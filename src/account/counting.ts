import { useEffect } from "react";
import type { SeatConfig } from "../games/types";
import type { GameId } from "../online/roomTypes";
import { count } from "./dexo-count.js";

/** How a game is being played, for the visit counts: online, on a shared screen, or against a CPU of some level. */
export function modeOf(seats: SeatConfig[], online: boolean): string {
  if (online) return "online";
  if (seats.filter((s) => s.kind === "human").length !== 1) return "shared";
  return `cpu${seats.find((s) => s.kind === "cpu")?.difficulty ?? 2}`;
}

/** Counts a game as started when its board appears. */
export function useCountStart(game: GameId, { seats, online }: { seats: SeatConfig[]; online: boolean }): void {
  useEffect(() => {
    count("start", game, modeOf(seats, online));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
