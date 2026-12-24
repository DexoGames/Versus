import { useEffect, useRef, useState } from "react";
import { GAMES_DATA } from "../../data/games";
import { chooseUndercutBid } from "../../games/undercut/ai";
import { bidRange, createInitial, undercutEngine } from "../../games/undercut/engine";
import type { UndercutState } from "../../games/undercut/types";
import { difficultyInfo, type Difficulty, type Json, type SeatConfig } from "../../games/types";
import { useMatch } from "../../hooks/useMatch";
import { hashBid, randomSalt } from "../../online/roomTypes";
import { connectionStatus, useRoom, type RoomHandle } from "../../online/useRoom";
import { useRoomLink } from "../../online/useRoomLink";
import { GameOverCard } from "../../components/game/GameOverCard";
import { LobbyShell, type LobbyMode } from "../../components/game/LobbyShell";
import { MatchLayout } from "../../components/game/MatchLayout";
import { OptionRow } from "../../components/game/OptionRow";
import { GamePageFrame } from "../GamePageFrame";
import { UndercutBoard } from "./UndercutBoard";

const GAME = GAMES_DATA.find((g) => g.id === "undercut")!;
const ROUND_TARGET = 10;

interface MatchSetup {
  seats: SeatConfig[];
  matchTarget: number;
  online: boolean;
}

export function UndercutPage() {
  const room = useRoom();
  const roomParam = useRoomLink(room);

  const [mode, setMode] = useState<LobbyMode>(roomParam ? "online" : "cpu");
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [playerCount, setPlayerCount] = useState(2);
  const [matchTarget, setMatchTarget] = useState(3);
  const [cpuSeats, setCpuSeats] = useState(1);
  const [setup, setSetup] = useState<MatchSetup | null>(null);
  const [matchKey, setMatchKey] = useState(0);


  useEffect(() => {
    if (!room.room || room.room.status !== "active" || setup?.online) return;
    const doc = room.room;
    setSetup({
      seats: doc.seats.map((seat, i) => ({
        kind:
          i === room.mySeat
            ? "human"
            : seat.kind === "cpu"
              ? "cpu"
              : "remote",
        name: i === room.mySeat ? "You" : seat.name,
        difficulty: 2,
      })),
      matchTarget: (doc.config.matchTarget as number) ?? 3,
      online: true,
    });
    setMatchKey((k) => k + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.room?.status]);

  const exitMatch = () => {
    if (setup?.online) room.leave();
    setSetup(null);
  };

  const startLocal = () => {
    const seats: SeatConfig[] = [];
    if (mode === "cpu") {
      const info = difficultyInfo(difficulty);
      seats.push({ kind: "human", name: "You" });
      for (let i = 1; i < playerCount; i++) {
        seats.push({
          kind: "cpu",
          name: playerCount > 2 ? `${info.persona} ${i}` : info.persona,
          difficulty,
        });
      }
    } else {
      for (let i = 0; i < playerCount; i++) {
        seats.push({ kind: "human", name: `Player ${i + 1}` });
      }
    }
    setSetup({ seats, matchTarget, online: false });
    setMatchKey((k) => k + 1);
  };

  const settings = (
    <>
      <OptionRow
        label="Players"
        options={[
          { value: 2, label: "2" },
          { value: 3, label: "3" },
          { value: 4, label: "4" },
        ]}
        value={playerCount}
        onChange={setPlayerCount}
      />
      <OptionRow
        label="Match"
        options={[
          { value: 1, label: "First to 1" },
          { value: 3, label: "First to 3" },
          { value: 5, label: "First to 5" },
        ]}
        value={matchTarget}
        onChange={setMatchTarget}
      />
    </>
  );

  const onlineSettings = (
    <>
      {settings}
      <OptionRow
        label="CPU seats"
        options={Array.from({ length: playerCount }, (_, i) => ({
          value: i,
          label: i === 0 ? "None" : String(i),
        }))}
        value={Math.min(cpuSeats, playerCount - 1)}
        onChange={setCpuSeats}
      />
    </>
  );

  return (
    <GamePageFrame game={GAME} inMatch={Boolean(setup)} onExitMatch={exitMatch}>
      {!setup ? (
        <LobbyShell
          game={GAME}
          modes={["cpu", "hotseat", "online"]}
          mode={mode}
          onModeChange={setMode}
          difficulty={difficulty}
          onDifficultyChange={setDifficulty}
          settings={mode === "online" ? onlineSettings : settings}
          onStart={startLocal}
          room={room}
          pendingJoinCode={roomParam ?? undefined}
          onCreateRoom={async (name, forFriend) => {
            await room.createRoom(
              "undercut",
              { playerCount, matchTarget },
              playerCount,
              name,
              undercutEngine.serialize(
                createInitial({ playerCount, roundTarget: ROUND_TARGET, matchTarget }),
              ),
              forFriend ? 0 : Math.min(cpuSeats, playerCount - 1),
            );
          }}
          onJoinRoom={async (code, name) => {
            await room.joinRoom(code, name);
          }}
          onStartOnline={async () => {
            await room.startGame();
          }}
        />
      ) : setup.online ? (
        <UndercutOnlineMatch
          key={matchKey}
          setup={setup}
          room={room}
          onExit={() => {
            room.leave();
            setSetup(null);
          }}
        />
      ) : (
        <UndercutLocalMatch
          key={matchKey}
          setup={setup}
          hotseat={mode === "hotseat"}
          onRematch={() => setMatchKey((k) => k + 1)}
          onExit={() => setSetup(null)}
        />
      )}
    </GamePageFrame>
  );
}

/* ---------------- local (CPU / hotseat) ---------------- */

function UndercutLocalMatch({
  setup,
  hotseat,
  onRematch,
  onExit,
}: {
  setup: MatchSetup;
  hotseat: boolean;
  onRematch: () => void;
  onExit: () => void;
}) {
  const match = useMatch<UndercutState, number>({
    engine: undercutEngine,
    initialState: createInitial({
      playerCount: setup.seats.length,
      roundTarget: ROUND_TARGET,
      matchTarget: setup.matchTarget,
    }),
    seats: setup.seats,
    chooseCpuMove: (state, player, difficulty) =>
      chooseUndercutBid(state, player, difficulty),
    // Bids should land close together so the hand feels simultaneous.
    cpuDelay: () => 250 + Math.random() * 400,
  });

  const { state, winResult, currentPlayer, thinking } = match;
  const activeSeat = setup.seats[currentPlayer];

  // The board withholds this until the final hand's reveal + round banner have
  // played, so the game-over card never jumps the "round won" moment.
  const [matchOver, setMatchOver] = useState(false);

  // Hotseat privacy gate: each human confirms before their pad appears.
  const hand = state.history.length;
  const [gateOpened, setGateOpened] = useState<{ hand: number; player: number } | null>(null);
  const gateActive =
    hotseat &&
    !winResult.over &&
    activeSeat.kind === "human" &&
    (gateOpened?.hand !== hand || gateOpened.player !== currentPlayer);

  const humanTurn = !winResult.over && activeSeat.kind === "human" && !thinking;
  const padRange = humanTurn ? bidRange(state, currentPlayer) : null;

  return (
    <MatchLayout
      overlay={
        matchOver ? (
          <GameOverCard
            game="undercut"
            winners={winResult.winners}
            seats={setup.seats}
            detail={`First to ${setup.matchTarget} round win${setup.matchTarget > 1 ? "s" : ""}`}
            onRematch={onRematch}
            onBackToLobby={onExit}
          />
        ) : undefined
      }
    >
      <UndercutBoard
        state={state}
        seats={setup.seats}
        lockedSeats={state.pendingBids.map((b) => b !== null)}
        padRange={padRange}
        padAnchor={humanTurn ? state.lastBids[currentPlayer] : 0}
        onBid={(n) => {
          setGateOpened(null);
          match.submitMove(n);
        }}
        myBid={(() => {
          const seat = hotseat ? -1 : setup.seats.findIndex((s) => s.kind === "human");
          const bid = state.pendingBids[seat] ?? null;
          return bid === null ? null : { seat, bid };
        })()}
        gate={gateActive ? activeSeat.name : null}
        onGateOpen={() => setGateOpened({ hand, player: currentPlayer })}
        onMatchOver={() => setMatchOver(true)}
      />
    </MatchLayout>
  );
}

/* ---------------- online (commit-reveal) ---------------- */

type Secret = { bid: number; salt: string };

/**
 * Bid secrets live in sessionStorage (per tab, like the auth session) so a
 * reload between commit and reveal doesn't strand the hand for everyone.
 */
function secretStore(code: string | null) {
  const key = `versus-undercut-secrets:${code ?? "none"}`;
  const read = (): Record<string, Secret> => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? "{}");
    } catch {
      return {};
    }
  };
  return {
    get: (id: string): Secret | null => read()[id] ?? null,
    set: (id: string, secret: Secret) => {
      sessionStorage.setItem(key, JSON.stringify({ ...read(), [id]: secret }));
    },
  };
}

function UndercutOnlineMatch({
  setup,
  room,
  onExit,
}: {
  setup: MatchSetup;
  room: RoomHandle;
  onExit: () => void;
}) {
  const [state, setState] = useState<UndercutState>(() =>
    room.room?.state
      ? undercutEngine.deserialize(room.room.state as Json)
      : createInitial({
          playerCount: setup.seats.length,
          roundTarget: ROUND_TARGET,
          matchTarget: setup.matchTarget,
        }),
  );
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const store = useRef(secretStore(room.code)).current;
  const [, refresh] = useState(0);
  // Sends retry inside useRoom until they land, so once per session is enough.
  const sentKeys = useRef(new Set<string>());
  const verifying = useRef(-1);

  const doc = room.room;
  const { mySeat, isHost } = room;
  /** The hand being played here. The room may briefly be one ahead or behind. */
  const hand = state.history.length;
  const inStep = doc?.round === hand && !state.over;
  const mySecret = store.get(`${hand}:${mySeat}`);

  const once = (key: string, run: () => Promise<void>) => {
    if (sentKeys.current.has(key)) return;
    sentKeys.current.add(key);
    run().catch((e) => setVerifyError(e instanceof Error ? e.message : String(e)));
  };

  // The room has moved past our hand (its reveals and close often arrive as
  // one update, or we were asleep): take the settled state.
  useEffect(() => {
    if (!doc?.state || doc.round <= hand) return;
    setState(undercutEngine.deserialize(doc.state as Json));
  }, [doc, hand]);

  // Commit, then reveal once everyone has committed, for each seat this client
  // runs: its own, plus the CPU seats when hosting. Driven by what the room is
  // missing, so a reload at any point picks up where it left off.
  useEffect(() => {
    if (!doc || !inStep) return;
    const allCommitted = Object.keys(doc.commits).length >= doc.seatTarget;
    doc.seats.forEach((seat, i) => {
      const cpu = seat.kind === "cpu" && isHost;
      if (i !== mySeat && !cpu) return;
      const id = `${hand}:${i}`;
      let secret = store.get(id);
      if (!secret && cpu && !doc.commits[i]) {
        secret = { bid: chooseUndercutBid(state, i, 2), salt: randomSalt() };
        store.set(id, secret);
      }
      if (!secret) return;
      const { bid, salt } = secret;
      if (!doc.commits[i]) {
        once(`commit:${id}`, async () =>
          room.sendCommit(hand, i, await hashBid(bid, salt)),
        );
      } else if (allCommitted && !doc.reveals[i]) {
        once(`reveal:${id}`, () => room.sendReveal(hand, i, bid, salt));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, state, mySecret?.salt]);

  // Everyone revealed: verify commitments and apply the hand. Every client
  // works out the same result, so whoever gets there first closes the hand.
  useEffect(() => {
    if (!doc || !inStep || verifying.current === hand) return;
    if (Object.keys(doc.reveals).length < doc.seatTarget) return;
    verifying.current = hand;

    void (async () => {
      let next = state;
      try {
        for (let i = 0; i < doc.seatTarget; i++) {
          const { bid, salt } = doc.reveals[i];
          if ((await hashBid(bid, salt)) !== doc.commits[i]) {
            setVerifyError(`Number verification failed for ${doc.seats[i].name}`);
            return;
          }
          next = undercutEngine.applyMove(next, bid);
        }
      } catch {
        setVerifyError("A player revealed an illegal number");
        return;
      }
      setState((cur) => (cur.history.length === hand ? next : cur));
      void room.checkpointRound(undercutEngine.serialize(next), hand);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, state]);

  const winResult = undercutEngine.checkWinner(state);
  const lockedSeats = setup.seats.map(
    (_, i) => (i === mySeat && mySecret !== null) || (inStep && Boolean(doc?.commits[i])),
  );
  const canBid = !winResult.over && !lockedSeats[mySeat];

  const placeBid = (bid: number) => {
    if (!canBid) return;
    store.set(`${hand}:${mySeat}`, { bid, salt: randomSalt() });
    refresh((n) => n + 1); // the commit effect sends it
  };

  // Same as local: hold the game-over card until the board has settled.
  const [matchOver, setMatchOver] = useState(false);

  return (
    <MatchLayout
      status={verifyError ?? connectionStatus(room) ?? undefined}
      overlay={
        matchOver ? (
          <GameOverCard
            game="undercut"
            online={{ code: room.code, createdAt: doc?.createdAt }}
            winners={winResult.winners}
            seats={setup.seats}
            detail={`First to ${setup.matchTarget} round win${setup.matchTarget > 1 ? "s" : ""}`}
            onBackToLobby={onExit}
          />
        ) : undefined
      }
    >
      <UndercutBoard
        state={state}
        seats={setup.seats}
        lockedSeats={lockedSeats}
        padRange={canBid ? bidRange(state, mySeat) : null}
        padAnchor={canBid ? state.lastBids[mySeat] : 0}
        onBid={placeBid}
        myBid={mySecret && !winResult.over ? { seat: mySeat, bid: mySecret.bid } : null}
        gate={null}
        onGateOpen={() => {}}
        onMatchOver={() => setMatchOver(true)}
      />
    </MatchLayout>
  );
}
