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
  Target,
  Users,
} from 'lucide-react';
import { CAMPAIGN_MISSIONS, CAMPAIGN_OPERATION_TITLE } from '../data/campaign';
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
  CampaignSaveData,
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
  campaignProgress: CampaignSaveData;
  controllerLayout: ControllerLayout;
  onQuickPlay: () => void;
  onOpenCampaign: () => void;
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
  campaignProgress,
  controllerLayout,
  onQuickPlay,
  onOpenCampaign,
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

  const completedMissions = CAMPAIGN_MISSIONS.filter(
    (m) => campaignProgress.missions[m.id]?.completed,
  ).length;
  const totalStars = CAMPAIGN_MISSIONS.reduce(
    (sum, m) => sum + (campaignProgress.missions[m.id]?.stars ?? 0),
    0,
  );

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
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-8 pointer-events-none select-none overflow-y-auto">
      {/* Gritty left-edge tactical scrim over live 3D arena camera tour */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(96deg, rgba(11,13,14,0.95) 0%, rgba(11,13,14,0.78) 38%, rgba(11,13,14,0.2) 74%, rgba(11,13,14,0.48) 100%)',
        }}
      />

      {/* Top Row: Emblem + Compact Operator Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3 pointer-events-auto shrink-0">
        <VanguardEmblem />

        <div className="tac-panel-subtle rounded-sm px-3 py-2 flex flex-wrap items-center gap-3 max-w-full">
          <button
            type="button"
            onClick={onOpenBarracks}
            aria-label="Open Barracks and Prestige"
            className="group flex items-center gap-2.5 pr-3 border-r border-[rgba(214,205,184,0.14)] text-left cursor-pointer hover:bg-[#e8e4da]/[0.04] px-1.5 py-0.5 -my-0.5 rounded-sm transition-colors"
          >
            <PrestigeBadge prestige={profile.prestige} level={profile.level} size="md" />
            <div className="min-w-[122px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-[#e8e4da] group-hover:text-[#c98a2c] transition-colors">
                  {prestigeTier ? `P${profile.prestige} · ${prestigeTier.name}` : rankTitle}
                </span>
                <span className="font-mono-num text-[11px] font-bold text-[#c98a2c]">
                  LVL {profile.level}
                </span>
              </div>
              <div className="mt-1 h-1 w-full bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] overflow-hidden">
                <div
                  className="h-full bg-[#c98a2c] transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-num text-[#8e948f]">
                <span>
                  {profile.xp.toLocaleString()} / {xpNeeded.toLocaleString()} XP
                </span>
                {prestigeReady ? (
                  <span className="text-[#c98a2c] font-bold flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5" />
                    PRESTIGE
                  </span>
                ) : (
                  <span className="group-hover:text-[#c8b58a]">Barracks →</span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex flex-col gap-0.5">
              <label
                htmlFor="operator-callsign"
                className="text-[9px] uppercase tracking-widest text-[#8e948f] font-semibold"
              >
                Callsign
              </label>
              <input
                id="operator-callsign"
                type="text"
                value={callsign}
                maxLength={16}
                onChange={(e) => onCallsignChange(e.target.value)}
                className="w-26 sm:w-32 bg-[#0b0d0e] border border-[rgba(214,205,184,0.18)] rounded-sm px-2 py-1 text-xs font-mono-num font-bold text-[#e8e4da] focus:outline-none focus:border-[#c98a2c]"
                placeholder="OPERATOR"
              />
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open Settings"
              className="p-2 text-[#c8b58a] hover:text-[#e8e4da] bg-[#141716] hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] rounded-sm transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Command Column + Active Deployment Card */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 my-4 md:my-auto pointer-events-auto">
        <div className="w-full max-w-[430px] flex flex-col gap-2.5">
          {/* PROMINENT CAMPAIGN (10 MISSIONS) CTA */}
          <button
            type="button"
            data-testid="menu-campaign-btn"
            onClick={onOpenCampaign}
            className="group w-full text-left px-4 py-3 bg-[#1a1e1b] hover:bg-[#222823] border border-[#c98a2c]/55 hover:border-[#c98a2c] rounded-sm transition-all cursor-pointer shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-wider uppercase text-[#e8e4da] group-hover:text-[#c98a2c] transition-colors">
                <Target className="w-5 h-5 text-[#c98a2c] shrink-0" />
                Campaign (10 Missions)
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#c8b58a] shrink-0">
                {completedMissions}/{CAMPAIGN_MISSIONS.length}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-mono-num text-[#8e948f]">
              <span className="uppercase tracking-wider truncate">{CAMPAIGN_OPERATION_TITLE}</span>
              <span className="shrink-0 text-[#c8b58a]">★ {totalStars}/30</span>
            </div>
          </button>

          {/* Quick Play Playlist & Deploy */}
          <div className="tac-panel-subtle rounded-sm p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
              <span className="font-semibold text-[#c8b58a]">Quick Play</span>
              <span className="text-[#8e948f] font-mono-num">Rank Progression Active</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Quick Play Mode"
                value={selectedModeId}
                onChange={(e) => onSelectMode(e.target.value as GameModeId)}
                className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] rounded-sm px-2.5 py-1.5 text-xs font-semibold text-[#e8e4da] focus:outline-none focus:border-[#c98a2c] cursor-pointer"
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
                className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.16)] rounded-sm px-2.5 py-1.5 text-xs font-semibold text-[#e8e4da] focus:outline-none focus:border-[#c98a2c] cursor-pointer"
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
              className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] font-display text-xl sm:text-2xl font-bold tracking-wider uppercase rounded-sm transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                <Play className="w-5 h-5 fill-current shrink-0" />
                Quick Play
              </span>
              <span className="text-[11px] sm:text-xs font-sans font-bold tracking-normal opacity-90 truncate min-w-0">
                {mode?.shortName} · {map?.name}
              </span>
            </button>
          </div>

          {/* Multiplayer: Host Live Party & Join by Code */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onHostLobby}
              className="tac-panel-subtle flex items-center justify-center gap-2 px-3.5 py-3 hover:border-[#c98a2c]/55 text-[#e8e4da] text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Radio className="w-4 h-4 text-[#c98a2c]" />
              Host Party Lobby
            </button>
            <button
              type="button"
              onClick={() => setJoinOpen((v) => !v)}
              className="tac-panel-subtle flex items-center justify-center gap-2 px-3.5 py-3 hover:border-[#c8b58a]/55 text-[#e8e4da] text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-[#c8b58a]" />
              Join by Code
            </button>
          </div>

          {joinOpen && (
            <form
              onSubmit={handleJoinSubmit}
              className="tac-panel rounded-sm p-3.5 flex flex-col gap-2"
            >
              <label htmlFor="join-room-code" className="text-xs text-[#c8b58a] font-medium">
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
                  className="flex-1 bg-[#0b0d0e] border border-[rgba(214,205,184,0.18)] rounded-sm px-3 py-1.5 text-sm font-mono-num tracking-widest text-[#e8e4da] uppercase focus:outline-none focus:border-[#c98a2c]"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#5a6b4c] hover:bg-[#6c7f5c] text-[#e8e4da] text-xs font-bold uppercase tracking-wider rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Connect
                </button>
              </div>
              {joinError && <p className="text-xs text-[#d46255]">{joinError}</p>}
            </form>
          )}

          {/* Armory & Barracks */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenArmory}
              className="tac-panel-subtle flex items-center justify-center gap-2 px-3.5 py-3 hover:border-[#c98a2c]/55 text-[#e8e4da] text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4 text-[#c98a2c]" />
              Armory
            </button>
            <button
              type="button"
              onClick={onOpenBarracks}
              className={`tac-panel-subtle flex items-center justify-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                prestigeReady
                  ? 'border-[#c98a2c] text-[#e8e4da]'
                  : 'text-[#e8e4da] hover:border-[#c98a2c]/55'
              }`}
            >
              <Award className="w-4 h-4 text-[#c98a2c]" />
              {prestigeReady ? 'Barracks · Prestige Ready' : 'Barracks'}
            </button>
          </div>
        </div>

        {/* Active Deployment Card (Bottom-Right) */}
        <div className="hidden md:block w-full max-w-[290px] tac-panel-subtle rounded-sm overflow-hidden shrink-0">
          {map && <MapThumbnailSvg map={map} className="w-full h-24 block" />}
          <div className="p-3.5 flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tracking-wide text-[#e8e4da] uppercase truncate">
                {map?.name}
              </span>
              <span className="text-[11px] font-mono-num text-[#8e948f] shrink-0">
                {map?.size} · {mode?.shortName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#c8b58a] pt-2 border-t border-[rgba(214,205,184,0.12)] gap-2">
              <span className="flex items-center gap-1.5 truncate">
                <Shield className="w-3.5 h-3.5 text-[#c98a2c] shrink-0" />
                <span className="truncate text-[#e8e4da]">{activeLoadout.name}</span>
              </span>
              <span className="font-mono-num text-[#c98a2c] shrink-0">{primaryWeapon?.name}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Compact Control Reference */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[rgba(214,205,184,0.12)] text-[11px] text-[#8e948f] pointer-events-none shrink-0">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          {activeDevice !== 'kbm' && (
            <span className="inline-flex items-center gap-1 text-[#c8b58a] font-mono-num text-[10px] font-bold uppercase">
              <Gamepad2 className="w-3 h-3 text-[#c98a2c]" />
              {activeDevice === 'playstation' ? 'PlayStation' : activeDevice === 'xbox' ? 'Xbox' : 'Gamepad'}
            </span>
          )}
          <ControlHint action="fire" label="Fire" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="ads" label="ADS" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="reload" label="Reload" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="crouch" label="Slide" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="swap" label="Swap" device={activeDevice} layout={controllerLayout} />
          <ControlHint action="pause" label="Pause" device={activeDevice} layout={controllerLayout} />
        </div>
        <span className="font-mono-num text-[#8e948f] shrink-0">
          10 Campaign Missions · {WEAPON_REGISTRY.length} Weapons · {MAP_REGISTRY.length} Maps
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
  <span className="inline-flex items-center gap-1.5 text-[#c8b58a]">
    <InputGlyph action={action} device={device} layout={layout} />
    <span className="text-[#8e948f]">{label}</span>
  </span>
);
