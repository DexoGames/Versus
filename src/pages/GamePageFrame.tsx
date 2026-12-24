import type { ReactNode } from "react";
import type { GameInfo } from "../data/games";
import { Navbar } from "../components/Navbar/Navbar";
import { Section } from "../components/Section/Section";
import { SectionHeader } from "../components/SectionHeader/SectionHeader";
import { cx } from "../lib/cx";
import styles from "./GamePageFrame.module.css";

interface GamePageFrameProps {
  game: GameInfo;
  inMatch: boolean;
  onExitMatch: () => void;
  /** Keep a match to exactly one screen. Pair with MatchLayout's `fit`. */
  fit?: boolean;
  children: ReactNode;
}

/** Shared chrome for the three game pages: navbar + accent header band. */
export function GamePageFrame({ game, inMatch, onExitMatch, fit, children }: GamePageFrameProps) {
  return (
    <>
      <Navbar />
      <main className={cx(styles.main, fit && inMatch && styles.fit)}>
        <Section tone="black" className={styles.section}>
          <p className={styles.subdomain}>{game.id}.dexo.games</p>
          <SectionHeader
            tone="black"
            icon={game.icon}
            label={game.title}
            description={`${game.genre} · ${game.players}`}
          />
          {inMatch && (
            <button type="button" className={styles.backLink} onClick={onExitMatch}>
              <i className="fas fa-arrow-left"></i> Back to lobby
            </button>
          )}
          {children}
        </Section>
      </main>
    </>
  );
}
