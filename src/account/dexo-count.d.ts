export function startCounting(site: string): void;
export function count(
  what: "start" | "continue" | "reach" | "finish" | "bet" | "raven" | "open" | "try",
  game: string,
  mode: string,
  result?: string | number,
): void;
export function dontCount(on: boolean): void;
