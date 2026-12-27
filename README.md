# Versus — vs.dexo.games

Three head-to-head games from the Gridlock+ collection (Unity/iOS), rebuilt
for the browser as a standalone sibling of [www.dexo.games](https://www.dexo.games).
Same stack, same design tokens, same square-cornered identity.

## Games

| Game | Players | Modes |
| --- | --- | --- |
| **Gridlock** | 2–4 | vs CPU · hotseat · online |
| **Spellout** | 2 | vs CPU · hotseat · online |
| **Undercut** | 3 | vs CPU · hotseat · online (commit-reveal bids) |

Every game is a pure, deterministic TypeScript engine (`src/games/*`) with the
React UI, CPU opponents and online sync all driving the same
`applyMove`/`getLegalMoves` functions.

- **Gridlock** — chain-drawing territory game. Enclosure scoring uses a grid
  flood-fill from the outside (simpler + exact vs the Unity polygon sampler);
  the CPU is alpha-beta over a shared mutable sim with apply/undo, depths
  4/6/10/14 by difficulty and root-move jitter that shrinks as difficulty
  rises. Players move twice per turn (once on the very first turn), exactly
  like the Unity build.
- **Spellout** — the Gridlock+ flavour of Ghost: dead letters lose instantly,
  completing an unextendable word *wins*. Dictionary is a sorted word array
  with binary-search prefix ranges (128k words); Extreme runs a memoized
  minimax over the prefix tree.
- **Undercut** — simultaneous secret bids, lowest wins unless undercut by
  exactly one higher (undercuts chain upward through runs — `1,2,3` → the 3
  wins). `resolveRound` is a faithful port of the Unity `CalculateWinner`.

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # engine unit tests (vitest)
npm run build    # tsc + vite build → dist/
```

## Online play

CPU and hotseat modes work fully offline. Online rooms run on Cloudflare: a
Worker (`server/`) with one Durable Object per room, which holds the room and a
WebSocket to each player. To play online while developing, run it alongside the
site:

```bash
npm run rooms    # local room server on :8787, no account needed
```

- The room code rides in the URL (`/gridlock?room=CODE`): it's the share link,
  and a refresh re-seats you. Codes are 3 characters (29,791 of them), and rooms
  are deleted after 24 hours.
- Each browser tab makes up its own secret, so two tabs are two players. Others
  only ever see a hash of it (`src/online/player.ts`).
- The connection mends itself and asks again for anything unanswered, and every
  request is safe to repeat, so a dropped connection or a reload at any point
  catches up by itself (`src/online/connection.ts`).
- The server checks who may do what (`server/rooms.ts`). Every peer re-validates
  incoming moves through its own engine, and Undercut bids use SHA-256
  commit-reveal so nobody can peek.
- Undercut needs `crypto.subtle`, which browsers only expose on https, so
  `index.html` redirects http visitors.
- On the free plan, going over a daily limit stops online play until midnight
  UTC. It never costs anything.

### Putting the room server online

```bash
npx wrangler login       # once; opens a browser
npm run rooms:deploy     # prints the server's address
```

The first time, put that address in `.env` as `VITE_ROOMS_URL`. It's public, so
`.env` is committed. Deploy the server before any site that needs its changes.
Only the sites in `ORIGINS` (`server/wrangler.jsonc`) may use it.

## Deploy

GitHub Pages via `.github/workflows/deploy.yml` (build + test + publish
`dist/`). `public/CNAME` pins `vs.dexo.games`; add a DNS CNAME record next to
the existing `www` one. The build injects a strict CSP (extended with the
room server) and copies `index.html` → `404.html` so deep links resolve.
