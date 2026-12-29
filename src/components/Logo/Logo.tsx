import styles from "./Logo.module.css";

/** "Versus", its two halves squaring up in the first two players' colours. */
export function Logo() {
  return (
    <span className={styles.logo} role="img" aria-label="Versus">
      <span aria-hidden="true">Ver</span>
      <span aria-hidden="true">sus</span>
    </span>
  );
}
