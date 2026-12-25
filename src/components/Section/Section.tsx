import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Section.module.css";

interface SectionProps {
  /** Extra class for the inner container. */
  className?: string;
  children: ReactNode;
}

/** Full-bleed black band with a centred inner container. */
export function Section({ className, children }: SectionProps) {
  return (
    <section className={styles.section}>
      <div className={cx(styles.inner, className)}>
        {children}
      </div>
    </section>
  );
}
