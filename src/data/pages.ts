import { GAMES_DATA } from "./games";

export const HOME_TITLE = "Versus - Gridlock and More!";

/** Every page besides the hub. The build writes a real HTML file for each. */
export const PAGES = [
  ...GAMES_DATA.map((g) => ({ path: g.route, title: `${g.title} - Versus`, description: g.blurb })),
  {
    path: "/stats",
    title: "Stats - Versus",
    description: "Your records against the CPUs and your friends.",
  },
];

export const titleFor = (path: string) => PAGES.find((p) => p.path === path)?.title ?? HOME_TITLE;
