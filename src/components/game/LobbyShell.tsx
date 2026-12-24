import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GameInfo } from "../../data/games";
import type { Difficulty } from "../../games/types";
import { InviteFriends } from "../../account/InviteFriends";
import { lobby, takeInvitee } from "../../account/party";
import { useAccount } from "../../account/useAccount";
import { getDisplayName, setDisplayName } from "../../online/firebase";
import type { RoomHandle } from "../../online/useRoom";
import { Button } from "../Button/Button";
import { DifficultyPicker } from "./DifficultyPicker";
import { cx } from "../../lib/cx";
import styles from "./LobbyShell.module.css";

export type LobbyMode = "cpu" | "hotseat" | "online";

const MODE_META: Record<
  LobbyMode,
  { label: string; icon: string; hint: string; color: string }
> = {
  cpu: { label: "vs CPU", icon: "fa-robot", hint: "Beat the machine", color: "var(--mode-cpu)" },
  hotseat: { label: "Local", icon: "fa-couch", hint: "One device", color: "var(--mode-hotseat)" },
  online: { label: "Online", icon: "fa-wifi", hint: "Room code", color: "var(--mode-online)" },
};

interface LobbyShellProps {
  game: GameInfo;
  modes: LobbyMode[];
  mode: LobbyMode;
  onModeChange: (m: LobbyMode) => void;
  difficulty: Difficulty;
  onDifficultyChange: (d: Difficulty) => void;
  /** Game-specific settings controls (size, score target…). */
  settings?: ReactNode;
  onStart: () => void;
  /** Online wiring; omit to hide the online tab's internals. */
  room: RoomHandle;
  /** `forFriend`: opened to invite someone, so leave their seat free. */
  onCreateRoom: (displayName: string, forFriend?: boolean) => Promise<void>;
  /** Pre-filled room code from a ?room= link. */
  pendingJoinCode?: string;
  onJoinRoom: (code: string, displayName: string) => Promise<void>;
  onStartOnline: () => Promise<void>;
}

export function LobbyShell({
  game,
  modes,
  mode,
  onModeChange,
  difficulty,
  onDifficultyChange,
  settings,
  onStart,
  room,
  onCreateRoom,
  pendingJoinCode,
  onJoinRoom,
  onStartOnline,
}: LobbyShellProps) {
  const [name, setName] = useState(getDisplayName());
  const [joinCode, setJoinCode] = useState(pendingJoinCode ?? "");

  const saveName = (value: string) => {
    setName(value);
    setDisplayName(value);
  };

  // Signed-in players start with their username, but can still play as anyone.
  const username = useAccount()?.username;
  useEffect(() => {
    if (username && !getDisplayName()) saveName(username);
  }, [username]);

  // Came here to play a friend: open a room and ask them in.
  const invitee = useRef<string | null>(null);
  useEffect(() => {
    const friend = takeInvitee(game.id);
    if (!friend || !room.configured) return;
    invitee.current = friend;
    onModeChange("online");
    onCreateRoom(name || "Guest", true).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const waiting = room.room?.status === "waiting";
  useEffect(() => {
    lobby.leave = waiting ? room.leave : null;
    return () => {
      lobby.leave = null;
      if (waiting) invitee.current = null; // only asked into the first room
    };
  }, [waiting, room.leave]);

  const shareUrl = room.code
    ? `${window.location.origin}${game.route}?room=${room.code}`
    : "";
  const [copied, setCopied] = useState(false);

  // Failures are already surfaced through room.error; swallow the rejection.
  const quietly = (p: Promise<void>) => void p.catch(() => {});

  return (
    <div className={styles.lobby}>
      <div className={styles.rules}>
        <h3 className={styles.rulesTitle}>How to play</h3>
        <ul className={styles.rulesList}>
          {game.howToPlay.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </div>

      <div className={styles.setup}>
        <div className={styles.modes}>
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              className={cx(styles.mode, mode === m && styles.modeSelected)}
              style={{ ["--mode-color" as string]: MODE_META[m].color }}
              onClick={() => onModeChange(m)}
            >
              <span className={styles.modeIcon}>
                <i className={`fas ${MODE_META[m].icon}`}></i>
              </span>
              <span className={styles.modeLabel}>{MODE_META[m].label}</span>
              <span className={styles.modeHint}>{MODE_META[m].hint}</span>
            </button>
          ))}
        </div>

        {mode === "cpu" && (
          <div className={styles.block}>
            <h4 className={styles.blockTitle}>Opponent</h4>
            <DifficultyPicker value={difficulty} onChange={onDifficultyChange} />
          </div>
        )}

        {mode !== "online" && settings && (
          <div className={styles.block}>
            <h4 className={styles.blockTitle}>Settings</h4>
            {settings}
          </div>
        )}

        {mode !== "online" && (
          <div className={styles.startRow}>
            <Button onClick={onStart}>
              <i className="fas fa-play"></i> Start game
            </Button>
          </div>
        )}

        {mode === "online" && !room.configured && (
          <div className={styles.block}>
            <p className={styles.offlineNote}>
              Online coming soon!
            </p>
          </div>
        )}

        {mode === "online" && room.configured && !room.room && (
          <div className={styles.block}>
            <h4 className={styles.blockTitle}>Display name</h4>
            <input
              className={styles.input}
              value={name}
              maxLength={20}
              placeholder="Guest"
              onChange={(e) => saveName(e.target.value)}
            />
            {settings && (
              <>
                <h4 className={styles.blockTitle}>Settings</h4>
                {settings}
              </>
            )}
            <div className={styles.onlineActions}>
              <Button onClick={() => quietly(onCreateRoom(name || "Guest"))} disabled={room.busy}>
                <i className="fas fa-plus"></i> Create room
              </Button>
              <div className={styles.joinRow}>
                <input
                  className={styles.input}
                  value={joinCode}
                  maxLength={6}
                  placeholder="CODE"
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                />
                <Button
                  variant="secondary"
                  disabled={room.busy || joinCode.trim().length < 4}
                  onClick={() => quietly(onJoinRoom(joinCode, name || "Guest"))}
                >
                  Join
                </Button>
              </div>
            </div>
            {room.error && <p className={styles.error}>{room.error}</p>}
          </div>
        )}

        {mode === "online" && room.room && (
          <div className={styles.block}>
            <h4 className={styles.blockTitle}>
              Room <span className={styles.code}>{room.code}</span>
            </h4>
            <p className={styles.share}>
              Share:{" "}
              <button
                type="button"
                className={styles.shareLink}
                onClick={() => {
                  void navigator.clipboard.writeText(shareUrl).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
                title="Copy link"
              >
                {shareUrl} <i className={`fas ${copied ? "fa-check" : "fa-copy"}`}></i>
              </button>
            </p>
            <ul className={styles.seatList}>
              {room.room.seats.map((seat, i) => (
                <li key={i} className={styles.seat}>
                  <span className={styles.seatNum}>P{i + 1}</span> {seat.name}
                  {seat.kind === "cpu" && <span className={styles.seatTag}>CPU</span>}
                  {seat.uid === room.myUid && <span className={styles.seatTag}>you</span>}
                </li>
              ))}
              {Array.from(
                { length: room.room.seatTarget - room.room.seats.length },
                (_, i) => (
                  <li key={`empty-${i}`} className={cx(styles.seat, styles.seatEmpty)}>
                    <span className={styles.seatNum}>
                      P{room.room!.seats.length + i + 1}
                    </span>{" "}
                    waiting…
                  </li>
                ),
              )}
            </ul>
            {room.code && waiting && room.room.seats.length < room.room.seatTarget && (
              <InviteFriends game={game.id} code={room.code} first={invitee.current} />
            )}
            {!room.isHost && (
              <p className={styles.waiting}>Waiting for the host to start…</p>
            )}
            <div className={styles.onlineActions}>
              {room.isHost && (
                <Button
                  disabled={room.room.seats.length < room.room.seatTarget || room.busy}
                  onClick={() => quietly(onStartOnline())}
                >
                  <i className="fas fa-play"></i> Start game
                </Button>
              )}
              <Button variant="secondary" onClick={room.leave}>
                <i className="fas fa-arrow-right-from-bracket"></i>{" "}
                {room.isHost ? "Close room" : "Leave room"}
              </Button>
            </div>
            {room.error && <p className={styles.error}>{room.error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
