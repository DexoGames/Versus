import { GAMES_DATA, type GameInfo } from "./games";

export const SITE = "https://vs.dexo.games";
export const HOME_TITLE = "Versus - Play Gridlock and More with Friends";

/** What search engines and link previews say about each game. */
const SEARCH: Record<GameInfo["id"], { title: string; description: string }> = {
  gridlock: {
    title: "Gridlock - Online Strategy Game | Versus",
    description:
      "Draw your line around the grid and close loops to claim the most area. It's dots and boxes on steroids: play free against the computer or online with friends.",
  },
  spellout: {
    title: "Spellout - Online Word Game | Versus",
    description:
      "Take turns adding a letter to a shared word. Finish a word that can't be extended and you win. Play free against the computer or online with friends.",
  },
  undercut: {
    title: "Undercut - Online Mind Game | Versus",
    description:
      "Everyone secretly picks a number from 1 to 10. One above your opponent wins, but any higher and you've been undercut. Play free against the computer or online with friends.",
  },
};

/** Every page besides the hub. The build writes a real HTML file for each. */
export const PAGES = [
  ...GAMES_DATA.map((g) => ({ path: g.route, name: g.title, listed: true, ...SEARCH[g.id] })),
  {
    path: "/stats",
    name: "Stats",
    listed: false, // personal to each player, so not in the sitemap
    title: "Stats - Versus",
    description: "Your records against the CPUs and your friends.",
  },
];

export const titleFor = (path: string) => PAGES.find((p) => p.path === path)?.title ?? HOME_TITLE;
