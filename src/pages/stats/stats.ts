import type { GridlockDetails, SpelloutDetails, UndercutDetails } from "../../account/details";
import type { GameResult, Record3 } from "../../account/results";
import type { ArchetypeKey } from "../../games/gridlock/openings";
import type { Difficulty } from "../../games/types";
import { BID_MAX } from "../../games/undercut/engine";
import type { GameId } from "../../online/roomTypes";

/** A finished game, whether from the account or still waiting on this device. */
export type PlayedGame = Omit<GameResult, "id">;

export interface Stats {
  total: Record3;
  /** Wins in a row, now and at best. */
  streak: number;
  bestStreak: number;
  /** The last ten results, oldest first. */
  form: GameResult["result"][];
  games: Partial<Record<GameId, Record3>>;
  /** By CPU, then game. */
  cpu: Record<Difficulty, Partial<Record<GameId, Record3>>>;
  /** Games per day, keyed by dayKey. */
  days: Map<string, number>;
  biggestWin: GridlockDetails | null;
  opening: ArchetypeKey | null;
  longestWord: string | null;
  wordsFinished: number;
  misspelt: number;
  /** Times each number was picked, or null before any were counted. */
  picks: number[] | null;
  undercuts: number;
}

export const played = (r: Record3) => r.win + r.loss + r.draw;

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const none = (): Record3 => ({ win: 0, loss: 0, draw: 0 });

export function computeStats(played: PlayedGame[]): Stats {
  const games = [...played].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const s: Stats = {
    total: none(),
    streak: 0,
    bestStreak: 0,
    form: games.slice(-10).map((g) => g.result),
    games: {},
    cpu: { 1: {}, 2: {}, 3: {}, 4: {} },
    days: new Map(),
    biggestWin: null,
    opening: null,
    longestWord: null,
    wordsFinished: 0,
    misspelt: 0,
    picks: null,
    undercuts: 0,
  };
  const openings = new Map<ArchetypeKey, number>();

  for (const g of games) {
    s.total[g.result]++;
    (s.games[g.game] ??= none())[g.result]++;
    if (g.mode === "cpu" && g.difficulty) {
      (s.cpu[g.difficulty as Difficulty][g.game] ??= none())[g.result]++;
    }
    s.streak = g.result === "win" ? s.streak + 1 : 0;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (g.at) {
      const day = dayKey(new Date(g.at));
      s.days.set(day, (s.days.get(day) ?? 0) + 1);
    }

    if (!g.details) continue;
    if (g.game === "gridlock") {
      const d = g.details as GridlockDetails;
      const lead = d.mine - d.theirs;
      const best = s.biggestWin ? s.biggestWin.mine - s.biggestWin.theirs : 0;
      if (g.result === "win" && lead > best) s.biggestWin = d;
      if (d.opening) openings.set(d.opening, (openings.get(d.opening) ?? 0) + 1);
    } else if (g.game === "spellout") {
      const { word, misspelt } = g.details as SpelloutDetails;
      if (word) {
        s.wordsFinished++;
        if (word.length > (s.longestWord?.length ?? 0)) s.longestWord = word;
      }
      if (misspelt) s.misspelt++;
    } else {
      const d = g.details as UndercutDetails;
      s.picks ??= new Array<number>(BID_MAX).fill(0);
      d.picks.forEach((n, i) => (s.picks![i] += n));
      s.undercuts += d.undercuts;
    }
  }

  let most = 0;
  for (const [key, n] of openings) {
    if (n > most) [most, s.opening] = [n, key];
  }
  return s;
}
