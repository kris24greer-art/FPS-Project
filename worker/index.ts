interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  ROOMS: DurableObjectNamespace;
}

interface PeerAttachment {
  peerId: string;
  role: 'host' | 'guest';
}

/**
 * Durable Object WebSocket Room Relay for Vanguard Zero live multiplayer.
 * Works reliably across 5G, Wi-Fi, mobile NATs, DeX, and desktop firewalls
 * with zero PeerJS/WebRTC NAT punch-through failures.
 */
export class RoomRelayDO {
  private ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
    const peerId = url.searchParams.get('peerId') || `peer-${crypto.randomUUID().slice(0, 8)}`;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ peerId, role } satisfies PeerAttachment);

    // Notify this socket immediately that the relay room is open
    server.send(JSON.stringify({ type: 'relay_ready', peerId, role, peers: this.ctx.getWebSockets().length }));

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    const sender = (ws.deserializeAttachment() as PeerAttachment | null) ?? { peerId: '', role: 'guest' };

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    // Fast server-side ping/pong for accurate latency readout
    if (parsed.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', sentAt: parsed.sentAt }));
      return;
    }

    // Stamp sender peerId so host & guests always know who sent each packet
    parsed._from = sender.peerId;
    const outbound = JSON.stringify(parsed);

    for (const sock of this.ctx.getWebSockets()) {
      if (sock === ws) continue;
      try {
        sock.send(outbound);
      } catch {
        // Ignore closed socket
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const sender = ws.deserializeAttachment() as PeerAttachment | null;
    if (!sender) return;
    const leaveMsg = JSON.stringify({
      type: sender.role === 'host' ? 'host_left' : 'peer_left',
      peerId: sender.peerId,
    });
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === ws) continue;
      try {
        sock.send(leaveMsg);
      } catch {
        // Ignore
      }
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/ws/room/')) {
      const code = url.pathname.slice('/ws/room/'.length).replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
      if (code.length < 3 || code.length > 16) {
        return new Response('Invalid room code', { status: 400 });
      }
      const id = env.ROOMS.idFromName(code);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};
