import { GAMES_DATA, type GameInfo } from "./games";

export const SITE = "https://vs.dexo.games";
export const HOME_TITLE = "Versus - Play Gridlock and More with Friends";

/** The hub's link preview, as in index.html. They are all drawn by Accounts/share/previews. */
const OG_IMAGE = "/og-image.jpg?v=2";
const OG_ALT = "The three games in Versus: Gridlock, Spellout and Undercut.";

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
  ...GAMES_DATA.map((g) => ({
    path: g.route,
    name: g.title,
    listed: true,
    image: `/og-${g.id}.jpg`,
    alt: `${g.title}: ${g.genre}`,
    ...SEARCH[g.id],
  })),
  // What the "Copy link" button in a lobby gives out. App.tsx sends people on to the game.
  ...GAMES_DATA.map((g) => ({
    path: `/join${g.route}`,
    name: g.title,
    listed: false,
    image: `/join-${g.id}.jpg`,
    alt: `Join my game: ${g.title}`,
    title: `Join my game of ${g.title}`,
    description: g.blurb,
  })),
  {
    path: "/stats",
    name: "Stats",
    listed: false, // personal to each player, so not in the sitemap
    image: OG_IMAGE,
    alt: OG_ALT,
    title: "Stats - Versus",
    description: "Your records against the CPUs and your friends.",
  },
];

export const titleFor = (path: string) => PAGES.find((p) => p.path === path)?.title ?? HOME_TITLE;
