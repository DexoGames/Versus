export interface Player {
  id: string;
  username: string | null;
  providers: string[];
}
export const configured: boolean;
export function onUser(fn: (user: Player | null) => void): () => void;
export function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T>;
export function mountAccount(
  el: HTMLElement,
  options?: { why?: string; extra?: (box: HTMLElement) => void; suggest?: () => string },
): () => void;
