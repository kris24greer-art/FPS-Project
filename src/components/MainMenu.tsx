import React, { useState } from 'react';
import { Crosshair, Play, Radio, Settings, Shield, Users } from 'lucide-react';
import { MAP_BY_ID } from '../data/maps';
import { GAME_MODE_MAP, WEAPON_BY_ID } from '../data/weapons';
import { GameModeId, LoadoutSlot } from '../types/game';
import { MapThumbnailSvg, VanguardEmblem } from './TitleEmblem';

interface MainMenuProps {
  callsign: string;
  onCallsignChange: (name: string) => void;
  selectedMapId: string;
  selectedModeId: GameModeId;
  activeLoadout: LoadoutSlot;
  onQuickPlay: () => void;
  onHostLobby: () => void;
  onJoinRoom: (code: string) => void;
  onOpenArmory: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  callsign,
  onCallsignChange,
  selectedMapId,
  selectedModeId,
  activeLoadout,
  onQuickPlay,
  onHostLobby,
  onJoinRoom,
  onOpenArmory,
  onOpenSettings,
}) => {
  const [joinOpen, setJoinOpen] = useState(false);
  const [roomInput, setRoomInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const map = MAP_BY_ID[selectedMapId];
  const mode = GAME_MODE_MAP[selectedModeId];
  const primaryWeapon = WEAPON_BY_ID[activeLoadout.primaryId];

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
            'linear-gradient(95deg, rgba(9,11,15,0.92) 0%, rgba(9,11,15,0.74) 36%, rgba(9,11,15,0.12) 72%, rgba(9,11,15,0.38) 100%)',
        }}
      />

      {/* Top Row: Emblem + Callsign Input */}
      <div className="flex items-start justify-between gap-6 pointer-events-auto">
        <VanguardEmblem />

        <div className="flex items-center gap-3 bg-[#10141c]/90 border border-white/10 px-4 py-2.5 rounded-md">
          <label htmlFor="operator-callsign" className="text-xs text-slate-400 font-medium whitespace-nowrap">
            Callsign
          </label>
          <input
            id="operator-callsign"
            type="text"
            value={callsign}
            maxLength={16}
            onChange={(e) => onCallsignChange(e.target.value)}
            className="w-32 bg-[#181d27] border border-white/15 rounded px-2.5 py-1 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
            placeholder="OPERATOR"
          />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="p-2 text-slate-300 hover:text-amber-400 hover:bg-white/5 rounded transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Left-Third Command Column */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 my-auto pointer-events-auto">
        <div className="w-full max-w-md flex flex-col gap-3">
          {/* Primary CTA — Quick Play */}
          <button
            type="button"
            data-start="true"
            onClick={onQuickPlay}
            className="group w-full flex items-center justify-between px-6 py-4 bg-amber-500 hover:bg-amber-400 text-[#0b0d10] font-display text-2xl font-bold tracking-wider uppercase rounded transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Play className="w-5 h-5 fill-current" />
              Quick Play
            </span>
            <span className="text-xs font-sans font-semibold tracking-normal opacity-80">
              {mode?.shortName} · {map?.name}
            </span>
          </button>

          {/* Secondary Action Row: Host & Join */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onHostLobby}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-[#151a24]/95 hover:bg-[#1e2533] border border-white/12 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Radio className="w-4 h-4 text-amber-400" />
              Host Lobby
            </button>
            <button
              type="button"
              onClick={() => setJoinOpen((v) => !v)}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-[#151a24]/95 hover:bg-[#1e2533] border border-white/12 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-sky-400" />
              Join by Code
            </button>
          </div>

          {/* Inline Join Code Form */}
          {joinOpen && (
            <form
              onSubmit={handleJoinSubmit}
              className="bg-[#111620]/95 border border-white/12 rounded p-4 flex flex-col gap-2.5"
            >
              <label htmlFor="join-room-code" className="text-xs text-slate-300 font-medium">
                Enter Friend's Room Code
              </label>
              <div className="flex gap-2">
                <input
                  id="join-room-code"
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  placeholder="e.g. K7X9M"
                  maxLength={8}
                  className="flex-1 bg-[#0b0e14] border border-white/15 rounded px-3 py-2 text-sm font-mono-num tracking-widest text-white uppercase focus:outline-none focus:border-amber-400"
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

          {/* Armory & Settings Row */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenArmory}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-[#151a24]/95 hover:bg-[#1e2533] border border-white/12 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4 text-amber-400" />
              Armory
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2.5 px-4 py-3.5 bg-[#151a24]/95 hover:bg-[#1e2533] border border-white/12 text-slate-100 text-sm font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              Settings
            </button>
          </div>
        </div>

        {/* Active Deployment Summary Card (Bottom-Right Corner, compact, single level) */}
        <div className="w-full max-w-xs bg-[#10141c]/92 border border-white/10 rounded overflow-hidden">
          {map && <MapThumbnailSvg map={map} className="w-full h-24" />}
          <div className="p-4 flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xl font-bold tracking-wide text-white uppercase">
                {map?.name}
              </span>
              <span className="text-xs text-slate-400">
                {map?.size} · {mode?.shortName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-white/10">
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                {activeLoadout.name}
              </span>
              <span className="font-mono-num text-amber-300">{primaryWeapon?.name}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint Line */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400 pointer-events-none">
        <span>
          WASD Move · Shift Sprint · Space Jump · Left Click Fire · Right Click ADS · R Reload · Q/E Equipment · 1/2 Swap · Tab Scoreboard
        </span>
        <span className="font-mono-num text-slate-500">100 Weapons · 25 Maps · 5 Modes</span>
      </div>
    </div>
  );
};
