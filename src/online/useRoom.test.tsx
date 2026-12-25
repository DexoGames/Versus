import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { useRoom, type RoomHandle } from "./useRoom";

const stored = vi.hoisted(() => ({ doc: {} as Record<string, unknown>, writes: 0 }));

// A stand-in for Firestore: one stored room, never the network.
vi.mock("./firebase", () => ({
  onlineConfigured: true,
  ensureAuth: async () => "me",
  getRest: async () => ({
    db: {},
    fs: {
      doc: () => null,
      runTransaction: (_db: unknown, run: (tx: object) => unknown) =>
        run({
          get: async () => ({ exists: () => true, data: () => stored.doc }),
          update: () => stored.writes++,
        }),
    },
  }),
}));
vi.mock("../account/useAccount", () => ({ whoAmI: async () => ({ name: "Me", account: false }) }));

function gridlockRoom(): RoomHandle {
  let handle!: RoomHandle;
  renderToString(
    createElement(() => {
      handle = useRoom("gridlock");
      return null;
    }),
  );
  return handle;
}

const waitingRoom = (extra: object) => ({
  status: "waiting",
  seats: [{ uid: "host", name: "Sam", kind: "human" }],
  seatUids: ["host"],
  seatTarget: 2,
  createdAt: Date.now(),
  commits: {},
  reveals: {},
  ...extra,
});

describe("joinRoom", () => {
  it("refuses another game's room without taking a seat", async () => {
    stored.writes = 0;
    stored.doc = waitingRoom({ game: "spellout" });
    await expect(gridlockRoom().joinRoom("abc")).rejects.toThrow("Room ABC is a Spellout game");
    stored.doc = waitingRoom({ game: "spellout", seatUids: ["host", "me"] });
    await expect(gridlockRoom().joinRoom("abc")).rejects.toThrow("Spellout");
    expect(stored.writes).toBe(0);
  });

  it("joins its own game's room, and one that doesn't name a game", async () => {
    stored.writes = 0;
    for (const extra of [{ game: "gridlock" }, {}]) {
      stored.doc = waitingRoom(extra);
      await gridlockRoom().joinRoom("abc");
    }
    expect(stored.writes).toBe(2);
  });
});
