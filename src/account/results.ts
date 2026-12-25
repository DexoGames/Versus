import { GAMES_DATA } from "../data/games";
import type { SeatConfig } from "../games/types";
import type { GameId } from "../online/roomTypes";
import type { Details } from "./details";
import { configured } from "./dexo-account-config.js";
import styles from "./Record.module.css";
import { loadAccount } from "./useAccount";

export interface GameResult {
  id: string;
  game: GameId;
  mode: "cpu" | "online";
  difficulty: number | null;
  result: "win" | "loss" | "draw";
  /** When it finished, in ms. Missing on results saved by older versions. */
  at?: number;
  details?: Details;
}

interface Finished {
  game: GameId;
  winners: number[];
  seats: SeatConfig[];
  online?: { code: string | null; createdAt?: number };
  /** What to remember about it, given my seat. */
  details?: (me: number) => Details;
}

/** What this game meant for the player at this screen, or null if it was a shared-screen game. */
export function toResult({ game, winners, seats, online, details }: Finished): GameResult | null {
  const humans = seats.flatMap((s, i) => (s.kind === "human" ? [i] : []));
  if (humans.length !== 1) return null;
  const draw = winners.length === 0 || winners.length === seats.length;
  return {
    id: online?.code && online.createdAt ? `${online.code}-${online.createdAt}` : crypto.randomUUID(),
    game,
    mode: online ? "online" : "cpu",
    difficulty: online ? null : (seats.find((s) => s.kind === "cpu")?.difficulty ?? null),
    result: draw ? "draw" : winners.includes(humans[0]) ? "win" : "loss",
    details: details?.(humans[0]),
  };
}

// Results wait here until they reach the account, so games played offline or
// before signing in still count.
const KEY = "versus-results";
const LIMIT = 200;

/** Games not yet saved to an account, which for a guest is all of them. */
export function waiting(): GameResult[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function recordResult(finished: Finished): void {
  const result = configured && toResult(finished);
  // An online game keeps its id, so a reload doesn't count it again.
  if (!result || waiting().some((r) => r.id === result.id)) return;
  localStorage.setItem(KEY, JSON.stringify([...waiting(), { ...result, at: Date.now() }].slice(-LIMIT)));
  void loadAccount()
    .then((m) => {
      if (signedIn) return send(m.rpc);
    })
    .catch(() => {});
}

let signedIn = false;
let sending: Promise<void> | null = null;

/** Saves waiting games to the account. */
export function send(rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>) {
  sending ??= (async () => {
    const batch = waiting();
    if (!batch.length) return;
    await rpc("record_versus", { results: batch });
    const sent = new Set(batch.map((r) => r.id));
    localStorage.setItem(KEY, JSON.stringify(waiting().filter((r) => !sent.has(r.id))));
  })().finally(() => (sending = null));
  return sending;
}

if (configured) {
  void loadAccount()
    .then((m) =>
      m.onUser((player) => {
        signedIn = Boolean(player);
        if (player) send(m.rpc).catch(() => {}); // still queued for next time
      }),
    )
    .catch(() => {});
}

export type Record3 = { win: number; loss: number; draw: number };

export function make(tag: string, className: string, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** Fills the account panel with wins, draws and losses for each game. */
export async function fillRecord(box: HTMLElement): Promise<void> {
  const { rpc } = await loadAccount();
  await send(rpc).catch(() => {});
  const record = await rpc<Partial<Record<GameId, Record3>>>(
    "versus_record",
  ).catch(() => null);
  if (record) box.append(...recordRows(record));
}

/** One row per game played, with a bar for how it's gone. */
export function recordRows(record: Partial<Record<GameId, Record3>>): HTMLElement[] {
  return GAMES_DATA.flatMap((game) => {
    const r = record[game.id];
    if (!r) return [];
    const row = make("div", styles.row);
    row.style.setProperty("--game", game.accent);
    const count = make("span", styles.count, `${r.win} won, ${r.loss} lost` + (r.draw ? `, ${r.draw} drawn` : ""));
    const bar = make("div", styles.bar);
    for (const part of ["win", "draw", "loss"] as const) {
      const piece = make("i", styles[part]);
      piece.style.flexGrow = String(r[part]);
      bar.append(piece);
    }
    row.append(make("span", "", game.title), count, bar);
    return [row];
  });
}
