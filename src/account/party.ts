import type { NavigateFunction } from "react-router-dom";
import { getDisplayName, setDisplayName } from "../online/firebase";
import type { GameId } from "../online/roomTypes";
import type { Friend, Invite } from "./dexo-account.js";
import { loadAccount } from "./useAccount";

/**
 * Playing with friends. The friends panel and invite pop-ups sit outside the
 * game pages, so they meet the lobby here.
 */

/** Set by the lobby while its room is waiting for players. */
export const lobby: {
  leave: (() => void) | null;
  invite: { game: GameId; send: (friend: string) => void } | null;
} = { leave: null, invite: null };

let visit = 0;
/** Keys the pages, so going to a game from here always starts it afresh. */
export const currentVisit = () => visit;

function goTo(navigate: NavigateFunction, to: string, username?: string | null) {
  if (username && !getDisplayName()) setDisplayName(username);
  lobby.leave?.();
  visit++;
  navigate(to);
}

let invitee: { game: GameId; friend: string } | null = null;

/** Invites a friend to the room we're waiting in, or opens a new one for them. */
export function playWith(navigate: NavigateFunction, friend: Friend, game: GameId, username?: string | null) {
  if (lobby.invite?.game === game) return lobby.invite.send(friend.id);
  invitee = { game, friend: friend.id };
  goTo(navigate, `/${game}`, username);
}

/** The friend a new room was opened for, handed over once. */
export function takeInvitee(game: GameId): string | null {
  const friend = invitee?.game === game ? invitee.friend : null;
  invitee = null;
  return friend;
}

export async function dismiss(invite: Invite) {
  const { rpc } = await loadAccount();
  await rpc("clear_invites", { friend: invite.from });
}

export function accept(navigate: NavigateFunction, invite: Invite, username?: string | null) {
  void dismiss(invite).catch(() => {}); // it runs out by itself
  goTo(navigate, `/${invite.game}?room=${invite.code}`, username);
}
