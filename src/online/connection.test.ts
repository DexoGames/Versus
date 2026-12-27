import { connect, createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { createTestHarness } from "wrangler";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Refused, RoomConnection } from "./connection";
import type { RoomDoc, RoomRequest } from "./roomTypes";

/** The real connection against the real room server, over a network that can be broken. */

const rooms = createTestHarness({
  root: process.cwd(),
  workers: [{ configPath: "server/wrangler.jsonc", vars: { ORIGINS: "*" } }],
});

let network: "fine" | "down" | "silent" | "no replies" = "fine";
const sockets = new Set<Socket>();
const cut = () => sockets.forEach((s) => s.destroy());
let proxy: Server;
let address = "";
let direct: URL;

beforeAll(async () => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval }));
  ({ url: direct } = await rooms.listen());
  proxy = createServer((near) => {
    if (network === "down") return near.destroy();
    const far = connect(Number(direct.port), direct.hostname);
    for (const [from, to] of [[near, far], [far, near]]) {
      sockets.add(from);
      from.on("data", (d) => {
        if (network === "silent" || (network === "no replies" && from === far)) return;
        to.write(d);
      });
      from.on("error", () => {});
      from.on("close", () => {
        sockets.delete(from);
        to.destroy();
      });
    }
  });
  await new Promise<void>((ok) => proxy.listen(0, "127.0.0.1", ok));
  address = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
}, 60000);

const open: RoomConnection[] = [];
afterEach(() => {
  network = "fine";
  open.splice(0).forEach((c) => c.close());
});
afterAll(async () => {
  proxy.close();
  await rooms.close();
  vi.unstubAllGlobals();
});

function player(code: string, token: string) {
  const seen = { rooms: [] as RoomDoc[], closed: 0, offline: false };
  const conn = new RoomConnection(
    code,
    token,
    {
      onRoom: (r) => seen.rooms.push(r),
      onClosed: () => seen.closed++,
      onOffline: (o) => (seen.offline = o),
    },
    address,
  );
  open.push(conn);
  return { conn, seen, ask: (r: RoomRequest, patience = 10000) => conn.ask(r, patience) };
}

const me = { name: "Sam", account: false };
const create: RoomRequest = { type: "create", game: "gridlock", config: {}, seatTarget: 2, cpuSeats: 0, state: {}, me };
const join: RoomRequest = { type: "join", game: "gridlock", me };
const move = (n: number, mover: number): RoomRequest => ({
  type: "move", state: { at: n }, move: { x: n }, mover, moveCount: n,
});

async function game(code: string) {
  const host = player(code, `${code}-host`);
  await host.ask(create);
  const guest = player(code, `${code}-guest`);
  await guest.ask(join);
  await host.ask({ type: "start" });
  await vi.waitFor(() => expect(guest.seen.rooms.at(-1)?.status).toBe("active"));
  return { host, guest };
}

describe("rooms", () => {
  it("shows a move to the other player straight away", async () => {
    const { host, guest } = await game("AAA");
    const start = performance.now();
    await host.ask(move(1, 0));
    await vi.waitFor(() => expect(guest.seen.rooms.at(-1)?.moveCount).toBe(1), { interval: 2 });
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("won't make a room over somebody else's", async () => {
    await game("BBB");
    const e = await player("BBB", "third").ask(create).catch((e) => e);
    expect(e).toBeInstanceOf(Refused);
    expect(e.taken).toBe(true);
    await expect(player("CCC", "third").ask(join)).rejects.toThrow("Room not found");
  });

  it("closes for everyone when the host leaves, and frees the code", async () => {
    const host = player("DDD", "host");
    await host.ask(create);
    const guest = player("DDD", "guest");
    await guest.ask(join);
    host.conn.close(true);
    await vi.waitFor(() => expect(guest.seen.closed).toBe(1));
    const { room } = await player("DDD", "someone else").ask(create);
    expect(room.seats).toHaveLength(1);
  });

  it("never shows a player's token, or the room to outsiders", async () => {
    const { guest } = await game("EEE");
    expect(JSON.stringify(guest.seen.rooms)).not.toContain("EEE-host");
    const outsider = player("EEE", "outsider");
    await expect(outsider.ask(move(1, 0))).rejects.toThrow("not in this room");
    expect(outsider.seen.rooms).toEqual([]);
  });

  it("turns away other sites", async () => {
    await rooms.update((o) => ({
      ...o,
      workers: [{ configPath: "server/wrangler.jsonc", vars: { ORIGINS: "https://vs.dexo.games" } }],
    }));
    const from = async (Origin: string) =>
      (await rooms.fetch("/rooms/AAA", { headers: { Upgrade: "websocket", Origin } })).status;
    expect(await from("https://example.com")).toBe(403);
    expect(await from("https://vs.dexo.games")).toBe(101);
    await rooms.update((o) => ({ ...o, workers: [{ configPath: "server/wrangler.jsonc", vars: { ORIGINS: "*" } }] }));
    direct = (await rooms.listen()).url;
  }, 60000);
});

describe("a bad network", () => {
  it("makes a room once when the reply is lost", async () => {
    const host = player("FFF", "host");
    network = "no replies";
    const made = host.ask(create, 20000);
    await new Promise((ok) => setTimeout(ok, 300));
    network = "fine";
    cut();
    expect((await made).room.hostUid).toBe(host.conn.uid);
  }, 30000);

  it("delivers moves made while offline, in order", async () => {
    const { host, guest } = await game("GGG");
    network = "down";
    cut();
    const first = host.ask(move(1, 0), 20000);
    const second = host.ask(move(2, 0), 20000);
    await vi.waitFor(() => expect(host.seen.offline).toBe(true), { timeout: 5000 });
    network = "fine";
    expect((await first).landed && (await second).landed).toBe(true);
    await vi.waitFor(() => expect(guest.seen.rooms.at(-1)?.moveCount).toBe(2), { timeout: 8000 });
    expect(host.seen.offline).toBe(false);
  }, 30000);

  it("notices a connection that has silently died", async () => {
    const { host, guest } = await game("HHH");
    network = "silent";
    const sent = host.ask(move(1, 0), 25000);
    setTimeout(() => (network = "fine"), 1000);
    expect((await sent).landed).toBe(true);
    window.dispatchEvent(new Event("online")); // the guest's phone notices
    await vi.waitFor(() => expect(guest.seen.rooms.at(-1)?.moveCount).toBe(1), { timeout: 15000 });
  }, 40000);

  it("carries on after the room has been asleep", async () => {
    const { host, guest } = await game("JJJ");
    await rooms.getWorker().evictDurableObject("Room", { name: "JJJ", webSockets: "hibernate" });
    await guest.ask(move(1, 1));
    await vi.waitFor(() => expect(host.seen.rooms.at(-1)?.moveCount).toBe(1));
  });

  it("plays a whole game through constant drop-outs without losing or repeating a move", async () => {
    const { host, guest } = await game("KKK");
    const chaos = setInterval(() => {
      network = Math.random() < 0.3 ? "no replies" : "fine";
      cut();
    }, 120);
    try {
      for (let n = 1; n <= 60; n++) {
        const [mover, other] = n % 2 ? [host, guest] : [guest, host];
        const reply = await mover.ask(move(n, 1 - (n % 2)), 30000);
        expect(reply).toMatchObject({ landed: true, room: { moveCount: n, state: { at: n } } });
        await vi.waitFor(() => expect(other.seen.rooms.at(-1)?.moveCount).toBe(n), { timeout: 30000, interval: 5 });
      }
    } finally {
      clearInterval(chaos);
    }
  }, 120000);
});
