import { randomSalt, type ClientMessage, type RoomDoc, type RoomRequest, type ServerMessage } from "./roomTypes";

/** Where the room server lives. While developing, `npm run rooms` on this machine. */
const SERVER: string = import.meta.env.DEV
  ? `http://${globalThis.location?.hostname}:8787`
  : (import.meta.env.VITE_ROOMS_URL ?? "");

export const onlineConfigured = Boolean(SERVER);

/** The server said no, so trying again won't help. */
export class Refused extends Error {
  constructor(
    message: string,
    /** The room code belongs to another room. */
    readonly taken: boolean,
  ) {
    super(message);
  }
}

export interface Reply {
  room: RoomDoc;
  /** False if a move was beaten to it by another. */
  landed: boolean;
}

interface Listeners {
  onRoom: (room: RoomDoc) => void;
  /** The room is gone, or we are no longer in it. */
  onClosed: () => void;
  onOffline: (offline: boolean) => void;
}

interface Question {
  request: RoomRequest;
  resolve: (reply: Reply) => void;
  reject: (e: Error) => void;
}

/** Silence for this long after we've sent something means the connection is dead. */
const ANSWER_MS = 8000;
/** How often to check a quiet connection. The server answers without waking the room. */
const PING_MS = 20000;
const MAX_RETRY_MS = 5000;

/**
 * A connection to one room that mends itself. Questions wait until they are
 * answered, and are asked again, in order, after every reconnection.
 */
export class RoomConnection {
  uid: string | null = null;
  private ws: WebSocket | null = null;
  private questions = new Map<string, Question>();
  /** We've had a room before, so not getting one means it's gone. */
  private entered = false;
  private closed = false;
  private failures = 0;
  private overdue: number | undefined;
  private retry: number | undefined;
  private ping: number | undefined;

  constructor(
    readonly code: string,
    private readonly token: string,
    private readonly listeners: Listeners,
    private readonly server = SERVER,
  ) {
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("pageshow", this.wake);
    window.addEventListener("online", this.wake);
    this.open();
  }

  /** Resolves once the server has answered. Without `patience` (ms) it never gives up. */
  ask(request: RoomRequest, patience?: number): Promise<Reply> {
    if (this.closed) return Promise.reject(new Error("Not in a room"));
    return new Promise((resolve, reject) => {
      const id = randomSalt();
      this.questions.set(id, { request, resolve, reject });
      if (patience) {
        window.setTimeout(() => {
          if (this.questions.delete(id)) reject(new Error("Can't reach the server"));
        }, patience);
      }
      if (this.ws?.readyState === WebSocket.OPEN) this.send({ type: "ask", id, request });
    });
  }

  /** Stop following the room. `leaving`: tell the server too, if it can hear us. */
  close(leaving = false): void {
    if (this.closed) return;
    if (leaving && this.ws?.readyState === WebSocket.OPEN) this.send({ type: "leave" });
    this.closed = true;
    window.clearTimeout(this.retry);
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("pageshow", this.wake);
    window.removeEventListener("online", this.wake);
    this.hangUp();
    for (const { reject } of this.questions.values()) reject(new Error("Not in a room"));
    this.questions.clear();
  }

  private open(): void {
    window.clearTimeout(this.retry);
    const ws = new WebSocket(`${this.server.replace(/^http/, "ws")}/rooms/${this.code}`);
    this.ws = ws;
    this.expectAnswer();
    ws.onopen = () => {
      this.send({ type: "hello", token: this.token });
      for (const [id, { request }] of this.questions) this.send({ type: "ask", id, request });
      this.ping = window.setInterval(() => {
        if (!document.hidden) this.check();
      }, PING_MS);
    };
    ws.onmessage = ({ data }) => {
      window.clearTimeout(this.overdue);
      this.overdue = undefined;
      if (data !== "pong") this.receive(JSON.parse(data as string) as ServerMessage);
    };
    ws.onclose = () => this.lost();
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case "hello":
        this.uid = message.uid;
        this.failures = 0;
        this.listeners.onOffline(false);
        if (message.room) this.enter(message.room);
        else if (this.entered) this.listeners.onClosed();
        return;
      case "room":
        return this.enter(message.room);
      case "closed":
        return this.listeners.onClosed();
      case "reply":
      case "refused": {
        const question = this.questions.get(message.id);
        this.questions.delete(message.id);
        if (message.type === "refused") return question?.reject(new Refused(message.message, message.taken));
        this.entered = true;
        question?.resolve(message);
      }
    }
  }

  private enter(room: RoomDoc): void {
    this.entered = true;
    this.listeners.onRoom(room);
  }

  private send(message: ClientMessage): void {
    this.ws!.send(JSON.stringify(message));
    this.expectAnswer();
  }

  /** Unless something arrives soon, give up on this connection and start another. */
  private expectAnswer(): void {
    this.overdue ??= window.setTimeout(() => this.lost(), ANSWER_MS);
  }

  private check(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send("ping");
    this.expectAnswer();
  }

  /** Drop the socket without waiting for it to agree. */
  private hangUp(): void {
    window.clearInterval(this.ping);
    window.clearTimeout(this.overdue);
    this.overdue = undefined;
    if (!this.ws) return;
    this.ws.onopen = this.ws.onmessage = this.ws.onclose = null;
    this.ws.close();
    this.ws = null;
  }

  private lost(): void {
    this.hangUp();
    this.failures++;
    // The first retry is usually enough, so don't alarm anyone before it.
    if (this.failures > 1) this.listeners.onOffline(true);
    if (document.hidden && !this.questions.size) return; // resumes on wake
    const wait = Math.min(250 * 2 ** (this.failures - 1), MAX_RETRY_MS);
    this.retry = window.setTimeout(() => this.open(), wait * (0.75 + Math.random() / 2));
  }

  /** The tab woke up or the network came back: don't wait to find out. */
  private wake = (): void => {
    if (document.hidden) return;
    if (this.ws) this.check();
    else this.open();
  };
}
