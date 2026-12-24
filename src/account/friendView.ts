import { GAMES_DATA } from "../data/games";
import type { GameId } from "../online/roomTypes";
import type { Friend } from "./dexo-account.js";
import styles from "./Record.module.css";
import { recordRows, type Record3 } from "./results";
import { loadAccount } from "./useAccount";

interface Against {
  record: Partial<Record<GameId, Record3>>;
  recent: { game: GameId; result: "win" | "loss" | "draw" | "other"; at: string }[];
}

const RESULTS = { win: "Won", loss: "Lost", draw: "Draw", other: "Both lost" };

function make(tag: string, className: string, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

const icon = (name: string) => make("i", `fas ${name}`);

/** A friend's page: invite them to a game, then how we've done against each other. */
export async function fillFriend(friend: Friend, box: HTMLElement, invite: (game: GameId) => void) {
  const games = make("div", styles.games);
  for (const game of GAMES_DATA) {
    const b = make("button", styles.game) as HTMLButtonElement;
    b.type = "button";
    b.style.setProperty("--game", game.accent);
    b.setAttribute("aria-label", `Invite to ${game.title}`);
    b.append(icon(game.icon), make("span", "", game.title));
    b.onclick = () => invite(game.id);
    games.append(b);
  }
  box.append(make("h3", styles.heading, "Invite to play"), games);

  const past = make("div", "");
  box.append(past);
  try {
    const { rpc } = await loadAccount();
    const { record, recent } = await rpc<Against>("versus_against", { friend: friend.id });
    if (!recent.length) return past.append(make("p", styles.none, "No online games together yet"));
    past.append(make("h3", styles.heading, "You against them"), ...recordRows(record));
    const list = make("ol", styles.history);
    for (const { game: id, result, at } of recent) {
      const game = GAMES_DATA.find((g) => g.id === id)!;
      const li = make("li", styles[result]);
      li.style.setProperty("--game", game.accent);
      const when = new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
      li.append(icon(game.icon), make("span", "", game.title), make("b", "", RESULTS[result]), make("time", "", when));
      list.append(li);
    }
    past.append(make("h3", styles.heading, "Recent games"), list);
  } catch {
    past.append(make("p", styles.none, "Couldn't load your games together"));
  }
}
