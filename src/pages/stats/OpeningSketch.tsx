import type { ArchetypeKey } from "../../games/gridlock/openings";
import styles from "./StatsPage.module.css";

/** Each opening's line out of the home corner, in dots from bottom left. */
const LINES: Record<ArchetypeKey, string> = {
  slough: "0,0 5,0",
  wing: "0,0 2,0 2,3",
  staircase: "0,0 1,0 1,1 2,1 2,2 3,2 3,3",
  pincer: "0,0 1,0 1,4",
  cell: "0,0 1,0 1,1 0,1 0,0",
  bastion: "0,0 2,0 2,2 0,2 0,0",
  gallery: "0,0 3,0 3,1 0,1 0,0",
  ell: "0,0 3,0 3,1 1,1 1,3 0,3 0,0",
};
const DOTS = [0, 1, 2, 3, 4, 5];

export function OpeningSketch({ opening }: { opening: ArchetypeKey }) {
  const line = LINES[opening];
  const closed = line.endsWith(" 0,0");
  return (
    <svg className={styles.sketch} viewBox="-0.6 -0.6 6.2 6.2" aria-hidden="true">
      <g transform="matrix(1 0 0 -1 0 5)">
        {DOTS.flatMap((x) =>
          DOTS.map((y) => <rect key={`${x}${y}`} x={x - 0.09} y={y - 0.09} width={0.18} height={0.18} />),
        )}
        <polyline points={line} data-closed={closed || undefined} />
      </g>
    </svg>
  );
}
