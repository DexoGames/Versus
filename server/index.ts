import { DurableObject } from "cloudflare:workers";
import { ROOM_TTL_MS, type ClientMessage, type RoomDoc, type RoomRequest, type ServerMessage } from "../src/online/roomTypes";
import { change, leave, newRoom, Refusal } from "./rooms";

/**
 * The room server: one Durable Object per room code, holding the room and a
 * WebSocket to everyone in it. Sockets hibernate, so a room where nobody is
 * moving costs nothing.
 */

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  ORIGINS: string;
}

export default {
  async fetch(request, env) {
    const code = new URL(request.url).pathname.match(/^\/rooms\/([A-Z2-9]{3})$/)?.[1];
    if (!code) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const allowed = env.ORIGINS.split(" ");
    if (!allowed.includes("*") && !allowed.includes(request.headers.get("Origin") ?? "")) {
      return new Response("Not allowed from this site", { status: 403 });
    }
    return env.ROOMS.getByName(code).fetch(request);
  },
} satisfies ExportedHandler<Env>;

/** Far more than any game needs. */
const MAX_SOCKETS = 40;
const MAX_MESSAGE = 64 * 1024;

export class Room extends DurableObject<Env> {
  private room: RoomDoc | null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.room = ctx.storage.kv.get<RoomDoc>("room") ?? null;
    // Answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(): Promise<Response> {
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) {
      return new Response("Too many connections", { status: 503 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== "string" || data.length > MAX_MESSAGE) return ws.close(1009, "Too big");
    let message: ClientMessage;
    try {
      message = JSON.parse(data);
    } catch {
      return ws.close(1007, "Not JSON");
    }

    if (message.type === "hello") {
      // Nothing else is handled until we know who this is.
      const uid = await this.ctx.blockConcurrencyWhile(() => uidOf(String(message.token)));
      ws.serializeAttachment(uid);
      return send(ws, { type: "hello", uid, room: this.isSeated(uid) ? this.room : null });
    }

    const uid = ws.deserializeAttachment() as string | null;
    if (!uid) return ws.close(1008, "Say hello first");
    if (message.type === "leave") {
      if (!this.room) return;
      const next = leave(this.room, uid);
      if (!next) await this.close(ws);
      else if (next !== this.room) this.save(next, ws);
      return;
    }

    const { id, request } = message;
    try {
      const before = this.room;
      const next = await this.answer(uid, id, request);
      if (next !== before) this.save(next, ws);
      send(ws, { type: "reply", id, room: next, landed: next !== before || landed(next, request) });
    } catch (e) {
      if (!(e instanceof Refusal)) console.error(e);
      send(ws, {
        type: "refused",
        id,
        message: e instanceof Refusal ? e.message : "Something went wrong",
        taken: e instanceof Refusal && e.taken,
      });
    }
  }

  /** Abandoned rooms are deleted a day after they were made, freeing the code. */
  async alarm(): Promise<void> {
    await this.close();
  }

  private async answer(uid: string, id: string, request: RoomRequest): Promise<RoomDoc> {
    if (request.type !== "create") {
      if (!this.room) throw new Refusal("Room not found");
      return change(this.room, uid, request);
    }
    if (this.room) {
      // Already made if this is a retry after a lost reply.
      if (this.ctx.storage.kv.get("madeBy") === id) return this.room;
      throw new Refusal("That code is in use", true);
    }
    const room = newRoom(uid, request, Date.now());
    this.ctx.storage.kv.put("madeBy", id);
    await this.ctx.storage.setAlarm(room.createdAt + ROOM_TTL_MS);
    return room;
  }

  private isSeated(uid: string | null): boolean {
    return Boolean(this.room?.seats.some((s) => s.uid === uid));
  }

  /** Stores the room and shows it to everyone in it but `except`, who gets a reply. */
  private save(room: RoomDoc, except: WebSocket): void {
    this.room = room;
    this.ctx.storage.kv.put("room", room);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && this.isSeated(ws.deserializeAttachment())) send(ws, { type: "room", room });
    }
  }

  private async close(except?: WebSocket): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && this.isSeated(ws.deserializeAttachment())) send(ws, { type: "closed" });
    }
    this.room = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

/** Whether a request that changed nothing had already been carried out. */
function landed(room: RoomDoc, request: RoomRequest): boolean {
  return (
    request.type !== "move" ||
    (room.moveCount === request.moveCount &&
      room.lastMover === request.mover &&
      JSON.stringify(room.lastMove) === JSON.stringify(request.move))
  );
}

function send(ws: WebSocket, message: ServerMessage): void {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // Gone. It gets the room again when it reconnects.
  }
}

/** Everyone in a room sees each other's uid, so it can't be the token itself. */
async function uidOf(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}
