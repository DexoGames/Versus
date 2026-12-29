import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../../components/Navbar/Navbar";
import { Scene } from "../../../components/Scene/Scene";
import { GAMES_DATA } from "../../../data/games";
import styles from "./Standoff.module.css";

/** The three games square up over one point in the middle of the screen. */
export function Standoff() {
  return (
    <>
      <Navbar />
      <main className={styles.main}>
        {GAMES_DATA.map((game) => (
          <Link
            key={game.id}
            to={game.route}
            className={styles[game.id]}
            style={{ "--game": game.accent, "--dark": `var(--dark-${game.id})` } as CSSProperties}
          >
            <span className={styles.scene}>
              <Scene game={game.id} onColour />
            </span>
            <div className={styles.text}>
              <h2>{game.title}</h2>
              <p className={styles.genre}>
                {game.genre} <span>{game.players}</span>
              </p>
              <p className={styles.blurb}>{game.blurb}</p>
            </div>
          </Link>
        ))}
        <span className={styles.vs} aria-hidden="true">vs</span>
      </main>
    </>
  );
}
