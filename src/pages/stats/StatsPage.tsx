import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { AccountButton } from "../../account/AccountButton";
import type { Record3 } from "../../account/results";
import { Button } from "../../components/Button/Button";
import { Navbar } from "../../components/Navbar/Navbar";
import { Section } from "../../components/Section/Section";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { GAMES_DATA, type GameInfo } from "../../data/games";
import { openingName } from "../../games/gridlock/openings";
import { DIFFICULTIES, type DifficultyInfo } from "../../games/types";
import { cx } from "../../lib/cx";
import { OpeningSketch } from "./OpeningSketch";
import { dayKey, played, type Stats } from "./stats";
import styles from "./StatsPage.module.css";
import { useStats, type Rival } from "./useStats";

const vars = (v: Record<string, string>) => v as CSSProperties;
const recordText = (r: Record3) =>
  `${r.win} won, ${r.loss} lost` + (r.draw ? `, ${r.draw} drawn` : "");

export function StatsPage() {
  const { stats, rivals, guest, failed, retry } = useStats();
  return (
    <>
      <Navbar />
      <main className={styles.main}>
        <Section tone="black" className={styles.section}>
          <SectionHeader tone="black" icon="fa-chart-simple" label="Stats" />
          {guest && (
            <div className={styles.guest}>
              <span>Only saved on this device</span>
              <AccountButton className={styles.signIn} />
            </div>
          )}
          {failed ? (
            <div className={styles.failed} role="alert">
              <p>Couldn't load your stats</p>
              <Button variant="secondary" onClick={retry}>
                Try again
              </Button>
            </div>
          ) : stats ? (
            <>
              {stats.form.length > 0 && <Headline stats={stats} />}
              <Block title="Against the CPUs">
                <div className={styles.cpus}>
                  {DIFFICULTIES.map((cpu) => (
                    <CpuCard key={cpu.level} cpu={cpu} stats={stats} />
                  ))}
                </div>
              </Block>
              <div className={styles.games}>
                {GAMES_DATA.map((game) => (
                  <GameCard key={game.id} game={game} stats={stats} />
                ))}
              </div>
              <div className={styles.lower}>
                {rivals.length > 0 && (
                  <Block title="Against friends">
                    <ul className={styles.rivals}>
                      {rivals.map((r) => (
                        <RivalRow key={r.id} rival={r} />
                      ))}
                    </ul>
                  </Block>
                )}
                {stats.days.size > 0 && (
                  <Block title="Last 6 months">
                    <Calendar days={stats.days} />
                  </Block>
                )}
              </div>
            </>
          ) : (
            <p className={styles.loading}>Loading…</p>
          )}
        </Section>
      </main>
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>{title}</h3>
      {children}
    </section>
  );
}

function Headline({ stats }: { stats: Stats }) {
  const total = played(stats.total);
  return (
    <div className={styles.headline}>
      <Figure value={total} label="Played" />
      <Figure value={`${Math.round((stats.total.win / total) * 100)}%`} label="Won" />
      <Figure value={stats.streak} label="Win streak" hot={stats.streak >= 3} />
      <Figure value={stats.bestStreak} label="Best streak" />
      <div className={styles.figure}>
        <span className={styles.form}>
          {stats.form.map((r, i) => (
            <span key={i} className={styles[r]} title={{ win: "Won", loss: "Lost", draw: "Drew" }[r]}>
              {r[0].toUpperCase()}
            </span>
          ))}
        </span>
        <span className={styles.figureLabel}>Recent</span>
      </div>
    </div>
  );
}

function Figure({ value, label, hot }: { value: ReactNode; label: string; hot?: boolean }) {
  return (
    <div className={styles.figure}>
      <span className={styles.figureValue}>
        {value}
        {hot && <i className="fas fa-fire"></i>}
      </span>
      <span className={styles.figureLabel}>{label}</span>
    </div>
  );
}

/** One CPU's record in every game. A tile turns solid once it's been beaten there. */
function CpuCard({ cpu, stats }: { cpu: DifficultyInfo; stats: Stats }) {
  const record = stats.cpu[cpu.level];
  const swept = GAMES_DATA.every((g) => (record[g.id]?.win ?? 0) > 0);
  return (
    <div className={styles.cpu} style={vars({ "--tier": `var(--diff-${cpu.level})` })}>
      <div className={styles.cpuHead}>
        <span className={cx(styles.robot, swept && styles.beaten)}>
          <i className="fas fa-robot"></i>
        </span>
        <div>
          <h4>{cpu.persona}</h4>
          <span>{cpu.label}</span>
        </div>
      </div>
      {GAMES_DATA.map((game) => {
        const r = record[game.id];
        return (
          <Link
            key={game.id}
            to={game.route}
            state={{ difficulty: cpu.level }}
            className={styles.cpuGame}
            style={vars({ "--game": game.accent })}
            aria-label={`${game.title} against ${cpu.persona}: ${r ? recordText(r) : "not played"}. Play`}
            title={r && recordText(r)}
          >
            <span className={cx(styles.tile, Boolean(r?.win) && styles.beaten)}>
              <i className={`fas ${game.icon}`}></i>
            </span>
            <span className={styles.cpuTitle}>{game.title}</span>
            {r ? (
              <b>
                {r.win}-{r.loss}
              </b>
            ) : (
              <i className={cx("fas fa-play", styles.play)}></i>
            )}
          </Link>
        );
      })}
    </div>
  );
}

function GameCard({ game, stats }: { game: GameInfo; stats: Stats }) {
  const record = stats.games[game.id];
  return (
    <section className={styles.game} style={vars({ "--game": game.accent })}>
      <h3>
        <i className={`fas ${game.icon}`}></i> {game.title}
      </h3>
      {record ? (
        <>
          <div>
            <RecordBar record={record} />
            <p className={styles.count}>{recordText(record)}</p>
          </div>
          <Highlights game={game} stats={stats} />
        </>
      ) : (
        <Link to={game.route} className={styles.firstGame}>
          <i className="fas fa-play"></i> Play
        </Link>
      )}
    </section>
  );
}

function RecordBar({ record }: { record: Record3 }) {
  return (
    <div className={styles.bar} aria-hidden="true">
      {(["win", "draw", "loss"] as const).map(
        (part) =>
          record[part] > 0 && (
            <span key={part} className={styles[`${part}Part`]} style={{ flexGrow: record[part] }} />
          ),
      )}
    </div>
  );
}

function Highlights({ game, stats }: { game: GameInfo; stats: Stats }) {
  if (game.id === "gridlock") {
    return (
      <>
        {stats.biggestWin && (
          <Highlight label="Biggest win">
            <span className={styles.big}>
              {stats.biggestWin.mine} <small>to {stats.biggestWin.theirs}</small>
            </span>
          </Highlight>
        )}
        {stats.opening && (
          <Highlight label="Favourite opening">
            <span className={styles.opening}>
              <OpeningSketch opening={stats.opening} />
              {openingName(stats.opening)}
            </span>
          </Highlight>
        )}
      </>
    );
  }
  if (game.id === "spellout") {
    return (
      <>
        {stats.longestWord && (
          <Highlight label="Longest word finished">
            <span className={styles.word} role="img" aria-label={stats.longestWord}>
              {[...stats.longestWord].map((letter, i) => (
                <span key={i}>{letter}</span>
              ))}
            </span>
          </Highlight>
        )}
        {(stats.wordsFinished > 0 || stats.misspelt > 0) && (
          <div className={styles.pair}>
            <Highlight label="Words finished">
              <span className={styles.big}>{stats.wordsFinished}</span>
            </Highlight>
            <Highlight label="Misspelt">
              <span className={styles.big}>{stats.misspelt}</span>
            </Highlight>
          </div>
        )}
      </>
    );
  }
  if (!stats.picks) return null;
  const most = Math.max(...stats.picks, 1);
  return (
    <>
      <Highlight label="Numbers you pick">
        <span className={styles.picks}>
          {stats.picks.map((n, i) => (
            <span
              key={i}
              className={cx(n === most && styles.topPick)}
              role="img"
              aria-label={`${i + 1}: picked ${n} times`}
              title={`Picked ${n} time${n === 1 ? "" : "s"}`}
            >
              <span className={styles.pickBar} style={{ height: `${(n / most) * 100}%` }} />
              <span className={styles.pickNumber}>{i + 1}</span>
            </span>
          ))}
        </span>
      </Highlight>
      <Highlight label="Undercuts landed">
        <span className={styles.big}>{stats.undercuts}</span>
      </Highlight>
    </>
  );
}

function Highlight({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.highlight}>
      <span className={styles.highlightLabel}>{label}</span>
      {children}
    </div>
  );
}

/** My wins push from the left, theirs from the right. */
function RivalRow({ rival }: { rival: Rival }) {
  return (
    <li className={styles.rival} aria-label={`${rival.username}: ${recordText(rival)}`} title={recordText(rival)}>
      <img src={rival.src} alt="" />
      <span className={styles.rivalName}>{rival.username}</span>
      <b className={cx(rival.win > rival.loss && styles.ahead)}>{rival.win}</b>
      <span className={styles.tug}>
        <RecordBar record={rival} />
      </span>
      <b className={cx(rival.loss > rival.win && styles.ahead)}>{rival.loss}</b>
    </li>
  );
}

const WEEKS = 26;

/** A square a day, a column a week (Monday first), brighter for more games. */
function Calendar({ days }: { days: Map<string, number> }) {
  const today = new Date();
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => {
    const back = (WEEKS - 1) * 7 + ((today.getDay() + 6) % 7) - i;
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
  });
  const count = (d: Date) => days.get(dayKey(d)) ?? 0;
  const active = cells.filter(count).length;
  return (
    <div className={styles.calendar} role="img" aria-label={`Played on ${active} day${active === 1 ? "" : "s"}`}>
      {cells.map((d, i) => {
        const n = count(d);
        const date = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
        return (
          <span
            key={i}
            data-level={d > today ? "future" : n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4}
            title={`${date}: ${n} game${n === 1 ? "" : "s"}`}
          />
        );
      })}
    </div>
  );
}
