import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../components/Navbar/Navbar";
import { Scene } from "../../components/Scene/Scene";
import { GAMES_DATA } from "../../data/games";
import styles from "./HubPage.module.css";

/** Three doors side by side; the one under the pointer opens wider, without moving what's on any of them. */
export function HubPage() {
  return (
    <>
      <Navbar />
      <main className={styles.main}>
        {GAMES_DATA.map((game) => (
          <Link
            key={game.id}
            to={game.route}
            className={styles.panel}
            style={{ "--game": game.accent, "--dark": `var(--dark-${game.id})` } as CSSProperties}
          >
            <span className={styles.scene}>
              <Scene game={game.id} />
            </span>
            <div className={styles.text}>
              <h2>{game.title}</h2>
              <p className={styles.genre}>
                {game.genre} <span>{game.players}</span>
              </p>
              <p className={styles.blurb}>{game.blurb}</p>
              <span className={styles.play}>
                Play <i className="fas fa-arrow-right"></i>
              </span>
            </div>
          </Link>
        ))}
      </main>
    </>
  );
}
