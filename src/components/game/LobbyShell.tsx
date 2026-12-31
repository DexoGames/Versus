import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GameInfo } from "../../data/games";
import type { Difficulty } from "../../games/types";
import { AccountButton } from "../../account/AccountButton";
import { InviteFriends } from "../../account/InviteFriends";
import { lobby, takeInvitee } from "../../account/party";
import { identityOf, useAccount } from "../../account/useAccount";
import { getDisplayName, setDisplayName } from "../../online/player";
import { ROOM_CODE_LENGTH } from "../../online/roomTypes";
import type { RoomHandle } from "../../online/useRoom";
import { Button } from "../Button/Button";
import { DifficultyPicker } from "./DifficultyPicker";
import { CpuMark, PlayerMark } from "./PlayerMark";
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
  mode: LobbyMode;
  onModeChange: (m: LobbyMode) => void;
  difficulty: Difficulty;
  onDifficultyChange: (d: Difficulty) => void;
  /** Game-specific settings controls (size, score target…). */
  settings?: ReactNode;
  /** Any further settings that only online games have. */
  onlineSettings?: ReactNode;
  onStart: () => void;
  room: RoomHandle;
  /** `forFriend`: opened to invite someone, so leave their seat free. */
  onCreateRoom: (forFriend?: boolean) => Promise<void>;
  /** Pre-filled room code from a ?room= link. */
  pendingJoinCode?: string;
}

export function LobbyShell({
  game,
  mode,
  onModeChange,
  difficulty,
  onDifficultyChange,
  settings,
  onlineSettings,
  onStart,
  room,
  onCreateRoom,
  pendingJoinCode,
}: LobbyShellProps) {
  const [name, setName] = useState(getDisplayName());
  const [joinCode, setJoinCode] = useState(pendingJoinCode ?? "");

  const saveName = (value: string) => {
    setName(value);
    setDisplayName(value);
  };

  const account = useAccount();

  // Came here to play a friend: open a room and ask them in.
  const invitee = useRef<string | null>(null);
  useEffect(() => {
    const friend = takeInvitee(game.id);
    if (!friend || !room.configured) return;
    invitee.current = friend;
    onModeChange("online");
    onCreateRoom(true).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inRoom = mode === "online" && Boolean(room.room);
  const waiting = room.room?.status === "waiting";
  useEffect(() => {
    lobby.leave = waiting ? room.leave : null;
    return () => {
      lobby.leave = null;
      if (waiting) invitee.current = null; // only asked into the first room
    };
  }, [waiting, room.leave]);

  // Signed in or out, or changed username, since sitting down.
  const seat = room.room?.seats[room.mySeat];
  useEffect(() => {
    if (!waiting || !seat || account === undefined) return;
    const me = identityOf(account);
    if (me.account !== Boolean(seat.account) || (me.account && me.name !== seat.name)) {
      void room.setIdentity(me);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, account, seat?.name, seat?.account]);

  const shareUrl = room.code
    ? `${window.location.origin}/join${game.route}?room=${room.code}`
    : "";
  const [copied, setCopied] = useState(false);

  // Failures are already surfaced through room.error; swallow the rejection.
  const quietly = (p: Promise<void>) => void p.catch(() => {});

  return (
    <div className={styles.setup}>
      <div className={styles.modes}>
        {(Object.keys(MODE_META) as LobbyMode[]).map((m) => (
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

      {!inRoom && (
        <>
          {settings && (
            <div className={cx(styles.block, mode === "online" && !room.configured && styles.off)}>
              <h4 className={styles.blockTitle}>Settings</h4>
              {settings}
            </div>
          )}

          <div className={styles.slot}>
            <div className={cx(styles.block, mode !== "cpu" && styles.off)}>
              <h4 className={styles.blockTitle}>Opponent</h4>
              <DifficultyPicker value={difficulty} onChange={onDifficultyChange} />
            </div>
            {room.configured ? (
              <div className={cx(styles.block, mode !== "online" && styles.off)}>
                {onlineSettings && <div className={styles.moreSettings}>{onlineSettings}</div>}
                <h4 className={styles.blockTitle}>Playing as</h4>
                <div className={styles.playingAs}>
                  {account !== undefined && !account?.username && (
                    <input
                      className={cx(styles.input, styles.guestName)}
                      value={name}
                      maxLength={20}
                      placeholder="Guest"
                      aria-label="Guest name"
                      onChange={(e) => saveName(e.target.value)}
                    />
                  )}
                  <AccountButton className={cx(styles.account, account?.username && styles.signedIn)} />
                </div>
              </div>
            ) : (
              <p className={cx(styles.offlineNote, mode !== "online" && styles.off)}>
                Online coming soon!
              </p>
            )}
          </div>

          <div className={styles.slot}>
            <div className={cx(styles.startRow, mode === "online" && styles.off)}>
              <Button onClick={onStart} className={styles.start}>
                <i className="fas fa-play"></i> Start game
              </Button>
            </div>
            {room.configured && (
              <div className={cx(styles.onlineActions, mode !== "online" && styles.off)}>
                <Button onClick={() => quietly(onCreateRoom())} disabled={room.busy}>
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
                    disabled={room.busy || joinCode.trim().length < ROOM_CODE_LENGTH}
                    onClick={() => quietly(room.joinRoom(joinCode))}
                  >
                    Join
                  </Button>
                </div>
              </div>
            )}
          </div>
          {mode === "online" && room.error && <p className={styles.error}>{room.error}</p>}
        </>
      )}

      {inRoom && room.room && (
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
              {shareUrl.replace(/^https?:\/\//, "")} <i className={`fas ${copied ? "fa-check" : "fa-copy"}`}></i>
            </button>
          </p>
          <ul className={styles.seatList}>
            {room.room.seats.map((seat, i) => (
              <li key={i} className={styles.seat}>
                <span className={styles.seatNum}>P{i + 1}</span>
                <span
                  className={cx(
                    styles.seatName,
                    seat.kind === "human" && !seat.account && styles.seatGuest,
                  )}
                >
                  {seat.kind === "human" ? (
                    <PlayerMark name={seat.name} account={Boolean(seat.account)} />
                  ) : (
                    <CpuMark />
                  )}
                  {seat.name}
                </span>
                {seat.kind === "human" && !seat.account && seat.name !== "Guest" && (
                  <span className={styles.guestTag}>Guest</span>
                )}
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
          {!room.isHost && (
            <p className={styles.waiting}>Waiting for the host to start…</p>
          )}
          <div className={styles.onlineActions}>
            {room.isHost && (
              <Button
                disabled={room.room.seats.length < room.room.seatTarget || room.busy}
                onClick={() => quietly(room.startGame())}
              >
                <i className="fas fa-play"></i> Start game
              </Button>
            )}
            <Button variant="secondary" onClick={room.leave}>
              <i className="fas fa-arrow-right-from-bracket"></i>{" "}
              {room.isHost ? "Close room" : "Leave room"}
            </Button>
          </div>
          {/* below the buttons, as it goes once the room fills */}
          {room.code && waiting && room.room.seats.length < room.room.seatTarget && (
            <InviteFriends game={game.id} code={room.code} first={invitee.current} />
          )}
          {room.error && <p className={styles.error}>{room.error}</p>}
        </div>
      )}
    </div>
  );
}
