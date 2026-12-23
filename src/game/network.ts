import { DEFAULT_OPERATOR_ID, sanitizeOperatorId } from '../assets/visualRegistry';
import { BotDifficulty, GameModeId, HealthPreset, LobbyPlayer, OperatorId, TeamId } from '../types/game';
import {
  applyHostTeamSwitch,
  clampBotTeamAllocation,
  resolveJoiningPeerTeam,
} from './rules';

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
  operatorId?: OperatorId;
  firing: boolean;
  timestamp: number;
}

export interface LobbyConfigState {
  roomCode: string;
  mapId: string;
  modeId: GameModeId;
  botCount: number;
  friendlyBotCount: number;
  enemyBotCount: number;
  lockPartySameTeam: boolean;
  botDifficulty?: BotDifficulty;
  healthPreset?: HealthPreset;
  headshotsOnly?: boolean;
  customScoreLimit?: number | null;
  customTimeLimitMin?: number | null;
  matchStarted: boolean;
  players: LobbyPlayer[];
}

export type NetMessage =
  | { type: 'relay_ready'; peerId: string; role: 'host' | 'guest'; peers: number }
  | { type: 'peer_left'; peerId: string }
  | { type: 'host_left'; peerId: string }
  | { type: 'hello'; name: string; weaponId: string; operatorId?: OperatorId; _from?: string }
  | { type: 'lobby_sync'; state: LobbyConfigState; _from?: string }
  | { type: 'switch_team'; playerId: string; team: TeamId; _from?: string }
  | {
      type: 'start_match';
      mapId: string;
      modeId: GameModeId;
      botCount: number;
      friendlyBotCount?: number;
      enemyBotCount?: number;
      lockPartySameTeam?: boolean;
      botDifficulty?: BotDifficulty;
      healthPreset?: HealthPreset;
      headshotsOnly?: boolean;
      customScoreLimit?: number | null;
      customTimeLimitMin?: number | null;
      _from?: string;
    }
  | { type: 'player_state'; snapshot: RemotePlayerSnapshot; _from?: string }
  | {
      type: 'hit_event';
      targetId: string;
      attackerId: string;
      damage: number;
      headshot: boolean;
      weaponName: string;
      _from?: string;
    }
  | { type: 'ping'; sentAt: number }
  | { type: 'pong'; sentAt: number };

export interface NetworkCallbacks {
  onLobbySync?: (state: LobbyConfigState) => void;
  onStatusChange?: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onStartMatch?: (config: {
    mapId: string;
    modeId: GameModeId;
    botCount: number;
    friendlyBotCount?: number;
    enemyBotCount?: number;
    lockPartySameTeam?: boolean;
    botDifficulty?: BotDifficulty;
    healthPreset?: HealthPreset;
    headshotsOnly?: boolean;
    customScoreLimit?: number | null;
    customTimeLimitMin?: number | null;
  }) => void;
  onRemoteState?: (snapshot: RemotePlayerSnapshot) => void;
  onHitEvent?: (ev: {
    targetId: string;
    attackerId: string;
    damage: number;
    headshot: boolean;
    weaponName: string;
  }) => void;
  onPingUpdate?: (pingMs: number) => void;
}

const LIVE_RELAY_HOST = 'vanguard-zero-fps.kris24greer.workers.dev';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function buildRelayWsUrl(roomCode: string, role: 'host' | 'guest', peerId: string): string {
  if (typeof window !== 'undefined' && window.location.host.endsWith('.workers.dev')) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/room/${encodeURIComponent(roomCode)}?role=${role}&peerId=${encodeURIComponent(peerId)}`;
  }
  return `wss://${LIVE_RELAY_HOST}/ws/room/${encodeURIComponent(roomCode)}?role=${role}&peerId=${encodeURIComponent(peerId)}`;
}

/**
 * Live Party Multiplayer Network Manager backed by Cloudflare Workers Durable Object WebSockets.
 * Connects reliably across 5G, Wi-Fi, mobile NATs, DeX, and desktop firewalls with ~20ms relay latency.
 */
export class MultiplayerNetwork {
  private ws: WebSocket | null = null;
  private isHost = false;
  private roomCode = '';
  private localId = `op-${Math.random().toString(36).slice(2, 9)}`;
  private localName = 'OPERATOR';
  private localOperatorId: OperatorId = DEFAULT_OPERATOR_ID;
  private localWeaponId = 'ar_vx4';
  private callbacks: NetworkCallbacks = {};
  private lobbyState: LobbyConfigState | null = null;
  private pingTimer: number | null = null;
  private helloRetryTimer: number | null = null;
  private currentPing = 0;
  private hasReceivedLobbySync = false;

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
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private sendJson(msg: NetMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // Ignore transient send errors
      }
    }
  }

  public hostRoom(
    playerName: string,
    weaponId: string,
    initialMapId: string,
    initialModeId: GameModeId,
    initialFriendlyBots: number,
    initialEnemyBots: number,
    initialBotDifficulty: BotDifficulty = 'regular',
    initialHealthPreset: HealthPreset = 100,
    initialHeadshotsOnly = false,
    initialLockPartySameTeam = true,
    initialOperatorId: OperatorId = DEFAULT_OPERATOR_ID,
  ): string {
    this.disconnect();
    this.isHost = true;
    this.localName = playerName || 'OPERATOR';
    this.localWeaponId = weaponId;
    this.localOperatorId = sanitizeOperatorId(initialOperatorId);
    this.roomCode = generateRoomCode();
    this.localId = `host-${Math.random().toString(36).slice(2, 8)}`;

    const alloc = clampBotTeamAllocation(initialFriendlyBots, initialEnemyBots, 'enemy');

    this.lobbyState = {
      roomCode: this.roomCode,
      mapId: initialMapId,
      modeId: initialModeId,
      botCount: alloc.totalBots,
      friendlyBotCount: alloc.friendlyBots,
      enemyBotCount: alloc.enemyBots,
      lockPartySameTeam: initialLockPartySameTeam,
      botDifficulty: initialBotDifficulty,
      healthPreset: initialHealthPreset,
      headshotsOnly: initialHeadshotsOnly,
      matchStarted: false,
      players: [
        {
          id: this.localId,
          name: this.localName,
          team: 'alpha',
          isHost: true,
          isBot: false,
          ping: 0,
          ready: true,
          weaponId,
          operatorId: this.localOperatorId,
          kills: 0,
          deaths: 0,
          assists: 0,
          score: 0,
          alive: true,
        },
      ],
    };

    this.callbacks.onStatusChange?.('connecting', `Opening live party ${this.roomCode}...`);
    this.callbacks.onLobbySync?.({ ...this.lobbyState, players: [...this.lobbyState.players] });

    try {
      const ws = new WebSocket(buildRelayWsUrl(this.roomCode, 'host', this.localId));
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onStatusChange?.('connected', `Live Party ${this.roomCode} ready — share code or link!`);
        this.startPingLoop();
      };

      ws.onmessage = (ev) => {
        let msg: NetMessage;
        try {
          msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '') as NetMessage;
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'pong') {
          const rtt = Math.max(1, Math.round(performance.now() - msg.sentAt));
          this.currentPing = rtt;
          this.callbacks.onPingUpdate?.(rtt);
          return;
        }

        if (msg.type === 'hello' && this.lobbyState && msg._from) {
          const peerId = msg._from;
          const existing = this.lobbyState.players.find((p) => p.id === peerId);
          const lockedSameTeam = this.lobbyState.lockPartySameTeam !== false;
          if (!existing) {
            const team: TeamId = resolveJoiningPeerTeam(this.lobbyState.players, lockedSameTeam);
            this.lobbyState.players.push({
              id: peerId,
              name: (msg.name || 'FRIEND').slice(0, 16),
              team,
              isHost: false,
              isBot: false,
              ping: 22,
              ready: true,
              weaponId: msg.weaponId,
              operatorId: sanitizeOperatorId(msg.operatorId),
              kills: 0,
              deaths: 0,
              assists: 0,
              score: 0,
              alive: true,
            });
          } else {
            existing.name = (msg.name || existing.name).slice(0, 16);
            existing.weaponId = msg.weaponId;
            if (msg.operatorId) {
              existing.operatorId = sanitizeOperatorId(msg.operatorId);
            }
            if (lockedSameTeam) {
              const host = this.lobbyState.players.find((p) => p.isHost);
              if (host) existing.team = host.team;
            }
          }
          this.callbacks.onStatusChange?.(
            'connected',
            `Live Party ${this.roomCode} · ${this.lobbyState.players.length} players connected`,
          );
          this.broadcastLobbySync();
        } else if (msg.type === 'peer_left' && this.lobbyState) {
          this.lobbyState.players = this.lobbyState.players.filter((p) => p.id !== msg.peerId);
          this.callbacks.onStatusChange?.(
            'connected',
            `Live Party ${this.roomCode} · ${this.lobbyState.players.length} player${this.lobbyState.players.length === 1 ? '' : 's'}`,
          );
          this.broadcastLobbySync();
        } else if (msg.type === 'switch_team' && this.lobbyState) {
          // While Squad Lock is active, friends stay on Host's team together
          if (this.lobbyState.lockPartySameTeam !== false) return;
          const p = this.lobbyState.players.find((pl) => pl.id === msg.playerId);
          if (p) {
            p.team = msg.team;
            this.broadcastLobbySync();
          }
        } else if (msg.type === 'player_state') {
          if (msg.snapshot.id !== this.localId) {
            this.callbacks.onRemoteState?.(msg.snapshot);
          }
        } else if (msg.type === 'hit_event') {
          this.callbacks.onHitEvent?.(msg);
        }
      };

      ws.onerror = () => {
        this.callbacks.onStatusChange?.('error', 'Live relay error — check internet connection');
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.stopTimers();
        }
      };
    } catch {
      this.callbacks.onStatusChange?.('error', 'Unable to open live party WebSocket');
    }

    return this.roomCode;
  }

  public joinRoom(
    code: string,
    playerName: string,
    weaponId: string,
    operatorId: OperatorId = DEFAULT_OPERATOR_ID,
  ): void {
    this.disconnect();
    this.isHost = false;
    this.localName = playerName || 'FRIEND';
    this.localWeaponId = weaponId;
    this.localOperatorId = sanitizeOperatorId(operatorId);
    const cleanCode = code.trim().toUpperCase().replace(/^VZ-/, '').replace(/[^A-Z0-9_-]/g, '');
    this.roomCode = cleanCode;
    this.localId = `guest-${Math.random().toString(36).slice(2, 8)}`;
    this.hasReceivedLobbySync = false;

    this.callbacks.onStatusChange?.('connecting', `Joining live party ${cleanCode}...`);

    try {
      const ws = new WebSocket(buildRelayWsUrl(cleanCode, 'guest', this.localId));
      this.ws = ws;

      const sendHello = () => {
        this.sendJson({
          type: 'hello',
          name: this.localName,
          weaponId: this.localWeaponId,
          operatorId: this.localOperatorId,
        });
      };

      ws.onopen = () => {
        this.callbacks.onStatusChange?.('connecting', `Connected to room ${cleanCode} — syncing party...`);
        sendHello();
        this.startPingLoop();
        // Retry hello every 1.2s until host sends lobby_sync (handles race where guest arrives right as host opens)
        this.helloRetryTimer = window.setInterval(() => {
          if (this.hasReceivedLobbySync) {
            if (this.helloRetryTimer !== null) {
              window.clearInterval(this.helloRetryTimer);
              this.helloRetryTimer = null;
            }
            return;
          }
          sendHello();
        }, 1200);
      };

      ws.onmessage = (ev) => {
        let msg: NetMessage;
        try {
          msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '') as NetMessage;
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'pong') {
          const rtt = Math.max(1, Math.round(performance.now() - msg.sentAt));
          this.currentPing = rtt;
          this.callbacks.onPingUpdate?.(rtt);
        } else if (msg.type === 'lobby_sync') {
          this.hasReceivedLobbySync = true;
          this.lobbyState = msg.state;
          this.callbacks.onStatusChange?.(
            'connected',
            `In Party ${cleanCode} · ${msg.state.players.length} players`,
          );
          this.callbacks.onLobbySync?.(msg.state);
        } else if (msg.type === 'start_match') {
          this.callbacks.onStartMatch?.({
            mapId: msg.mapId,
            modeId: msg.modeId,
            botCount: msg.botCount,
            friendlyBotCount: msg.friendlyBotCount,
            enemyBotCount: msg.enemyBotCount,
            lockPartySameTeam: msg.lockPartySameTeam,
            botDifficulty: msg.botDifficulty,
            healthPreset: msg.healthPreset,
            headshotsOnly: msg.headshotsOnly,
            customScoreLimit: msg.customScoreLimit,
            customTimeLimitMin: msg.customTimeLimitMin,
          });
        } else if (msg.type === 'player_state') {
          if (msg.snapshot.id !== this.localId) {
            this.callbacks.onRemoteState?.(msg.snapshot);
          }
        } else if (msg.type === 'hit_event') {
          this.callbacks.onHitEvent?.(msg);
        } else if (msg.type === 'host_left') {
          this.callbacks.onStatusChange?.('error', 'Host closed the party room');
        }
      };

      ws.onerror = () => {
        this.callbacks.onStatusChange?.('error', `Could not reach room ${cleanCode}. Verify the code and try again.`);
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.stopTimers();
        }
      };
    } catch {
      this.callbacks.onStatusChange?.('error', 'WebSocket multiplayer failed in this browser.');
    }
  }

  private startPingLoop(): void {
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      this.sendJson({ type: 'ping', sentAt: performance.now() });
    }, 2500);
  }

  private stopTimers(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.helloRetryTimer !== null) {
      window.clearInterval(this.helloRetryTimer);
      this.helloRetryTimer = null;
    }
  }

  public updateHostLobbyConfig(
    patch: Partial<
      Pick<
        LobbyConfigState,
        | 'mapId'
        | 'modeId'
        | 'botCount'
        | 'friendlyBotCount'
        | 'enemyBotCount'
        | 'lockPartySameTeam'
        | 'botDifficulty'
        | 'healthPreset'
        | 'headshotsOnly'
        | 'customScoreLimit'
        | 'customTimeLimitMin'
      >
    >,
  ): void {
    if (!this.isHost || !this.lobbyState) return;
    Object.assign(this.lobbyState, patch);

    if (patch.friendlyBotCount !== undefined || patch.enemyBotCount !== undefined) {
      const priority = patch.friendlyBotCount !== undefined && patch.enemyBotCount === undefined ? 'friendly' : 'enemy';
      const alloc = clampBotTeamAllocation(
        this.lobbyState.friendlyBotCount,
        this.lobbyState.enemyBotCount,
        priority,
      );
      this.lobbyState.friendlyBotCount = alloc.friendlyBots;
      this.lobbyState.enemyBotCount = alloc.enemyBots;
      this.lobbyState.botCount = alloc.totalBots;
    }

    if (patch.lockPartySameTeam === true) {
      const host = this.lobbyState.players.find((p) => p.id === this.localId || p.isHost);
      const hostTeam: TeamId = host?.team ?? 'alpha';
      this.lobbyState.players = applyHostTeamSwitch(
        this.lobbyState.players,
        host?.id ?? this.localId,
        hostTeam,
        true,
      );
    }

    this.broadcastLobbySync();
  }

  public updateLocalOperator(operatorId: OperatorId, weaponId?: string): void {
    this.localOperatorId = sanitizeOperatorId(operatorId);
    if (weaponId) this.localWeaponId = weaponId;
    if (!this.isConnected()) return;
    if (this.isHost && this.lobbyState) {
      const me = this.lobbyState.players.find((p) => p.id === this.localId);
      if (me) {
        me.operatorId = this.localOperatorId;
        if (weaponId) me.weaponId = weaponId;
        this.broadcastLobbySync();
      }
    } else {
      this.sendJson({
        type: 'hello',
        name: this.localName,
        weaponId: this.localWeaponId,
        operatorId: this.localOperatorId,
      });
    }
  }

  public requestTeamSwitch(team: TeamId): void {
    if (this.isHost && this.lobbyState) {
      const lockedSameTeam = this.lobbyState.lockPartySameTeam !== false;
      this.lobbyState.players = applyHostTeamSwitch(
        this.lobbyState.players,
        this.localId,
        team,
        lockedSameTeam,
      );
      this.broadcastLobbySync();
    } else {
      if (this.lobbyState && this.lobbyState.lockPartySameTeam !== false) return;
      this.sendJson({ type: 'switch_team', playerId: this.localId, team });
    }
  }

  public triggerHostMatchStart(): void {
    if (!this.isHost || !this.lobbyState) return;
    this.lobbyState.matchStarted = true;
    const alloc = clampBotTeamAllocation(
      this.lobbyState.friendlyBotCount,
      this.lobbyState.enemyBotCount,
      'enemy',
    );
    const msg: NetMessage = {
      type: 'start_match',
      mapId: this.lobbyState.mapId,
      modeId: this.lobbyState.modeId,
      botCount: alloc.totalBots,
      friendlyBotCount: alloc.friendlyBots,
      enemyBotCount: alloc.enemyBots,
      lockPartySameTeam: this.lobbyState.lockPartySameTeam,
      botDifficulty: this.lobbyState.botDifficulty,
      healthPreset: this.lobbyState.healthPreset,
      headshotsOnly: this.lobbyState.headshotsOnly,
      customScoreLimit: this.lobbyState.customScoreLimit,
      customTimeLimitMin: this.lobbyState.customTimeLimitMin,
    };
    this.sendJson(msg);
    this.broadcastLobbySync();
  }

  public sendLocalState(snapshot: RemotePlayerSnapshot): void {
    this.sendJson({ type: 'player_state', snapshot });
  }

  public sendHitEvent(ev: {
    targetId: string;
    attackerId: string;
    damage: number;
    headshot: boolean;
    weaponName: string;
  }): void {
    this.sendJson({ type: 'hit_event', ...ev });
  }

  private broadcastLobbySync(): void {
    if (!this.lobbyState) return;
    const snapshot = { ...this.lobbyState, players: [...this.lobbyState.players] };
    this.callbacks.onLobbySync?.(snapshot);
    this.sendJson({ type: 'lobby_sync', state: snapshot });
  }

  public disconnect(): void {
    this.stopTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.lobbyState = null;
    this.isHost = false;
    this.roomCode = '';
    this.hasReceivedLobbySync = false;
  }
}

export const multiplayerNet = new MultiplayerNetwork();
