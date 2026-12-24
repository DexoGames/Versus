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

CPU and hotseat modes work fully offline. Online rooms run on a free Firebase
project (Firestore + Anonymous Auth). Setup is scripted:

```bash
npx firebase-tools login             # once; opens a browser
node scripts/setup-online.mjs        # project, web app, DB, rules, auth, .env
```

The script is idempotent and writes `.env`, which is committed on purpose: a
Firebase web config is a set of public identifiers that ships in the site
bundle anyway, so the deploy build simply reads it (no repo secrets needed).
Access control lives in `firestore.rules`, and the project has no billing
account, so nobody can run up charges with the key. Re-deploy rules after
editing them with `npx firebase-tools deploy --only firestore`.

- Rooms live at `rooms/{CODE}` and the code rides in the URL
  (`/gridlock?room=CODE`): it's the share link, and a refresh re-seats you.
  Codes are 3 characters (29,791 of them) and can be reused after 24 hours.
- Sign-in is anonymous and per browser tab, so two tabs are two players.
- Reads use a realtime listener backed by a light poll; writes are REST
  transactions that retry until they land, so a dropped connection or a reload
  at any point catches up by itself (`src/online/useRoom.ts`).
- Undercut needs `crypto.subtle`, which browsers only expose on https, so
  `index.html` redirects http visitors.
- Every peer re-validates incoming moves through its own engine; Undercut bids
  use SHA-256 commit-reveal so nobody can peek pre-reveal.
- Rooms carry an `expireAt` (24 h) timestamp. Firestore TTL needs the paid
  Blaze plan, so on Spark rooms simply stay (a few KB each, well inside the
  free 1 GiB). On Blaze, add a `fieldOverrides` entry with `"ttl": true` for
  `rooms.expireAt` in `firestore.indexes.json` and deploy to auto-delete them.
- The Firebase SDK is dynamically imported, so offline visitors never
  download it.

## Deploy

GitHub Pages via `.github/workflows/deploy.yml` (build + test + publish
`dist/`). `public/CNAME` pins `vs.dexo.games`; add a DNS CNAME record next to
the existing `www` one. The build injects a strict CSP (extended with the
Firebase hosts) and copies `index.html` → `404.html` so deep links resolve.
