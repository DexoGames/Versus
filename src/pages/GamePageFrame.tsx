import type { ReactNode } from "react";
import type { GameInfo } from "../data/games";
import { Navbar } from "../components/Navbar/Navbar";
import { Scene } from "../components/Scene/Scene";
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

/** Shared chrome for the three game pages: a poster and the rules beside the lobby, or a slim bar over a match. */
export function GamePageFrame({ game, inMatch, onExitMatch, fit, children }: GamePageFrameProps) {
  if (inMatch) {
    return (
      <>
        <Navbar />
        <main className={cx(styles.match, fit && styles.fit)}>
          <div className={styles.inner}>
            <header className={styles.bar}>
              <h1>{game.title}</h1>
              <button type="button" onClick={onExitMatch}>
                <i className="fas fa-arrow-left"></i> Back to lobby
              </button>
            </header>
            {children}
          </div>
        </main>
      </>
    );
  }
  return (
    <>
      <Navbar />
      <main className={styles.lobby}>
        <header className={styles.poster}>
          <div className={styles.title}>
            <h1>{game.title}</h1>
            <p>
              {game.genre} <span>{game.players}</span>
            </p>
          </div>
          <div className={styles.scene}>
            <Scene game={game.id} onColour />
          </div>
        </header>
        <section className={styles.rules}>
          <h2>How to play</h2>
          <ol>
            {game.howToPlay.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </section>
        <div className={styles.setup}>{children}</div>
      </main>
    </>
  );
}
