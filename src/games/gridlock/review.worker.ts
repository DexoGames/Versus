import { reviewGame, type Review } from "./review";
import type { GridlockState } from "./types";

/** Reviews one game off the main thread, reporting progress (0 to 1) as it goes. */
export type ReviewMessage = { progress: number } | { review: Review };

const send = (message: ReviewMessage) => postMessage(message);

onmessage = (e: MessageEvent<GridlockState>) => {
  send({ review: reviewGame(e.data, (progress) => send({ progress })) });
};
