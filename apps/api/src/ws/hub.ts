import type { WebSocket } from "ws";

interface Client {
  userId: string;
  deviceId: string;
  socket: WebSocket;
}

/**
 * In-process realtime hub. Production may fan-out via Redis pub/sub.
 * Authenticated socket ≠ authorized for every event — handlers must re-check.
 */
class RealtimeHub {
  private clients = new Map<string, Client>();

  key(userId: string, deviceId: string) {
    return `${userId}:${deviceId}`;
  }

  add(client: Client) {
    this.clients.set(this.key(client.userId, client.deviceId), client);
  }

  remove(userId: string, deviceId: string) {
    this.clients.delete(this.key(userId, deviceId));
  }

  revokeDevice(userId: string, deviceId: string) {
    const client = this.clients.get(this.key(userId, deviceId));
    if (client) {
      client.socket.close(4001, "device_revoked");
      this.remove(userId, deviceId);
    }
  }

  publishToUserDevices(deviceId: string, event: unknown) {
    for (const client of this.clients.values()) {
      if (client.deviceId === deviceId && client.socket.readyState === 1) {
        client.socket.send(JSON.stringify(event));
      }
    }
  }

  publishToUser(userId: string, event: unknown) {
    for (const client of this.clients.values()) {
      if (client.userId === userId && client.socket.readyState === 1) {
        client.socket.send(JSON.stringify(event));
      }
    }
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
}

export const hub = new RealtimeHub();
