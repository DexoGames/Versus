import type { ReactNode, MouseEvent } from "react";
import { cx } from "../../lib/cx";
import styles from "./Button.module.css";

interface ButtonProps {
  onClick?: (e: MouseEvent) => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  /** Extra class for context-specific sizing. */
  className?: string;
  children: ReactNode;
}

/** Button styled to match the portfolio's btn-primary/btn-secondary. */
export function Button({
  onClick,
  variant = "primary",
  disabled = false,
  className,
  children,
}: ButtonProps) {
  const cls = cx(styles.btn, styles[variant], disabled && styles.disabled, className);

  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
