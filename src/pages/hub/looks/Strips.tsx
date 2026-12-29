import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../../components/Logo/Logo";
import { Navbar } from "../../../components/Navbar/Navbar";
import { Scene } from "../../../components/Scene/Scene";
import { GAMES_DATA } from "../../../data/games";
import styles from "./Strips.module.css";

/** A poster title, then a full-width strip for each game. */
export function Strips() {
  return (
    <>
      <Navbar />
      <main className={styles.main}>
        <h1 className={styles.poster}>
          <Logo />
        </h1>
        {GAMES_DATA.map((game) => (
          <Link key={game.id} to={game.route} className={styles.strip} style={{ "--game": game.accent } as CSSProperties}>
            <div className={styles.inner}>
              <h2>{game.title}</h2>
              <div className={styles.text}>
                <p className={styles.genre}>
                  {game.genre} <span>{game.players}</span>
                </p>
                <p className={styles.blurb}>{game.blurb}</p>
              </div>
              <span className={styles.scene}>
                <Scene game={game.id} onColour />
              </span>
            </div>
          </Link>
        ))}
      </main>
    </>
  );
}
