import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Lock,
  Minus,
  Play,
  Plus,
  Radio,
  Shield,
  Unlock,
  Users,
} from 'lucide-react';
import { MAP_BY_ID, MAP_REGISTRY } from '../data/maps';
import { GAME_MODES } from '../data/weapons';
import { soundEngine } from '../game/audio';
import { MAX_FRIENDLY_BOTS, MAX_TOTAL_BOTS, MIN_ENEMY_BOTS } from '../game/rules';
import {
  BotDifficulty,
  CareerProfile,
  GameModeId,
  HealthPreset,
  LobbyPlayer,
  MapSize,
  TeamId,
} from '../types/game';
import { PrestigeBadge } from './PrestigeEmblem';
import { MapThumbnailSvg, VanguardEmblem } from './TitleEmblem';

const BOT_DIFFICULTY_OPTIONS: { id: BotDifficulty; label: string; desc: string }[] = [
  { id: 'recruit', label: 'Recruit', desc: 'Forgiving aim & slower reaction' },
  { id: 'regular', label: 'Regular', desc: 'Balanced classic tactical pace' },
  { id: 'hardened', label: 'Hardened', desc: 'Tighter bursts & sharper flanks' },
  { id: 'veteran', label: 'Veteran', desc: 'Lethal aim & aggressive pressure' },
];

interface LobbyViewProps {
  roomCode: string;
  isHost: boolean;
  netStatus: 'idle' | 'connecting' | 'connected' | 'error';
  netMessage: string;
  players: LobbyPlayer[];
  localId: string;
  localTeam: TeamId;
  lockPartySameTeam: boolean;
  selectedMapId: string;
  selectedModeId: GameModeId;
  customScoreLimit: number | null;
  customTimeLimitMin: number | null;
  healthPreset: HealthPreset;
  headshotsOnly: boolean;
  friendlyBotCount: number;
  enemyBotCount: number;
  botDifficulty: BotDifficulty;
  profile: CareerProfile;
  showPrestigeBadge: boolean;
  unlockAllPrivate: boolean;
  onToggleUnlockAllPrivate: (next: boolean) => void;
  onToggleLockPartySameTeam: (next: boolean) => void;
  onSelectMap: (mapId: string) => void;
  onSelectMode: (modeId: GameModeId) => void;
  onCustomScoreLimitChange: (limit: number | null) => void;
  onCustomTimeLimitMinChange: (minutes: number | null) => void;
  onHealthPresetChange: (preset: HealthPreset) => void;
  onHeadshotsOnlyChange: (next: boolean) => void;
  onFriendlyBotCountChange: (count: number) => void;
  onEnemyBotCountChange: (count: number) => void;
  onBotDifficultyChange: (difficulty: BotDifficulty) => void;
  onSwitchTeam: (team: TeamId) => void;
  onStartMatch: () => void;
  onOpenArmory: () => void;
  onLeaveLobby: () => void;
}

type MapFilterMode = 'ALL' | 'FEATURED' | MapSize;

export const LobbyView: React.FC<LobbyViewProps> = ({
  roomCode,
  isHost,
  netStatus,
  netMessage,
  players,
  localId,
  localTeam,
  lockPartySameTeam,
  selectedMapId,
  selectedModeId,
  customScoreLimit,
  customTimeLimitMin,
  healthPreset,
  headshotsOnly,
  friendlyBotCount,
  enemyBotCount,
  botDifficulty,
  profile,
  showPrestigeBadge,
  unlockAllPrivate,
  onToggleUnlockAllPrivate,
  onToggleLockPartySameTeam,
  onSelectMap,
  onSelectMode,
  onCustomScoreLimitChange,
  onCustomTimeLimitMinChange,
  onHealthPresetChange,
  onHeadshotsOnlyChange,
  onFriendlyBotCountChange,
  onEnemyBotCountChange,
  onBotDifficultyChange,
  onSwitchTeam,
  onStartMatch,
  onOpenArmory,
  onLeaveLobby,
}) => {
  const [mapFilter, setMapFilter] = useState<MapFilterMode>('ALL');
  const [copied, setCopied] = useState(false);

  const selectedMap = MAP_BY_ID[selectedMapId] ?? MAP_REGISTRY[0];
  const featuredCount = useMemo(() => MAP_REGISTRY.filter((m) => m.featured).length, []);
  const totalBots = friendlyBotCount + enemyBotCount;

  const filteredMaps = useMemo(() => {
    if (mapFilter === 'ALL') return MAP_REGISTRY;
    if (mapFilter === 'FEATURED') return MAP_REGISTRY.filter((m) => m.featured);
    return MAP_REGISTRY.filter((m) => m.size === mapFilter);
  }, [mapFilter]);

  const copyInviteLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const friendlySliderStyle = {
    '--attr-min': '0',
    '--attr-max': String(MAX_FRIENDLY_BOTS),
    '--control-value': String(friendlyBotCount),
  } as React.CSSProperties;

  const enemySliderStyle = {
    '--attr-min': String(MIN_ENEMY_BOTS),
    '--attr-max': String(MAX_TOTAL_BOTS),
    '--control-value': String(enemyBotCount),
  } as React.CSSProperties;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0b0d0e]/98 text-[#e8e4da] overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b border-[rgba(214,205,184,0.14)] bg-[#141716] shrink-0">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onLeaveLobby}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#e8e4da] bg-[#1a1e1b] hover:bg-[#232824] border border-[rgba(214,205,184,0.16)] rounded-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Leave Lobby
          </button>
          <VanguardEmblem compact />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] rounded-sm">
            <Radio className="w-3.5 h-3.5 text-[#c98a2c]" />
            <span className="text-[11px] text-[#8e948f] uppercase">Code</span>
            <span
              className="font-mono-num text-sm font-bold tracking-widest text-[#c98a2c]"
              data-testid="room-code"
            >
              {roomCode || 'LOCAL'}
            </span>
          </div>
          {roomCode && (
            <button
              type="button"
              onClick={copyInviteLink}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1a1e1b] hover:bg-[#242a25] border border-[rgba(214,205,184,0.16)] rounded-sm text-[#e8e4da] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#8ca478]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#c8b58a]" />
              )}
              {copied ? 'Link Copied' : 'Copy Friend Link'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenArmory}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#1a1e1b] hover:bg-[#242a25] border border-[#c98a2c]/50 rounded-sm text-[#c98a2c] transition-colors cursor-pointer whitespace-nowrap"
          >
            Edit Loadout
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: Roster, Rules, Bot Controls (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-0.5">
          {/* Squad Roster */}
          <div className="tac-panel-subtle rounded-sm p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold uppercase tracking-wider text-[#e8e4da] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#c98a2c]" />
                Squad Roster
              </h2>
              <span className="text-[11px] font-mono-num text-[#8e948f] truncate">
                {netStatus === 'error' ? 'Local Fallback' : netMessage || 'Ready'}
              </span>
            </div>

            {/* Party Same-Team Lock Banner & Host Toggle */}
            <div
              data-testid="squad-locked-badge"
              className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-sm border text-[11px] ${
                lockPartySameTeam
                  ? 'bg-[#5a6b4c]/20 border-[#8ca478]/55 text-[#e8e4da]'
                  : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.14)] text-[#8e948f]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {lockPartySameTeam ? (
                  <Lock className="w-3.5 h-3.5 text-[#8ca478] shrink-0" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-[#c8b58a] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-bold uppercase tracking-wider text-[10px] truncate">
                    {lockPartySameTeam
                      ? 'Squad Locked Together (Same Team)'
                      : 'Split Teams Enabled (1v1 / Custom)'}
                  </div>
                  <div className="text-[10px] text-[#8e948f] truncate">
                    {lockPartySameTeam
                      ? 'All friends join & switch with Host squad'
                      : 'Players can switch sides independently'}
                  </div>
                </div>
              </div>
              {isHost && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={lockPartySameTeam}
                  aria-label="Lock party on same team"
                  data-testid="lobby-lock-same-team"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onToggleLockPartySameTeam(!lockPartySameTeam);
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    lockPartySameTeam
                      ? 'bg-[#5a6b4c] border-[#8ca478]'
                      : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.2)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-[#e8e4da] shadow transition-transform ${
                      lockPartySameTeam ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={lockPartySameTeam && !isHost}
                title={lockPartySameTeam && !isHost ? 'Squad is locked to Host team' : undefined}
                onClick={() => onSwitchTeam('alpha')}
                className={`py-1.5 text-xs font-bold uppercase tracking-wider rounded-sm border transition-colors ${
                  lockPartySameTeam && !isHost ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  localTeam === 'alpha'
                    ? 'bg-[#5a6b4c]/30 border-[#8ca478] text-[#e8e4da]'
                    : 'bg-[#141716] border-[rgba(214,205,184,0.14)] text-[#8e948f] hover:text-[#e8e4da]'
                }`}
              >
                {lockPartySameTeam && isHost ? 'Squad → Alpha' : 'Join Alpha'}
              </button>
              <button
                type="button"
                disabled={lockPartySameTeam && !isHost}
                title={lockPartySameTeam && !isHost ? 'Squad is locked to Host team' : undefined}
                onClick={() => onSwitchTeam('bravo')}
                className={`py-1.5 text-xs font-bold uppercase tracking-wider rounded-sm border transition-colors ${
                  lockPartySameTeam && !isHost ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  localTeam === 'bravo'
                    ? 'bg-[#b83a2d]/25 border-[#b83a2d] text-[#e8e4da]'
                    : 'bg-[#141716] border-[rgba(214,205,184,0.14)] text-[#8e948f] hover:text-[#e8e4da]'
                }`}
              >
                {lockPartySameTeam && isHost ? 'Squad → Bravo' : 'Join Bravo'}
              </button>
            </div>

            <div className="space-y-1.5">
              {players.map((p) => {
                const isLocal = p.id === localId;
                const playerPrestige = p.prestige ?? (isLocal ? profile.prestige : 0);
                const playerLevel = p.level ?? (isLocal ? profile.level : 1);

                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-1.5 bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded-sm text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono-num font-bold uppercase shrink-0 ${
                          p.team === 'alpha' ? 'text-[#8ca478]' : 'text-[#d46255]'
                        }`}
                      >
                        {p.team === 'alpha' ? 'ALP' : 'BRV'}
                      </span>
                      {showPrestigeBadge && (
                        <PrestigeBadge
                          prestige={playerPrestige}
                          level={playerLevel}
                          size="xs"
                        />
                      )}
                      <span className="text-[#e8e4da] font-medium truncate">
                        {p.name} {isLocal ? '(You)' : ''}
                      </span>
                      {showPrestigeBadge && (
                        <span className="font-mono-num text-[10px] text-[#8e948f] shrink-0">
                          L{playerLevel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 text-[#8e948f] font-mono-num shrink-0">
                      <span className={p.isHost ? 'text-[#c98a2c] font-semibold' : ''}>
                        {p.isHost ? 'HOST' : 'PEER'}
                      </span>
                      <span>{p.ping}ms</span>
                    </div>
                  </div>
                );
              })}
              <div className="text-[11px] font-mono-num text-[#8e948f] pt-0.5">
                + {friendlyBotCount} Friendly · {enemyBotCount} Enemy AI Bots ({totalBots}/{MAX_TOTAL_BOTS} cap)
              </div>
            </div>
          </div>

          {/* Unlock All (Private Match) Toggle */}
          <div
            className={`rounded-sm p-3.5 border transition-colors shrink-0 ${
              unlockAllPrivate
                ? 'bg-[#5a6b4c]/20 border-[#5a6b4c]'
                : 'tac-panel-subtle'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="lobby-unlock-all"
                  className="text-xs font-bold uppercase tracking-wider text-[#e8e4da] flex items-center gap-1.5 cursor-pointer"
                >
                  {unlockAllPrivate ? (
                    <Unlock className="w-3.5 h-3.5 text-[#8ca478]" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#c8b58a]" />
                  )}
                  Unlock All (Private Match)
                </label>
                <p className="text-[11px] text-[#8e948f] mt-0.5 leading-snug">
                  Unlocks all 40 weapons &amp; attachments for private squad lobbies.
                </p>
              </div>
              <button
                id="lobby-unlock-all"
                type="button"
                role="switch"
                aria-checked={unlockAllPrivate}
                onClick={() => {
                  soundEngine.playUiClick();
                  onToggleUnlockAllPrivate(!unlockAllPrivate);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  unlockAllPrivate
                    ? 'bg-[#5a6b4c] border-[#8ca478]'
                    : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.2)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-[#e8e4da] shadow transition-transform ${
                    unlockAllPrivate ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Game Mode & Edit Rules */}
          <div className="tac-panel-subtle rounded-sm p-3.5 flex flex-col gap-2 shrink-0">
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-[#e8e4da]">
              Game Mode
            </h3>
            <div className="space-y-1.5">
              {GAME_MODES.map((m) => {
                const active = m.id === selectedModeId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onSelectMode(m.id)}
                    className={`w-full text-left px-3 py-2 rounded-sm border transition-colors ${
                      isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                    } ${
                      active
                        ? 'bg-[#1a1e1b] border-[#c98a2c] text-[#e8e4da]'
                        : 'bg-[#141716] border-[rgba(214,205,184,0.12)] text-[#c8b58a] hover:bg-[#1a1e1b]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{m.name}</span>
                      <span className="text-[11px] font-mono-num text-[#c98a2c] shrink-0">
                        {m.roundBased ? `First to ${m.roundsToWin}` : `Limit ${m.scoreLimit}`}
                      </span>
                    </div>
                    {active && <p className="text-[11px] text-[#8e948f] mt-1">{m.description}</p>}
                  </button>
                );
              })}
            </div>

            {/* Edit Mode Rules */}
            <div className="mt-2 pt-2.5 border-t border-[rgba(214,205,184,0.14)] space-y-2">
              <div className="flex items-center justify-between text-[11px] gap-2">
                <span className="font-semibold text-[#c8b58a] uppercase tracking-wider">Edit Mode Rules</span>
                <span className="text-[#c98a2c] font-mono-num truncate">
                  {customScoreLimit ? (customScoreLimit >= 9999 ? '∞' : `${customScoreLimit} pts`) : 'Def'}
                  {' · '}
                  {customTimeLimitMin ? `${customTimeLimitMin}m` : 'Def'}
                  {' · '}
                  {healthPreset}HP
                  {headshotsOnly ? ' · HS' : ''}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#8e948f]">Score / Kill Limit</div>
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: 'Default', val: null },
                    { label: '15', val: 15 },
                    { label: '30', val: 30 },
                    { label: '50', val: 50 },
                    { label: '75', val: 75 },
                    { label: '100', val: 100 },
                    { label: '150', val: 150 },
                    { label: '250', val: 250 },
                    { label: '500', val: 500 },
                    { label: '∞', val: 9999 },
                  ].map((opt) => {
                    const active = customScoreLimit === opt.val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onCustomScoreLimitChange(opt.val);
                        }}
                        className={`py-1 px-1 rounded-sm border text-[10px] font-bold font-mono-num transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-[#c98a2c]/25 border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:text-[#e8e4da]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="text-[10px] uppercase tracking-wider text-[#8e948f] pt-1">Time Limit</div>
                <div className="grid grid-cols-6 gap-1">
                  {[
                    { label: 'Def', val: null },
                    { label: '5m', val: 5 },
                    { label: '10m', val: 10 },
                    { label: '15m', val: 15 },
                    { label: '20m', val: 20 },
                    { label: '30m', val: 30 },
                  ].map((opt) => {
                    const active = customTimeLimitMin === opt.val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onCustomTimeLimitMinChange(opt.val);
                        }}
                        className={`py-1 px-1 rounded-sm border text-[10px] font-bold font-mono-num transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-[#c98a2c]/25 border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:text-[#e8e4da]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="text-[10px] uppercase tracking-wider text-[#8e948f] pt-1.5">
                  Health Preset
                </div>
                <div className="grid grid-cols-3 gap-1.5" data-testid="lobby-health-presets">
                  {(
                    [
                      { val: 30 as HealthPreset, label: '30 Hardcore', sub: 'Lethal TTK' },
                      { val: 100 as HealthPreset, label: '100 Core', sub: 'Standard' },
                      { val: 150 as HealthPreset, label: '150 Tactical', sub: 'Armored' },
                    ]
                  ).map((opt) => {
                    const active = healthPreset === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        disabled={!isHost}
                        data-testid={`health-preset-${opt.val}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onHealthPresetChange(opt.val);
                        }}
                        className={`py-1.5 px-1.5 rounded-sm border text-center transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-[#c98a2c]/25 border-[#c98a2c] text-[#e8e4da]'
                            : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:text-[#e8e4da]'
                        }`}
                      >
                        <div className="text-[10px] font-bold font-mono-num leading-tight">{opt.label}</div>
                        <div className="text-[9px] text-[#8e948f] leading-tight mt-0.5">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2">
                  <div>
                    <label
                      htmlFor="lobby-headshots-only"
                      className="text-[11px] font-bold uppercase tracking-wider text-[#e8e4da] cursor-pointer"
                    >
                      Headshots Only
                    </label>
                    <p className="text-[10px] text-[#8e948f] leading-snug">
                      Only critical headshots deal weapon damage.
                    </p>
                  </div>
                  <button
                    id="lobby-headshots-only"
                    data-testid="lobby-headshots-only"
                    type="button"
                    role="switch"
                    aria-checked={headshotsOnly}
                    disabled={!isHost}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onHeadshotsOnlyChange(!headshotsOnly);
                    }}
                    className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors ${
                      isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                    } ${
                      headshotsOnly
                        ? 'bg-[#c98a2c] border-[#c8b58a]'
                        : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.2)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-[#e8e4da] shadow transition-transform ${
                        headshotsOnly ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bot Team Allocation (Min 1 Enemy, Max 11 Total) & Difficulty */}
          <div className="tac-panel-subtle rounded-sm p-3.5 flex flex-col gap-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#e8e4da] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#c98a2c]" />
                AI Bot Team Allocation
              </div>
              <span
                data-testid="lobby-total-bots"
                className={`font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-sm border ${
                  totalBots >= MAX_TOTAL_BOTS
                    ? 'bg-[#c98a2c]/20 border-[#c98a2c] text-[#c98a2c]'
                    : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.16)] text-[#c8b58a]'
                }`}
              >
                Total Bots: {totalBots} / {MAX_TOTAL_BOTS}
              </span>
            </div>

            {/* Friendly Bots (Your Team): 0 to 10 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="lobby-friendly-bots"
                  className="text-xs font-semibold text-[#8ca478]"
                >
                  Friendly Bots (Your Team)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isHost || friendlyBotCount <= 0}
                    data-testid="friendly-bots-dec"
                    aria-label="Decrease Friendly Bots"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onFriendlyBotCountChange(friendlyBotCount - 1);
                    }}
                    className="w-6 h-6 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] flex items-center justify-center text-[#e8e4da] hover:border-[#8ca478] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span
                    data-testid="friendly-bots-value"
                    className="font-mono-num text-xs font-bold text-[#e8e4da] w-6 text-center"
                  >
                    {friendlyBotCount}
                  </span>
                  <button
                    type="button"
                    disabled={!isHost || friendlyBotCount >= MAX_FRIENDLY_BOTS}
                    data-testid="friendly-bots-inc"
                    aria-label="Increase Friendly Bots"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onFriendlyBotCountChange(friendlyBotCount + 1);
                    }}
                    className="w-6 h-6 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] flex items-center justify-center text-[#e8e4da] hover:border-[#8ca478] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <input
                id="lobby-friendly-bots"
                data-testid="lobby-friendly-bots"
                type="range"
                min={0}
                max={MAX_FRIENDLY_BOTS}
                step={1}
                disabled={!isHost}
                value={friendlyBotCount}
                aria-valuetext={`${friendlyBotCount} Friendly Bots`}
                style={friendlySliderStyle}
                onChange={(e) => onFriendlyBotCountChange(Number(e.target.value))}
                className="w-full"
              />
            </div>

            {/* Enemy Bots (Opposing Team): 1 to 11 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="lobby-enemy-bots"
                  className="text-xs font-semibold text-[#d46255]"
                >
                  Enemy Bots (Opposing Team)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isHost || enemyBotCount <= MIN_ENEMY_BOTS}
                    data-testid="enemy-bots-dec"
                    aria-label="Decrease Enemy Bots"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onEnemyBotCountChange(enemyBotCount - 1);
                    }}
                    className="w-6 h-6 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] flex items-center justify-center text-[#e8e4da] hover:border-[#b83a2d] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span
                    data-testid="enemy-bots-value"
                    className="font-mono-num text-xs font-bold text-[#e8e4da] w-6 text-center"
                  >
                    {enemyBotCount}
                  </span>
                  <button
                    type="button"
                    disabled={!isHost || enemyBotCount >= MAX_TOTAL_BOTS}
                    data-testid="enemy-bots-inc"
                    aria-label="Increase Enemy Bots"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onEnemyBotCountChange(enemyBotCount + 1);
                    }}
                    className="w-6 h-6 rounded-sm bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] flex items-center justify-center text-[#e8e4da] hover:border-[#b83a2d] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <input
                id="lobby-enemy-bots"
                data-testid="lobby-enemy-bots"
                type="range"
                min={MIN_ENEMY_BOTS}
                max={MAX_TOTAL_BOTS}
                step={1}
                disabled={!isHost}
                value={enemyBotCount}
                aria-valuetext={`${enemyBotCount} Enemy Bots`}
                style={enemySliderStyle}
                onChange={(e) => onEnemyBotCountChange(Number(e.target.value))}
                className="w-full"
              />
              <p className="text-[10px] text-[#8e948f]">
                Min {MIN_ENEMY_BOTS} enemy bot required · Hard cap of {MAX_TOTAL_BOTS} total bots across both teams.
              </p>
            </div>

            <div className="pt-2 border-t border-[rgba(214,205,184,0.14)] space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#c8b58a] uppercase tracking-wider">Bot Difficulty</span>
                <span className="text-[#c98a2c] font-mono-num uppercase">{botDifficulty}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {BOT_DIFFICULTY_OPTIONS.map((opt) => {
                  const active = botDifficulty === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost}
                      title={opt.desc}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onBotDifficultyChange(opt.id);
                      }}
                      className={`py-1.5 px-1 rounded-sm border text-[11px] font-bold uppercase tracking-wider transition-colors ${
                        isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                      } ${
                        active
                          ? 'bg-[#c98a2c]/25 border-[#c98a2c] text-[#e8e4da]'
                          : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:text-[#e8e4da]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!isHost}
            onClick={onStartMatch}
            className={`w-full py-3 px-6 rounded-sm font-display text-2xl font-bold uppercase tracking-wider flex items-center justify-center gap-2.5 transition-colors shrink-0 ${
              isHost
                ? 'bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] cursor-pointer'
                : 'bg-[#1a1e1b] text-[#8e948f] cursor-not-allowed'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            {isHost ? 'Deploy Match' : 'Waiting for Host...'}
          </button>
        </div>

        {/* Right Column: 10-Map Selector (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-[#e8e4da]">
                Map Selection · {selectedMap.name}
              </h2>
              <p className="text-xs text-[#8e948f] truncate mt-0.5">
                {selectedMap.location} · {selectedMap.size} · {selectedMap.recommendedPlayers} Players · {selectedMap.description}
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#141716] p-1 rounded-sm border border-[rgba(214,205,184,0.14)] shrink-0">
              {(
                [
                  { id: 'ALL', label: `All (${MAP_REGISTRY.length})` },
                  { id: 'FEATURED', label: `Featured (${featuredCount})` },
                  { id: 'Small', label: 'Small' },
                  { id: 'Medium', label: 'Medium' },
                  { id: 'Large', label: 'Large' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMapFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
                    mapFilter === f.id
                      ? 'bg-[#c98a2c] text-[#0b0d0e]'
                      : 'text-[#8e948f] hover:text-[#e8e4da]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 auto-rows-max content-start">
            {filteredMaps.map((m) => {
              const active = m.id === selectedMapId;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSelectMap(m.id)}
                  className={`group flex flex-col text-left rounded-sm overflow-hidden border transition-all ${
                    isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                  } ${
                    active
                      ? 'bg-[#1a1e1b] border-[#c98a2c]'
                      : 'bg-[#141716] border-[rgba(214,205,184,0.14)] hover:border-[rgba(214,205,184,0.3)]'
                  }`}
                >
                  <div className="relative w-full h-28 shrink-0 overflow-hidden">
                    <MapThumbnailSvg map={m} className="w-full h-full block" />
                    {active && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[9px] font-mono-num font-bold uppercase tracking-wider bg-[#c98a2c] text-[#0b0d0e] rounded-sm">
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="p-3 w-full shrink-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold tracking-wide text-[#e8e4da] uppercase truncate group-hover:text-[#c98a2c] transition-colors">
                        {m.name}
                      </span>
                      <span className="text-[11px] font-mono-num text-[#c8b58a] shrink-0">
                        {m.size}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8e948f] truncate mt-0.5">
                      {m.location} · {m.handcrafted ? '3D Arena' : m.biome}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
