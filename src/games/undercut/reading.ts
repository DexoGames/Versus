import { resolveRound } from "./engine";
import { choices, normalise, playHand, type Position, type Read } from "./theory";
import type { UndercutState } from "./types";

/**
 * Reading a player from the numbers they've already shown this match. Several
 * hunches about what drives them each make a prediction for every hand so far,
 * and the ones that keep being right get listened to. One of the hunches is
 * that they're simply playing well, so someone with no habits isn't misread.
 */

interface PastHand {
  position: Position;
  bids: number[];
}

/** The match so far, with where each hand was played from. */
function replay({ history, config }: UndercutState): PastHand[] {
  const fresh = (): Position => ({
    target: config.roundTarget,
    scores: new Array<number>(config.playerCount).fill(0),
    lastBids: new Array<number>(config.playerCount).fill(0),
  });
  let position = fresh();
  return history.map(({ bids, winner, winningNumber }) => {
    const hand = { position, bids };
    const scores = position.scores.map((s, i) => (i === winner ? s + winningNumber : s));
    position = scores.some((s) => s >= position.target) ? fresh() : { ...position, scores, lastBids: bids };
    return hand;
  });
}

/** What a player might be reacting to, as a label for each situation. */
type Hunch = (hands: PastHand[], now: Position, player: number) => string | number;

const step = (hand: PastHand | undefined, player: number) =>
  hand?.position.lastBids[player] ? hand.bids[player] - hand.position.lastBids[player] : 0;

const HUNCHES: Hunch[] = [
  // they lean one way, whatever happens
  () => "",
  // whether they just won, lost or tied
  (hands, _, player) => {
    const { winner } = resolveRound(hands[hands.length - 1].bids);
    return winner === player ? "won" : winner < 0 ? "tied" : "lost";
  },
  // which way they just moved
  (hands, _, player) => step(hands[hands.length - 1], player),
  // where they are next to the lowest of the others
  (_, { lastBids }, player) => {
    const gap = lastBids[player] - Math.min(...lastBids.filter((_, i) => i !== player));
    return Math.max(-2, Math.min(2, gap));
  },
  // the number they're on
  (_, { lastBids }, player) => lastBids[player],
];

/** Hands' worth of good play a hunch assumes before it has seen anything. */
const BENEFIT_OF_DOUBT = 2;
/** How much older hands fade with each new one, as people change their minds. */
const FADE = 0.97;
/** Hands remembered. Any older have faded to nothing. */
const MEMORY = 80;
/** How likely the "they play well" hunch is to start with. */
const RESPECT = 0.5;
/** Never rely on a read more than this, however good it looks. */
const MOST_TRUST = 0.9;

export function readPlayer(state: UndercutState, player: number): Read {
  const now: Position = {
    target: state.config.roundTarget,
    scores: state.scores,
    lastBids: state.lastBids,
  };
  const hands = replay(state).slice(-MEMORY);
  return now.lastBids[player] ? readStep(hands, now, player) : readOpening(hands, now, player);
}

function readStep(hands: PastHand[], now: Position, player: number): Read {
  const seen: Map<string | number, number[]>[] = HUNCHES.map(() => new Map());
  // How well each has predicted so far, as logs: the hunches, then playing well.
  const score = [...HUNCHES.map(() => Math.log((1 - RESPECT) / HUNCHES.length)), Math.log(RESPECT)];

  /** Each hunch's prediction, one chance per choice. */
  const predict = (before: PastHand[], position: Position) => {
    const last = position.lastBids[player];
    const good = expected(position, player);
    const guesses = HUNCHES.map((hunch, h) => {
      const counts = seen[h].get(hunch(before, position, player));
      return normalise(choices(last).map((n, k) => good[k] * BENEFIT_OF_DOUBT + (counts?.[n - last + 1] ?? 0)));
    });
    return [...guesses, good];
  };

  hands.forEach((hand, at) => {
    const last = hand.position.lastBids[player];
    if (!last) return;
    const before = hands.slice(0, at);
    const bid = hand.bids[player];
    const chosen = choices(last).indexOf(bid);
    predict(before, hand.position).forEach((guess, h) => (score[h] = score[h] * FADE + Math.log(guess[chosen])));
    HUNCHES.forEach((hunch, h) => {
      for (const counts of seen[h].values()) counts.forEach((c, k) => (counts[k] = c * FADE));
      const label = hunch(before, hand.position, player);
      const counts = seen[h].get(label) ?? [0, 0, 0];
      counts[bid - last + 1]++;
      seen[h].set(label, counts);
    });
  });

  const top = Math.max(...score);
  const belief = normalise(score.map((s) => Math.exp(s - top)));
  const guesses = predict(hands, now);
  const mix = guesses[0].map((_, k) => guesses.reduce((sum, guess, h) => sum + belief[h] * guess[k], 0));
  return { mix, trust: MOST_TRUST * (1 - belief[HUNCHES.length]) };
}

/** People tend to open rounds with the same few numbers. */
function readOpening(hands: PastHand[], now: Position, player: number): Read {
  const openings = hands.filter((h) => !h.position.lastBids[player]).map((h) => h.bids[player]);
  const good = expected(now, player);
  const mix = normalise(
    good.map((p, k) =>
      openings.reduce((sum, n) => sum + (n === k + 1 ? 1 : Math.abs(n - k - 1) === 1 ? 0.3 : 0), p * BENEFIT_OF_DOUBT),
    ),
  );
  return { mix, trust: MOST_TRUST * (openings.length / (openings.length + BENEFIT_OF_DOUBT)) };
}

const known = new Map<string, number[][]>();

/** What a good player would do, allowing for a few slips. */
function expected(position: Position, player: number): number[] {
  const key = `${position.target}|${position.scores}|${position.lastBids}`;
  let mixes = known.get(key);
  if (!mixes) {
    if (known.size > 500) known.clear();
    mixes = playHand(position);
    known.set(key, mixes);
  }
  const mix = mixes[player];
  return mix.map((p) => p * 0.8 + 0.2 / mix.length);
}
