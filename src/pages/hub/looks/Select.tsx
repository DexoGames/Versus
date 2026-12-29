import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../../../components/Navbar/Navbar";
import { Scene } from "../../../components/Scene/Scene";
import { GAMES_DATA } from "../../../data/games";
import styles from "./Select.module.css";

/** Like picking a fighter: one game takes the stage, the line-up waits below. */
export function Select() {
  const [id, setId] = useState(GAMES_DATA[0].id);
  const game = GAMES_DATA.find((g) => g.id === id)!;
  return (
    <>
      <Navbar />
      <main className={styles.main} style={{ "--game": game.accent } as CSSProperties}>
        <section className={styles.stage} key={id}>
          <div className={styles.text}>
            <h2>{game.title}</h2>
            <p className={styles.genre}>
              {game.genre} <span>{game.players}</span>
            </p>
            <p className={styles.blurb}>{game.blurb}</p>
            <Link to={game.route} className={styles.play}>
              Play <i className="fas fa-arrow-right"></i>
            </Link>
          </div>
          <span className={styles.scene}>
            <Scene game={id} onColour />
          </span>
        </section>
        <div className={styles.lineup}>
          {GAMES_DATA.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={g.id === id}
              onClick={() => setId(g.id)}
              style={{ "--game": g.accent } as CSSProperties}
            >
              <span className={styles.thumb}>
                <Scene game={g.id} onColour={g.id === id} />
              </span>
              {g.title}
            </button>
          ))}
        </div>
      </main>
    </>
  );
}
