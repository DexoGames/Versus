import type { ArchetypeKey, OpeningResult } from "../games/gridlock/openings";
import type { GridlockState } from "../games/gridlock/types";
import type { SpelloutState } from "../games/spellout/types";
import { BID_MAX } from "../games/undercut/engine";
import type { UndercutState } from "../games/undercut/types";

/** What's worth remembering about a finished game, from one player's seat. */
export type Details = GridlockDetails | SpelloutDetails | UndercutDetails;

export interface GridlockDetails {
  /** My area, and the best of everyone else's. */
  mine: number;
  theirs: number;
  opening?: ArchetypeKey;
}

export interface SpelloutDetails {
  /** The word I won by finishing. */
  word?: string;
  /** I lost by playing a dead letter. */
  misspelt?: boolean;
}

export interface UndercutDetails {
  /** How many times I picked each number, 1 to 10. */
  picks: number[];
  /** Turns I won by sitting one above someone. */
  undercuts: number;
}

export function gridlockDetails(
  state: GridlockState,
  me: number,
  opening: OpeningResult | null,
): GridlockDetails {
  return {
    mine: state.scores[me],
    theirs: Math.max(...state.scores.filter((_, i) => i !== me)),
    opening: opening?.players[me]?.key,
  };
}

export function spelloutDetails(state: SpelloutState, me: number): SpelloutDetails {
  if (state.reason === "completed-word") {
    return state.winners.includes(me) ? { word: state.fragment } : {};
  }
  return state.winners.includes(me) ? {} : { misspelt: true };
}

export function undercutDetails(state: UndercutState, me: number): UndercutDetails {
  const picks = new Array<number>(BID_MAX).fill(0);
  let undercuts = 0;
  for (const { bids, winner, winningNumber } of state.history) {
    picks[bids[me] - 1]++;
    if (winner === me && winningNumber > Math.min(...bids)) undercuts++;
  }
  return { picks, undercuts };
}
