import { useEffect, useState } from "react";
import type { Review } from "../../games/gridlock/review";
import type { ReviewMessage } from "../../games/gridlock/review.worker";
import type { GridlockState } from "../../games/gridlock/types";

/** Reviews a finished game in the background. */
export function useReview(final: GridlockState) {
  const [review, setReview] = useState<Review | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const worker = new Worker(new URL("../../games/gridlock/review.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<ReviewMessage>) => {
      if ("review" in data) setReview(data.review);
      else setProgress(data.progress);
    };
    worker.onerror = () => setFailed(true);
    worker.postMessage(final);
    return () => worker.terminate();
  }, [final]);

  return { review, progress, failed };
}
