import { randomSalt } from "./roomTypes";

const NAME_KEY = "versus-display-name";

export function getDisplayName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function setDisplayName(name: string): void {
  localStorage.setItem(NAME_KEY, name.slice(0, 20));
}

const TOKEN_KEY = "versus-player";

/**
 * The secret that proves a seat is ours; the room server knows us by its hash.
 * Kept per tab, so a reload keeps the seat while a second tab is a separate
 * player (handy for testing against yourself).
 */
export function playerToken(): string {
  let token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) {
    token = randomSalt();
    sessionStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}
