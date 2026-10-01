import type { WebSocket } from "ws";
import { Redis } from "ioredis";
import { env } from "../config/env.js";

interface Client {
  userId: string;
  deviceId: string;
  socket: WebSocket;
  lastActivity: number;
}

const FANOUT_CHANNEL = "quepii:ws:fanout";

type FanoutMessage = {
  kind: "user" | "device" | "revoke";
  userId: string;
  deviceId?: string;
  event?: unknown;
  origin: number;
};

/**
 * Realtime hub with Redis pub/sub fan-out for multi-instance.
 * Authenticated socket ≠ authorized for every event — handlers must re-check.
 * Never put message plaintext in events.
 */
class RealtimeHub {
  private clients = new Map<string, Client>();
  private publisher: Redis | null = null;
  private subscriber: Redis | null = null;
  private started = false;

  key(userId: string, deviceId: string) {
    return `${userId}:${deviceId}`;
  }

  async start() {
    if (this.started) return;
    this.started = true;
    try {
      this.publisher = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3, lazyConnect: true });
      this.subscriber = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3, lazyConnect: true });
      await this.publisher.connect();
      await this.subscriber.connect();
      await this.subscriber.subscribe(FANOUT_CHANNEL);
      this.subscriber.on("message", (_ch, raw) => this.handleFanoutRaw(raw));
    } catch {
      this.publisher = null;
      this.subscriber = null;
    }
  }

  async stop() {
    for (const client of this.clients.values()) {
      try {
        client.socket.close(1001, "server_shutdown");
      } catch {
        /* ignore */
      }
    }
    this.clients.clear();
    await this.subscriber?.quit().catch(() => undefined);
    await this.publisher?.quit().catch(() => undefined);
    this.subscriber = null;
    this.publisher = null;
    this.started = false;
  }

  add(client: Omit<Client, "lastActivity">) {
    this.clients.set(this.key(client.userId, client.deviceId), {
      ...client,
      lastActivity: Date.now(),
    });
  }

  remove(userId: string, deviceId: string) {
    this.clients.delete(this.key(userId, deviceId));
  }

  touch(userId: string, deviceId: string) {
    const c = this.clients.get(this.key(userId, deviceId));
    if (c) c.lastActivity = Date.now();
  }

  private send(client: Client, event: unknown) {
    if (client.socket.readyState !== 1) return;
    try {
      client.socket.send(JSON.stringify(event));
    } catch {
      /* ignore */
    }
  }

  private deliverLocalUser(userId: string, event: unknown) {
    for (const client of this.clients.values()) {
      if (client.userId === userId) this.send(client, event);
    }
  }

  private deliverLocalDevice(userId: string, deviceId: string, event: unknown) {
    const client = this.clients.get(this.key(userId, deviceId));
    if (client) this.send(client, event);
  }

  private revokeDeviceLocal(userId: string, deviceId: string) {
    const client = this.clients.get(this.key(userId, deviceId));
    if (client) {
      try {
        client.socket.close(4001, "device_revoked");
      } catch {
        /* ignore */
      }
      this.remove(userId, deviceId);
    }
  }

  handleFanoutRaw(raw: string) {
    try {
      const msg = JSON.parse(raw) as FanoutMessage;
      if (msg.origin === process.pid) return;
      if (msg.kind === "revoke" && msg.deviceId) {
        this.revokeDeviceLocal(msg.userId, msg.deviceId);
        return;
      }
      if (msg.kind === "device" && msg.deviceId && msg.event !== undefined) {
        this.deliverLocalDevice(msg.userId, msg.deviceId, msg.event);
        return;
      }
      if (msg.kind === "user" && msg.event !== undefined) {
        this.deliverLocalUser(msg.userId, msg.event);
      }
    } catch {
      /* ignore */
    }
  }

  private publish(msg: Omit<FanoutMessage, "origin">) {
    if (!this.publisher) return;
    void this.publisher
      .publish(FANOUT_CHANNEL, JSON.stringify({ ...msg, origin: process.pid }))
      .catch(() => undefined);
  }

  revokeDevice(userId: string, deviceId: string) {
    this.revokeDeviceLocal(userId, deviceId);
    this.publish({ kind: "revoke", userId, deviceId });
  }

  /** Close all local sockets for a user (e.g. account suspend). */
  revokeUser(userId: string) {
    for (const client of [...this.clients.values()]) {
      if (client.userId === userId) {
        this.revokeDeviceLocal(userId, client.deviceId);
        this.publish({ kind: "revoke", userId, deviceId: client.deviceId });
      }
    }
  }

  publishToUserDevices(deviceId: string, event: unknown) {
    let userId: string | null = null;
    for (const client of this.clients.values()) {
      if (client.deviceId === deviceId) {
        userId = client.userId;
        this.send(client, event);
      }
    }
    if (userId) {
      this.publish({ kind: "device", userId, deviceId, event });
    }
  }

  /** Publish to a specific user device across instances (when userId known). */
  publishToDevice(userId: string, deviceId: string, event: unknown) {
    this.deliverLocalDevice(userId, deviceId, event);
    this.publish({ kind: "device", userId, deviceId, event });
  }

  publishToUser(userId: string, event: unknown) {
    this.deliverLocalUser(userId, event);
    this.publish({ kind: "user", userId, event });
  }

  isDeviceConnected(userId: string, deviceId: string): boolean {
    const client = this.clients.get(this.key(userId, deviceId));
    return Boolean(client && client.socket.readyState === 1);
  }

  connectedDeviceIds(userId: string): string[] {
    const out: string[] = [];
    for (const client of this.clients.values()) {
      if (client.userId === userId && client.socket.readyState === 1) {
        out.push(client.deviceId);
      }
    }
    return out;
  }

  /** Local process socket count (for ops metrics — not global cluster size). */
  connectedCount(): number {
    let n = 0;
    for (const client of this.clients.values()) {
      if (client.socket.readyState === 1) n += 1;
    }
    return n;
  }
}

export const hub = new RealtimeHub();
