import type { Grade } from "../../games/gridlock/review";
import styles from "./GradeBadge.module.css";

/** Best to worst, the order they're listed in. */
export const GRADES: { grade: Grade; label: string; mark: string }[] = [
  { grade: "brilliant", label: "Brilliant", mark: "!!" },
  { grade: "great", label: "Great", mark: "!" },
  { grade: "best", label: "Best", mark: "★" },
  { grade: "good", label: "Good", mark: "✓" },
  { grade: "book", label: "Book", mark: "≡" },
  { grade: "inaccuracy", label: "Inaccuracy", mark: "?!" },
  { grade: "mistake", label: "Mistake", mark: "?" },
  { grade: "blunder", label: "Blunder", mark: "??" },
];

export const gradeInfo = (grade: Grade) => GRADES.find((g) => g.grade === grade)!;

export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span className={styles.badge} data-grade={grade} aria-hidden="true">
      {gradeInfo(grade).mark}
    </span>
  );
}
