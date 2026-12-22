import React, { useEffect, useState } from 'react';
import {
  Award,
  Crosshair,
  Gamepad2,
  Play,
  Radio,
  Settings,
  Shield,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import { MAP_BY_ID, MAP_REGISTRY } from '../data/maps';
import { GAME_MODES, GAME_MODE_MAP, WEAPON_BY_ID, WEAPON_REGISTRY } from '../data/weapons';
import { gamepadManager } from '../game/gamepad';
import {
  canEnterPrestige,
  getPrestigeTier,
  getRankTitle,
  xpRequiredForLevel,
} from '../game/progression';
import {
  CareerProfile,
  ControllerLayout,
  GameModeId,
  InputDeviceKind,
  LoadoutSlot,
} from '../types/game';
import { InputGlyph, PrestigeBadge } from './PrestigeEmblem';
import { MapThumbnailSvg, VanguardEmblem } from './TitleEmblem';

interface MainMenuProps {
  callsign: string;
  onCallsignChange: (name: string) => void;
  selectedMapId: string;
  selectedModeId: GameModeId;
  onSelectMap: (mapId: string) => void;
  onSelectMode: (modeId: GameModeId) => void;
  activeLoadout: LoadoutSlot;
  profile: CareerProfile;
  controllerLayout: ControllerLayout;
  unlockAllPrivate: boolean;
  onQuickPlay: () => void;
  onHostLobby: () => void;
  onJoinRoom: (code: string) => void;
  onOpenArmory: () => void;
  onOpenBarracks: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  callsign,
  onCallsignChange,
  selectedMapId,
  selectedModeId,
  onSelectMap,
  onSelectMode,
  activeLoadout,
  profile,
  controllerLayout,
  unlockAllPrivate,
  onQuickPlay,
  onHostLobby,
  onJoinRoom,
  onOpenArmory,
  onOpenBarracks,
  onOpenSettings,
}) => {
  const [joinOpen, setJoinOpen] = useState(false);
  const [roomInput, setRoomInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [activeDevice, setActiveDevice] = useState<InputDeviceKind>(() => {
    const st = gamepadManager.getConnectionStatus();
    return st.connected ? st.deviceKind : 'kbm';
  });

  // Automatically switch control hints between KBM and connected Xbox/PlayStation controller
  useEffect(() => {
    const syncConnected = () => {
      const st = gamepadManager.getConnectionStatus();
      if (st.connected) setActiveDevice(st.deviceKind);
      else setActiveDevice('kbm');
    };

    const onKbm = () => setActiveDevice('kbm');

    window.addEventListener('gamepadconnected', syncConnected);
    window.addEventListener('gamepaddisconnected', syncConnected);
    window.addEventListener('keydown', onKbm, { passive: true });
    window.addEventListener('pointerdown', onKbm, { passive: true });

    const pollId = window.setInterval(() => {
      const gpState = gamepadManager.poll();
      if (gpState.connected && gamepadManager.hasActiveInput(gpState)) {
        setActiveDevice(gpState.deviceKind);
      }
    }, 180);

    return () => {
      window.removeEventListener('gamepadconnected', syncConnected);
      window.removeEventListener('gamepaddisconnected', syncConnected);
      window.removeEventListener('keydown', onKbm);
      window.removeEventListener('pointerdown', onKbm);
      window.clearInterval(pollId);
    };
  }, []);

  const map = MAP_BY_ID[selectedMapId] ?? MAP_REGISTRY[0];
  const mode = GAME_MODE_MAP[selectedModeId];
  const primaryWeapon = WEAPON_BY_ID[activeLoadout.primaryId];

  const xpNeeded = xpRequiredForLevel(profile.level);
  const xpPct = Math.max(0, Math.min(100, Math.round((profile.xp / Math.max(1, xpNeeded)) * 100)));
  const prestigeReady = canEnterPrestige(profile);
  const prestigeTier = getPrestigeTier(profile.prestige);
  const rankTitle = getRankTitle(profile.level);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().toUpperCase();
    if (cleaned.length < 4) {
      setJoinError('Enter a valid 5-character room code.');
      return;
    }
    setJoinError(null);
    onJoinRoom(cleaned);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none select-none">
      {/* Subtle dark left scrim over the live 3D arena tour for 100% text contrast while keeping center/right open */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(8,10,14,0.93) 0%, rgba(8,10,14,0.74) 36%, rgba(8,10,14,0.14) 72%, rgba(8,10,14,0.44) 100%)',
        }}
      />

      {/* Top Row: Emblem + Compact Player Rank / Prestige Card + Callsign + Settings */}
      <div className="flex flex-wrap items-start justify-between gap-4 pointer-events-auto">
        <VanguardEmblem />

        <div className="tac-panel-subtle rounded-md px-3.5 py-2.5 flex flex-wrap items-center gap-3.5 max-w-full">
          {/* Clickable Player Rank / Prestige Summary -> Barracks */}
          <button
            type="button"
            onClick={onOpenBarracks}
            aria-label="Open Barracks and Prestige"
            className="group flex items-center gap-3 pr-3 border-r border-white/10 text-left cursor-pointer rounded hover:bg-white/[0.04] px-1.5 py-1 -my-1 transition-colors"
          >
            <PrestigeBadge prestige={profile.prestige} level={profile.level} size="md" />
            <div className="min-w-[132px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-white group-hover:text-amber-300 transition-colors">
                  {prestigeTier ? `P${profile.prestige} · ${prestigeTier.name}` : rankTitle}
                </span>
                <span className="font-mono-num text-[11px] font-bold text-amber-400">
                  LVL {profile.level}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    prestigeReady
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                <span>
                  {profile.xp.toLocaleString()} / {xpNeeded.toLocaleString()} XP
                </span>
                {prestigeReady ? (
                  <span className="text-amber-300 font-bold flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5" />
                    PRESTIGE
                  </span>
                ) : (
                  <span className="text-slate-500 group-hover:text-slate-300">Barracks →</span>
                )}
              </div>
            </div>
          </button>

          {/* Callsign Input + Quick Settings Icon */}
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col gap-0.5">
              <label
                htmlFor="operator-callsign"
                className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold"
              >
                Callsign
              </label>
              <input
                id="operator-callsign"
                type="text"
                value={callsign}
                maxLength={16}
                onChange={(e) => onCallsignChange(e.target.value)}
                className="w-28 sm:w-32 bg-[#0c1018] border border-white/15 rounded px-2.5 py-1 text-xs font-mono-num font-bold text-white focus:outline-none focus:border-amber-400"
                placeholder="OPERATOR"
              />
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open Settings"
              className="p-2.5 text-slate-300 hover:text-amber-400 bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 rounded transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Left-Third Command Column + Active Deployment Card */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 my-auto pointer-events-auto">
        <div className="w-full max-w-md flex flex-col gap-3">
          {/* Editable Quick Play Bar: Select Mode + Map directly before deploying (Progression Guns Only) */}
          <div className="tac-panel-subtle rounded p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
              <span className="font-semibold text-amber-300">Quick Play Playlist</span>
              <span className="text-slate-400 font-mono-num">Progression Unlocks Active</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Quick Play Mode"
                value={selectedModeId}
                onChange={(e) => onSelectMode(e.target.value as GameModeId)}
                className="bg-[#0c1018] border border-white/15 rounded px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {GAME_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Quick Play Map"
                value={selectedMapId}
                onChange={(e) => onSelectMap(e.target.value)}
                className="bg-[#0c1018] border border-white/15 rounded px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {MAP_REGISTRY.map((mp) => (
                  <option key={mp.id} value={mp.id}>
                    {mp.name} ({mp.size})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={onQuickPlay}
              className="group w-full flex items-center justify-between px-5 py-3.5 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-2xl font-bold tracking-wider uppercase rounded shadow-[0_14px_34px_-12px_rgba(245,158,11,0.55)] transition-all cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current" />
                Quick Play
              </span>
              <span className="text-xs font-sans font-bold tracking-normal opacity-85">
                {mode?.shortName} · {map?.name}
              </span>
            </button>
          </div>

          {/* Secondary Action Row: Host Live Party & Join by Code */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onHostLobby}
              className="tac-panel-subtle flex items-center justify-center gap-2.5 px-4 py-3.5 hover:border-amber-400/45 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Radio className="w-4 h-4 text-amber-400" />
              Host Party Lobby
            </button>
            <button
              type="button"
              onClick={() => setJoinOpen((v) => !v)}
              className="tac-panel-subtle flex items-center justify-center gap-2.5 px-4 py-3.5 hover:border-sky-400/45 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-sky-400" />
              Join by Code
            </button>
          </div>

          {/* Inline Join Code Form */}
          {joinOpen && (
            <form
              onSubmit={handleJoinSubmit}
              className="tac-panel rounded p-4 flex flex-col gap-2.5"
            >
              <label htmlFor="join-room-code" className="text-xs text-slate-300 font-medium">
                Enter Friend&apos;s Room Code
              </label>
              <div className="flex gap-2">
                <input
                  id="join-room-code"
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  placeholder="e.g. K7X9M"
                  maxLength={8}
                  className="flex-1 bg-[#0a0d14] border border-white/15 rounded px-3 py-2 text-sm font-mono-num tracking-widest text-white uppercase focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-[#0b0d10] text-sm font-bold rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  Connect
                </button>
              </div>
              {joinError && <p className="text-xs text-red-400">{joinError}</p>}
            </form>
          )}

          {/* Armory, Barracks & Prestige, Settings */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenArmory}
              className="tac-panel-subtle flex items-center justify-center gap-2 px-4 py-3.5 hover:border-amber-400/45 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4 text-amber-400" />
              Armory
            </button>
            <button
              type="button"
              onClick={onOpenBarracks}
              className={`tac-panel-subtle relative flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                prestigeReady
                  ? 'border-amber-400/70 text-amber-200 hover:border-amber-300'
                  : 'text-slate-100 hover:border-amber-400/45'
              }`}
            >
              <Award className="w-4 h-4 text-amber-400" />
              Barracks &amp; Prestige
              {prestigeReady && (
                <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 text-[9px] font-mono-num font-bold uppercase bg-amber-400 text-[#0b0d10] rounded-full shadow">
                  Ready
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="tac-panel-subtle w-full flex items-center justify-center gap-2.5 px-4 py-3 hover:border-white/25 text-slate-200 text-sm font-semibold rounded transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            Settings
            <span className="text-[11px] font-mono-num text-slate-500">
              · Mouse · Controller · Audio · Graphics
            </span>
          </button>
        </div>

        {/* Active Deployment Summary Card (Bottom-Right Corner) */}
        <div className="w-full max-w-xs tac-panel-subtle rounded overflow-hidden">
          {map && (
            <div className="relative">
              <MapThumbnailSvg map={map} className="w-full h-24 block" />
              {map.featured && (
                <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-mono-num font-bold uppercase tracking-wider bg-[#0b0e14]/85 text-amber-300 border border-amber-400/40 rounded">
                  Phase-1 Featured
                </span>
              )}
            </div>
          )}
          <div className="p-4 flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tracking-wide text-white uppercase truncate">
                {map?.name}
              </span>
              <span className="text-xs text-slate-400 shrink-0">
                {map?.size} · {mode?.shortName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-white/10 gap-2">
              <span className="flex items-center gap-1.5 truncate">
                <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{activeLoadout.name}</span>
              </span>
              <span className="font-mono-num text-amber-300 shrink-0">{primaryWeapon?.name}</span>
            </div>
            {unlockAllPrivate && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded px-2 py-1 mt-0.5">
                <Unlock className="w-3 h-3 shrink-0" />
                <span>Private Match Unlock All Active</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint Line (auto-switches KBM vs Xbox/PlayStation glyphs) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/8 text-[11px] text-slate-300 pointer-events-none">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          {activeDevice !== 'kbm' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/12 border border-emerald-400/30 text-emerald-300 font-mono-num text-[10px] font-bold uppercase">
              <Gamepad2 className="w-3 h-3" />
              {activeDevice === 'playstation' ? 'PlayStation' : activeDevice === 'xbox' ? 'Xbox' : 'Gamepad'}
            </span>
          )}
          <ControlHint action="fire" label="Fire" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="ads" label="ADS" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="reload" label="Reload" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="jump" label="Jump" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="crouch" label="Crouch/Slide" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="lethal" label="Lethal" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="tactical" label="Tactical" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="swap" label="Swap" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="scoreboard" label="Scoreboard" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="pause" label="Pause" device={activeDevice} layout={controllerLayout} />
        </div>
        <span className="font-mono-num text-slate-400 shrink-0">
          {WEAPON_REGISTRY.length} Weapons · {MAP_REGISTRY.length} Maps · {GAME_MODES.length} Modes
        </span>
      </div>
    </div>
  );
};

const ControlHint: React.FC<{
  action: Parameters<typeof InputGlyph>[0]['action'];
  label: string;
  device: InputDeviceKind;
  layout: ControllerLayout;
}> = ({ action, label, device, layout }) => (
  <span className="inline-flex items-center gap-1.5 text-slate-300">
    <InputGlyph action={action} device={device} layout={layout} />
    <span className="text-slate-400">{label}</span>
  </span>
);
