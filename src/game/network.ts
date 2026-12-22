import Peer, { DataConnection } from 'peerjs';
import { BotDifficulty, GameModeId, HealthPreset, LobbyPlayer, TeamId } from '../types/game';

export interface RemotePlayerSnapshot {
  id: string;
  name: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  alive: boolean;
  health: number;
  weaponId: string;
  firing: boolean;
  timestamp: number;
}

export interface LobbyConfigState {
  roomCode: string;
  mapId: string;
  modeId: GameModeId;
  botCount: number;
  botDifficulty?: BotDifficulty;
  healthPreset?: HealthPreset;
  headshotsOnly?: boolean;
  matchStarted: boolean;
  players: LobbyPlayer[];
}

export type NetMessage =
  | { type: 'hello'; name: string; weaponId: string }
  | { type: 'lobby_sync'; state: LobbyConfigState }
  | { type: 'switch_team'; playerId: string; team: TeamId }
  | {
      type: 'start_match';
      mapId: string;
      modeId: GameModeId;
      botCount: number;
      botDifficulty?: BotDifficulty;
      healthPreset?: HealthPreset;
      headshotsOnly?: boolean;
    }
  | { type: 'player_state'; snapshot: RemotePlayerSnapshot }
  | { type: 'hit_event'; targetId: string; attackerId: string; damage: number; headshot: boolean; weaponName: string }
  | { type: 'ping'; sentAt: number }
  | { type: 'pong'; sentAt: number };

export interface NetworkCallbacks {
  onLobbySync?: (state: LobbyConfigState) => void;
  onStatusChange?: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onStartMatch?: (config: {
    mapId: string;
    modeId: GameModeId;
    botCount: number;
    botDifficulty?: BotDifficulty;
    healthPreset?: HealthPreset;
    headshotsOnly?: boolean;
  }) => void;
  onRemoteState?: (snapshot: RemotePlayerSnapshot) => void;
  onHitEvent?: (ev: { targetId: string; attackerId: string; damage: number; headshot: boolean; weaponName: string }) => void;
  onPingUpdate?: (pingMs: number) => void;
}

const PEER_PREFIX = 'vanguard-zero-room-';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * WebRTC Peer-to-Peer Multiplayer Network Manager using PeerJS.
 * Host acts as authoritative lobby & state broadcaster; peers connect via short room codes.
 */
export class MultiplayerNetwork {
  private peer: Peer | null = null;
  private connections: Map<string, DataConnection> = new Map();
  private hostConn: DataConnection | null = null;
  private isHost = false;
  private roomCode = '';
  private localId = `local-${Math.random().toString(36).slice(2, 8)}`;
  private localName = 'OPERATOR';
  private callbacks: NetworkCallbacks = {};
  private lobbyState: LobbyConfigState | null = null;
  private pingTimer: number | null = null;
  private currentPing = 0;

  public setCallbacks(cb: NetworkCallbacks): void {
    this.callbacks = cb;
  }

  public getLocalId(): string {
    return this.localId;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getPing(): number {
    return this.currentPing;
  }

  public isConnected(): boolean {
    return this.peer !== null && !this.peer.destroyed;
  }

  public hostRoom(
    playerName: string,
    weaponId: string,
    initialMapId: string,
    initialModeId: GameModeId,
    initialBotCount: number,
    initialBotDifficulty: BotDifficulty = 'regular',
    initialHealthPreset: HealthPreset = 100,
    initialHeadshotsOnly = false,
  ): string {
    this.disconnect();
    this.isHost = true;
    this.localName = playerName;
    this.roomCode = generateRoomCode();
    const peerId = `${PEER_PREFIX}${this.roomCode}`;

    this.lobbyState = {
      roomCode: this.roomCode,
      mapId: initialMapId,
      modeId: initialModeId,
      botCount: initialBotCount,
      botDifficulty: initialBotDifficulty,
      healthPreset: initialHealthPreset,
      headshotsOnly: initialHeadshotsOnly,
      matchStarted: false,
      players: [
        {
          id: peerId,
          name: playerName,
          team: 'alpha',
          isHost: true,
          isBot: false,
          ping: 0,
          ready: true,
          weaponId,
          kills: 0,
          deaths: 0,
          assists: 0,
          score: 0,
          alive: true,
        },
      ],
    };
    this.localId = peerId;
    this.callbacks.onStatusChange?.('connecting', 'Initializing WebRTC room...');
    this.callbacks.onLobbySync?.({ ...this.lobbyState });

    try {
      const peer = new Peer(peerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', (id) => {
        this.localId = id;
        if (this.lobbyState) {
          this.lobbyState.players[0].id = id;
          this.callbacks.onLobbySync?.({ ...this.lobbyState });
        }
        this.callbacks.onStatusChange?.('connected', `Room ${this.roomCode} ready for peers`);
      });

      peer.on('connection', (conn) => {
        this.setupHostConnection(conn);
      });

      peer.on('error', (err) => {
        // Still allow hosting locally with bots even if PeerJS cloud broker is blocked offline
        this.callbacks.onStatusChange?.('connected', `Local lobby active (${err.type})`);
      });
    } catch {
      this.callbacks.onStatusChange?.('connected', 'Local host lobby ready (offline mode)');
    }

    return this.roomCode;
  }

  private setupHostConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
    });

    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'hello' && this.lobbyState) {
        const exists = this.lobbyState.players.some((p) => p.id === conn.peer);
        if (!exists) {
          const alphaCount = this.lobbyState.players.filter((p) => p.team === 'alpha').length;
          const bravoCount = this.lobbyState.players.filter((p) => p.team === 'bravo').length;
          const team: TeamId = alphaCount <= bravoCount ? 'alpha' : 'bravo';
          this.lobbyState.players.push({
            id: conn.peer,
            name: msg.name.slice(0, 16) || 'GUEST',
            team,
            isHost: false,
            isBot: false,
            ping: 24,
            ready: true,
            weaponId: msg.weaponId,
            kills: 0,
            deaths: 0,
            assists: 0,
            score: 0,
            alive: true,
          });
        }
        this.broadcastLobbySync();
      } else if (msg.type === 'switch_team' && this.lobbyState) {
        const p = this.lobbyState.players.find((pl) => pl.id === msg.playerId);
        if (p) {
          p.team = msg.team;
          this.broadcastLobbySync();
        }
      } else if (msg.type === 'player_state') {
        this.callbacks.onRemoteState?.(msg.snapshot);
        // Relay to all other peers
        this.broadcast(msg, conn.peer);
      } else if (msg.type === 'hit_event') {
        this.callbacks.onHitEvent?.(msg);
        this.broadcast(msg, conn.peer);
      } else if (msg.type === 'ping') {
        conn.send({ type: 'pong', sentAt: msg.sentAt } satisfies NetMessage);
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      if (this.lobbyState) {
        this.lobbyState.players = this.lobbyState.players.filter((p) => p.id !== conn.peer);
        this.broadcastLobbySync();
      }
    });
  }

  public joinRoom(code: string, playerName: string, weaponId: string): void {
    this.disconnect();
    this.isHost = false;
    this.localName = playerName;
    const cleanCode = code.trim().toUpperCase().replace(/^VZ-/, '');
    this.roomCode = cleanCode;
    const hostPeerId = `${PEER_PREFIX}${cleanCode}`;

    this.callbacks.onStatusChange?.('connecting', `Connecting to room ${cleanCode}...`);

    try {
      const peer = new Peer({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', (id) => {
        this.localId = id;
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          this.callbacks.onStatusChange?.('connected', `Connected to room ${cleanCode}`);
          conn.send({ type: 'hello', name: this.localName, weaponId } satisfies NetMessage);
          this.startPingLoop();
        });

        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'lobby_sync') {
            this.lobbyState = msg.state;
            this.callbacks.onLobbySync?.(msg.state);
          } else if (msg.type === 'start_match') {
            this.callbacks.onStartMatch?.({
              mapId: msg.mapId,
              modeId: msg.modeId,
              botCount: msg.botCount,
              botDifficulty: msg.botDifficulty,
              healthPreset: msg.healthPreset,
              headshotsOnly: msg.headshotsOnly,
            });
          } else if (msg.type === 'player_state') {
            if (msg.snapshot.id !== this.localId) {
              this.callbacks.onRemoteState?.(msg.snapshot);
            }
          } else if (msg.type === 'hit_event') {
            this.callbacks.onHitEvent?.(msg);
          } else if (msg.type === 'pong') {
            const rtt = Math.max(1, Math.round(performance.now() - msg.sentAt));
            this.currentPing = rtt;
            this.callbacks.onPingUpdate?.(rtt);
          }
        });

        conn.on('close', () => {
          this.callbacks.onStatusChange?.('error', 'Host closed the room');
        });
      });

      peer.on('error', () => {
        this.callbacks.onStatusChange?.('error', `Could not reach room ${cleanCode}. Verify code or host a room.`);
      });
    } catch {
      this.callbacks.onStatusChange?.('error', 'WebRTC initialization failed in this browser.');
    }
  }

  private startPingLoop(): void {
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      if (this.hostConn && this.hostConn.open) {
        this.hostConn.send({ type: 'ping', sentAt: performance.now() } satisfies NetMessage);
      }
    }, 2500);
  }

  public updateHostLobbyConfig(
    patch: Partial<Pick<LobbyConfigState, 'mapId' | 'modeId' | 'botCount' | 'botDifficulty' | 'healthPreset' | 'headshotsOnly'>>,
  ): void {
    if (!this.isHost || !this.lobbyState) return;
    Object.assign(this.lobbyState, patch);
    this.broadcastLobbySync();
  }

  public requestTeamSwitch(team: TeamId): void {
    if (this.isHost && this.lobbyState) {
      const me = this.lobbyState.players.find((p) => p.id === this.localId);
      if (me) {
        me.team = team;
        this.broadcastLobbySync();
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'switch_team', playerId: this.localId, team } satisfies NetMessage);
    }
  }

  public triggerHostMatchStart(): void {
    if (!this.isHost || !this.lobbyState) return;
    this.lobbyState.matchStarted = true;
    const msg: NetMessage = {
      type: 'start_match',
      mapId: this.lobbyState.mapId,
      modeId: this.lobbyState.modeId,
      botCount: this.lobbyState.botCount,
      botDifficulty: this.lobbyState.botDifficulty,
      healthPreset: this.lobbyState.healthPreset,
      headshotsOnly: this.lobbyState.headshotsOnly,
    };
    this.broadcast(msg);
    this.broadcastLobbySync();
  }

  public sendLocalState(snapshot: RemotePlayerSnapshot): void {
    const msg: NetMessage = { type: 'player_state', snapshot };
    if (this.isHost) {
      this.broadcast(msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  public sendHitEvent(ev: { targetId: string; attackerId: string; damage: number; headshot: boolean; weaponName: string }): void {
    const msg: NetMessage = { type: 'hit_event', ...ev };
    if (this.isHost) {
      this.broadcast(msg);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  private broadcastLobbySync(): void {
    if (!this.lobbyState) return;
    const snapshot = { ...this.lobbyState, players: [...this.lobbyState.players] };
    this.callbacks.onLobbySync?.(snapshot);
    this.broadcast({ type: 'lobby_sync', state: snapshot });
  }

  private broadcast(msg: NetMessage, excludePeerId?: string): void {
    this.connections.forEach((conn, peerId) => {
      if (peerId !== excludePeerId && conn.open) {
        conn.send(msg);
      }
    });
  }

  public disconnect(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.connections.forEach((c) => c.close());
    this.connections.clear();
    if (this.hostConn) {
      this.hostConn.close();
      this.hostConn = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.lobbyState = null;
    this.isHost = false;
    this.roomCode = '';
    this.currentPing = 0;
  }
}

export const multiplayerNet = new MultiplayerNetwork();
