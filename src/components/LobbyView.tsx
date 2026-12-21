import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Play, Radio, Shield, Users } from 'lucide-react';
import { MAP_BY_ID, MAP_REGISTRY } from '../data/maps';
import { GAME_MODES } from '../data/weapons';
import { GameModeId, LobbyPlayer, MapSize, TeamId } from '../types/game';
import { MapThumbnailSvg, VanguardEmblem } from './TitleEmblem';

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
  botCount: number;
  onSelectMap: (mapId: string) => void;
  onSelectMode: (modeId: GameModeId) => void;
  onBotCountChange: (count: number) => void;
  onSwitchTeam: (team: TeamId) => void;
  onStartMatch: () => void;
  onOpenArmory: () => void;
  onLeaveLobby: () => void;
}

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
  botCount,
  onSelectMap,
  onSelectMode,
  onBotCountChange,
  onSwitchTeam,
  onStartMatch,
  onOpenArmory,
  onLeaveLobby,
}) => {
  const [sizeFilter, setSizeFilter] = useState<MapSize | 'ALL'>('ALL');
  const [copied, setCopied] = useState(false);

  const selectedMap = MAP_BY_ID[selectedMapId] ?? MAP_REGISTRY[0];

  const filteredMaps = useMemo(() => {
    if (sizeFilter === 'ALL') return MAP_REGISTRY;
    return MAP_REGISTRY.filter((m) => m.size === sizeFilter);
  }, [sizeFilter]);

  const copyInviteLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0c0f15]/95 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-white/10 bg-[#0a0d12] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onLeaveLobby}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#161b26] hover:bg-[#1e2534] border border-white/10 rounded transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Leave Lobby
          </button>
          <VanguardEmblem compact />
        </div>

        {/* Room Code & Copy Share Link */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#131822] border border-white/12 rounded">
            <Radio className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-400">Room Code</span>
            <span className="font-mono-num text-sm font-bold tracking-widest text-amber-300" data-testid="room-code">
              {roomCode || 'LOCAL'}
            </span>
          </div>
          {roomCode && (
            <button
              type="button"
              onClick={copyInviteLink}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-[#18202e] hover:bg-[#222d40] border border-white/12 rounded text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-sky-400" />}
              {copied ? 'Invite Link Copied' : 'Copy Friend Link'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenArmory}
            className="px-3 py-1.5 text-xs font-semibold bg-[#18202e] hover:bg-[#222d40] border border-white/12 rounded text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            Edit Loadout
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: Roster, Team Switch, Mode Select, Bot Slider (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-0.5">
          {/* Connection Status & Squad Roster */}
          <div className="bg-[#11151f] border border-white/10 rounded p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                Squad Lobby
              </h2>
              <span className="text-xs text-slate-400">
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
                    : 'bg-[#161c28] border-white/10 text-slate-400 hover:text-white'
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
                    : 'bg-[#161c28] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                Join Bravo
              </button>
            </div>

            {/* Connected Human Players */}
            <div className="space-y-1">
              {players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3 py-1.5 bg-[#161c28] border border-white/8 rounded text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-bold uppercase ${
                        p.team === 'alpha' ? 'text-sky-400' : 'text-orange-400'
                      }`}
                    >
                      {p.team === 'alpha' ? 'ALP' : 'BRV'}
                    </span>
                    <span className="text-white font-medium truncate">
                      {p.name} {p.id === localId ? '(You)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-400 font-mono-num shrink-0">
                    <span>{p.isHost ? 'HOST' : 'PEER'}</span>
                    <span>{p.ping}ms</span>
                  </div>
                </div>
              ))}
              {botCount > 0 && (
                <div className="text-[11px] text-slate-400 pt-0.5">
                  + {botCount} Tactical AI Bots auto-balance empty slots on deploy.
                </div>
              )}
            </div>
          </div>

          {/* Game Mode Select */}
          <div className="bg-[#11151f] border border-white/10 rounded p-3.5 flex flex-col gap-2 shrink-0">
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
                        ? 'bg-[#1c2330] border-amber-400 text-white'
                        : 'bg-[#141923] border-white/8 text-slate-300 hover:bg-[#19202d]'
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
          </div>

          {/* Bot Count Slider */}
          <div className="bg-[#11151f] border border-white/10 rounded p-3.5 flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center justify-between">
              <label htmlFor="lobby-bot-count" className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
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
              onChange={(e) => onBotCountChange(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {/* Primary Deploy CTA */}
          <button
            type="button"
            disabled={!isHost}
            onClick={onStartMatch}
            className={`w-full py-3.5 px-6 rounded font-display text-2xl font-bold uppercase tracking-wider flex items-center justify-center gap-3 transition-colors shrink-0 ${
              isHost
                ? 'bg-amber-500 hover:bg-amber-400 text-[#0b0d10] cursor-pointer'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            {isHost ? 'Deploy Match' : 'Waiting for Host...'}
          </button>
        </div>

        {/* Right Column: 25-Map Visual Selector (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
          {/* Selected Map Spotlight Header + Size Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-white">
                Map Selection · {selectedMap.name}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {selectedMap.location} · {selectedMap.size} · {selectedMap.recommendedPlayers} Players · {selectedMap.description}
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#131822] p-1 rounded border border-white/10 shrink-0">
              {(['ALL', 'Small', 'Medium', 'Large'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSizeFilter(sz)}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    sizeFilter === sz ? 'bg-amber-500 text-[#0b0d10]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sz === 'ALL' ? `All (${MAP_REGISTRY.length})` : sz}
                </button>
              ))}
            </div>
          </div>

          {/* 25 Map Visual Cards Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 auto-rows-max content-start">
            {filteredMaps.map((m) => {
              const active = m.id === selectedMapId;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSelectMap(m.id)}
                  className={`flex flex-col text-left rounded overflow-hidden border transition-colors ${
                    isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                  } ${
                    active
                      ? 'bg-[#1a2130] border-amber-400'
                      : 'bg-[#11151f] border-white/10 hover:border-white/25'
                  }`}
                >
                  <MapThumbnailSvg map={m} className="w-full h-24 shrink-0 block" />
                  <div className="p-2.5 w-full shrink-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold tracking-wide text-white uppercase truncate">
                        {m.name}
                      </span>
                      <span className="text-[11px] font-mono-num text-amber-300 shrink-0">
                        {m.size}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {m.location} · {m.handcrafted ? 'Featured 3D' : m.biome}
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
