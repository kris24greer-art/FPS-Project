import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Lock,
  Play,
  Radio,
  Shield,
  Star,
  Unlock,
  Users,
} from 'lucide-react';
import { MAP_BY_ID, MAP_REGISTRY } from '../data/maps';
import { GAME_MODES } from '../data/weapons';
import { soundEngine } from '../game/audio';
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
  selectedMapId: string;
  selectedModeId: GameModeId;
  customScoreLimit: number | null;
  customTimeLimitMin: number | null;
  healthPreset: HealthPreset;
  headshotsOnly: boolean;
  botCount: number;
  botDifficulty: BotDifficulty;
  profile: CareerProfile;
  showPrestigeBadge: boolean;
  unlockAllPrivate: boolean;
  onToggleUnlockAllPrivate: (next: boolean) => void;
  onSelectMap: (mapId: string) => void;
  onSelectMode: (modeId: GameModeId) => void;
  onCustomScoreLimitChange: (limit: number | null) => void;
  onCustomTimeLimitMinChange: (minutes: number | null) => void;
  onHealthPresetChange: (preset: HealthPreset) => void;
  onHeadshotsOnlyChange: (next: boolean) => void;
  onBotCountChange: (count: number) => void;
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
  selectedMapId,
  selectedModeId,
  customScoreLimit,
  customTimeLimitMin,
  healthPreset,
  headshotsOnly,
  botCount,
  botDifficulty,
  profile,
  showPrestigeBadge,
  unlockAllPrivate,
  onToggleUnlockAllPrivate,
  onSelectMap,
  onSelectMode,
  onCustomScoreLimitChange,
  onCustomTimeLimitMinChange,
  onHealthPresetChange,
  onHeadshotsOnlyChange,
  onBotCountChange,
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

  const botSliderStyle = {
    '--attr-min': '0',
    '--attr-max': '12',
    '--control-value': String(botCount),
  } as React.CSSProperties;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0a0d13]/96 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-white/10 bg-[#080b10] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onLeaveLobby}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#151b26] hover:bg-[#1e2636] border border-white/10 rounded transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Leave Lobby
          </button>
          <VanguardEmblem compact />
        </div>

        {/* Room Code & Copy Share Link */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#121722] border border-white/12 rounded">
            <Radio className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-400">Room Code</span>
            <span
              className="font-mono-num text-sm font-bold tracking-widest text-amber-300"
              data-testid="room-code"
            >
              {roomCode || 'LOCAL'}
            </span>
          </div>
          {roomCode && (
            <button
              type="button"
              onClick={copyInviteLink}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-[#17202f] hover:bg-[#222e42] border border-white/12 rounded text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-sky-400" />
              )}
              {copied ? 'Invite Link Copied' : 'Copy Friend Link'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenArmory}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#17202f] hover:bg-[#222e42] border border-amber-400/35 rounded text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            Edit Loadout
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: Roster, Team Switch, Unlock All Private Toggle, Mode Select, Bot Slider (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-0.5">
          {/* Connection Status & Squad Roster */}
          <div className="tac-panel-subtle rounded p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                Squad Lobby
              </h2>
              <span className="text-xs text-slate-400 truncate">
                {netStatus === 'error' ? 'Offline Fallback' : netMessage || 'Ready'}
              </span>
            </div>

            {/* Team Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSwitchTeam('alpha')}
                className={`py-1.5 text-xs font-bold uppercase tracking-wider rounded border transition-colors cursor-pointer ${
                  localTeam === 'alpha'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#141a26] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                Join Alpha
              </button>
              <button
                type="button"
                onClick={() => onSwitchTeam('bravo')}
                className={`py-1.5 text-xs font-bold uppercase tracking-wider rounded border transition-colors cursor-pointer ${
                  localTeam === 'bravo'
                    ? 'bg-orange-500/20 border-orange-400 text-orange-300'
                    : 'bg-[#141a26] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                Join Bravo
              </button>
            </div>

            {/* Connected Human Players */}
            <div className="space-y-1.5">
              {players.map((p) => {
                const isLocal = p.id === localId;
                const playerPrestige = p.prestige ?? (isLocal ? profile.prestige : 0);
                const playerLevel = p.level ?? (isLocal ? profile.level : 1);

                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 bg-[#141a26] border border-white/8 rounded text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-bold uppercase shrink-0 ${
                          p.team === 'alpha' ? 'text-sky-400' : 'text-orange-400'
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
                      <span className="text-white font-medium truncate">
                        {p.name} {isLocal ? '(You)' : ''}
                      </span>
                      {showPrestigeBadge && (
                        <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                          L{playerLevel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-slate-400 font-mono-num shrink-0">
                      <span className={p.isHost ? 'text-amber-300 font-semibold' : ''}>
                        {p.isHost ? 'HOST' : 'PEER'}
                      </span>
                      <span>{p.ping}ms</span>
                    </div>
                  </div>
                );
              })}
              {botCount > 0 && (
                <div className="text-[11px] text-slate-400 pt-0.5">
                  + {botCount} Tactical AI Bots auto-balance empty slots on deploy.
                </div>
              )}
            </div>
          </div>

          {/* Unlock All (Private Match) Toggle */}
          <div
            className={`rounded p-3.5 border transition-colors shrink-0 ${
              unlockAllPrivate
                ? 'bg-emerald-500/10 border-emerald-400/45'
                : 'tac-panel-subtle'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="lobby-unlock-all"
                  className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {unlockAllPrivate ? (
                    <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  Unlock All (Private Match)
                </label>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Unlocks all 40 weapons &amp; Gunsmith attachments immediately in Armory for custom squad matches.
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
                    ? 'bg-emerald-500 border-emerald-300'
                    : 'bg-[#1a2130] border-white/15'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    unlockAllPrivate ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Game Mode Select */}
          <div className="tac-panel-subtle rounded p-3.5 flex flex-col gap-2 shrink-0">
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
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
                    className={`w-full text-left px-3 py-2 rounded border transition-colors ${
                      isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                    } ${
                      active
                        ? 'bg-[#1b2333] border-amber-400 text-white'
                        : 'bg-[#121722] border-white/8 text-slate-300 hover:bg-[#18202e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{m.name}</span>
                      <span className="text-[11px] font-mono-num text-amber-300 shrink-0">
                        {m.roundBased ? `First to ${m.roundsToWin}` : `Limit ${m.scoreLimit}`}
                      </span>
                    </div>
                    {active && <p className="text-[11px] text-slate-400 mt-1">{m.description}</p>}
                  </button>
                );
              })}
            </div>

            {/* Edit Game Mode Rules (Private Match Score/Kill Limit & Time Limit) */}
            <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] gap-2">
                <span className="font-semibold text-slate-300 uppercase tracking-wider">Edit Mode Rules</span>
                <span className="text-amber-300 font-mono-num truncate">
                  {customScoreLimit ? (customScoreLimit >= 9999 ? '∞' : `${customScoreLimit} pts`) : 'Def'}
                  {' · '}
                  {customTimeLimitMin ? `${customTimeLimitMin}m` : 'Def'}
                  {' · '}
                  {healthPreset}HP
                  {headshotsOnly ? ' · HS' : ''}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Score / Kill Limit</div>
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
                        className={`py-1 px-1 rounded border text-[10px] font-bold font-mono-num transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-[#121722] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 pt-1">Time Limit</div>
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
                        className={`py-1 px-1 rounded border text-[10px] font-bold font-mono-num transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-[#121722] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Health Preset (30 Hardcore / 100 Core / 150 Tactical) */}
                <div className="text-[10px] uppercase tracking-wider text-slate-400 pt-1.5">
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
                        className={`py-1.5 px-1.5 rounded border text-center transition-colors ${
                          isHost ? 'cursor-pointer' : 'cursor-default opacity-75'
                        } ${
                          active
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-[#121722] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="text-[10px] font-bold font-mono-num leading-tight">{opt.label}</div>
                        <div className="text-[9px] text-slate-400 leading-tight mt-0.5">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Headshots-Only Toggle */}
                <div className="flex items-center justify-between gap-2 pt-2">
                  <div>
                    <label
                      htmlFor="lobby-headshots-only"
                      className="text-[11px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
                    >
                      Headshots Only
                    </label>
                    <p className="text-[10px] text-slate-400 leading-snug">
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
                        ? 'bg-amber-500 border-amber-300'
                        : 'bg-[#1a2130] border-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                        headshotsOnly ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bot Count Slider */}
          <div className="tac-panel-subtle rounded p-3.5 flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center justify-between">
              <label
                htmlFor="lobby-bot-count"
                className="text-xs font-semibold text-slate-200 flex items-center gap-1.5"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                AI Bot Fill Count
              </label>
              <span className="font-mono-num text-sm font-bold text-amber-400">{botCount} Bots</span>
            </div>
            <input
              id="lobby-bot-count"
              type="range"
              min={0}
              max={12}
              step={1}
              disabled={!isHost}
              value={botCount}
              aria-valuetext={`${botCount} Bots`}
              style={botSliderStyle}
              onChange={(e) => onBotCountChange(Number(e.target.value))}
              className="w-full"
            />
            <div className="pt-2 mt-1 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300 uppercase tracking-wider">Bot Difficulty</span>
                <span className="text-amber-300 font-mono-num uppercase">{botDifficulty}</span>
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
                      className={`py-1.5 px-1 rounded border text-[11px] font-bold uppercase tracking-wider transition-colors ${
                        isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                      } ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#121722] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Primary Deploy CTA */}
          <button
            type="button"
            disabled={!isHost}
            onClick={onStartMatch}
            className={`w-full py-3.5 px-6 rounded font-display text-2xl font-bold uppercase tracking-wider flex items-center justify-center gap-3 transition-colors shrink-0 ${
              isHost
                ? 'bg-amber-500 hover:bg-amber-400 text-[#0b0d10] cursor-pointer shadow-[0_10px_28px_-10px_rgba(245,158,11,0.55)]'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            {isHost ? 'Deploy Match' : 'Waiting for Host...'}
          </button>
        </div>

        {/* Right Column: Curated 10-Map Visual Selector (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
          {/* Selected Map Spotlight Header + Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-white">
                  Map Selection · {selectedMap.name}
                </h2>
                {selectedMap.featured && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase tracking-wider rounded bg-amber-500/15 text-amber-300 border border-amber-400/40">
                    <Star className="w-2.5 h-2.5 fill-current" />
                    Phase-1 Featured
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {selectedMap.location} · {selectedMap.size} · {selectedMap.recommendedPlayers} Players · {selectedMap.description}
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#121722] p-1 rounded border border-white/10 shrink-0">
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
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    mapFilter === f.id
                      ? 'bg-amber-500 text-[#0b0d10]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Crisp 10-Map Visual Cards Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 auto-rows-max content-start">
            {filteredMaps.map((m) => {
              const active = m.id === selectedMapId;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSelectMap(m.id)}
                  className={`group flex flex-col text-left rounded overflow-hidden border transition-all ${
                    isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                  } ${
                    active
                      ? 'bg-[#1a2232] border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                      : 'bg-[#111621] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="relative w-full h-28 shrink-0 overflow-hidden">
                    <MapThumbnailSvg map={m} className="w-full h-full block" />
                    {m.featured && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono-num font-bold uppercase tracking-wider bg-[#0a0d14]/88 text-amber-300 border border-amber-400/45 rounded">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        Phase-1 Featured
                      </span>
                    )}
                    {active && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 text-[9px] font-mono-num font-bold uppercase tracking-wider bg-amber-500 text-[#0b0d10] rounded">
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="p-3 w-full shrink-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold tracking-wide text-white uppercase truncate group-hover:text-amber-200 transition-colors">
                        {m.name}
                      </span>
                      <span className="text-[11px] font-mono-num text-amber-300 shrink-0">
                        {m.size}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {m.location} · {m.handcrafted ? 'Handcrafted 3D' : m.biome}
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
