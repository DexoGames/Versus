export interface Player {
  id: string;
  username: string | null;
  picture: string | null;
  providers: string[];
  suggested: string;
}
export const configured: boolean;
export function onUser(fn: (user: Player | null) => void): () => void;
export function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T>;
export function mountAccount(
  el: HTMLElement,
  options?: { why?: string; extra?: (box: HTMLElement) => void },
): () => void;

/** Opens the account panel, which offers to sign in when signed out. */
export function openPanel(): void;

export interface Friend {
  id: string;
  username: string;
  picture: string | null;
}
export interface Invite {
  from: string;
  username: string;
  game: string;
  code: string;
}
export interface News {
  asking: number;
  invites: Invite[];
}
export function pictureOf(player: Friend): string;
export function myFriends(): Promise<Friend[]>;
export function onNews(app: string, fn: (news: News | null) => void): () => void;
export function mountFriends(
  el: HTMLElement,
  options: { app: string; view?: (friend: Friend, box: HTMLElement, close: () => void) => void },
): () => void;
