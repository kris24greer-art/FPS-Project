import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  ChevronDown,
  Crosshair,
  MapPin,
  Pencil,
  Plus,
  Settings,
  Shield,
  Users,
  Volume2,
  VolumeX,
  X,
  Check,
  Keyboard,
  Swords,
} from 'lucide-react';
import { MAP_BY_ID, MAP_REGISTRY } from '../data/maps';
import { GAME_MODES, GAME_MODE_MAP, WEAPON_BY_ID } from '../data/weapons';
import { CAMPAIGN_MISSIONS } from '../data/campaign';
import { soundEngine } from '../game/audio';
import { getRankTitle, xpRequiredForLevel } from '../game/progression';
import type {
  CampaignSaveData,
  CareerProfile,
  ControllerLayout,
  GameModeId,
  LoadoutSlot,
} from '../types/game';
import { Insignia, MapThumbnailSvg } from './TitleEmblem';
import './deployment.css';

interface MainMenuProps {
  muted: boolean;
  onMute: () => void;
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
  muted,
  onMute,
  onQuickPlay,
  onOpenCampaign,
  onHostLobby,
  onJoinRoom,
  onOpenArmory,
  onOpenBarracks,
  onOpenSettings,
}) => {
  const [panel, setPanel] = useState<'map' | 'mode' | 'join' | 'controls' | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const map = MAP_BY_ID[selectedMapId] ?? MAP_REGISTRY[0];
  const mode = GAME_MODE_MAP[selectedModeId];
  const ix = MAP_REGISTRY.indexOf(map);
  const cycle = (step: number) =>
    onSelectMap(MAP_REGISTRY[(ix + step + MAP_REGISTRY.length) % MAP_REGISTRY.length].id);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  const completed = CAMPAIGN_MISSIONS.filter((m) => campaignProgress.missions[m.id]?.completed).length;
  const [code, setCode] = useState('');
  const xp = xpRequiredForLevel(profile.level);
  const rank = getRankTitle(profile.level);
  const number = (n: number) => String(n).padStart(2, '0');
  return (
    <main
      className="deploy"
      onClickCapture={(e) => {
        if ((e.target as Element).closest('button')?.closest('[data-tick]')) soundEngine.playUiClick();
      }}
    >
      <div className="front-art" />
      <div className="embers" aria-hidden>
        {Array.from({ length: 26 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 100) + '%',
              animationDelay: -i * 1.43 + 's',
              animationDuration: 6 + (i % 8) + 's',
            }}
          />
        ))}
      </div>
      <header>
        <Insignia />
        <nav>
          <button aria-current="page" onClick={() => setPanel('mode')}>
            Play
          </button>
          <button
            onClick={onOpenCampaign}
            title={completed + ' of ' + CAMPAIGN_MISSIONS.length + ' missions complete'}
          >
            Campaign
          </button>
          <button onClick={onOpenArmory}>Armory</button>
          <button onClick={onOpenBarracks}>Barracks</button>
        </nav>
        <div className="account">
          <button
            onClick={onOpenBarracks}
            title={rank + ' · ' + profile.xp + ' / ' + xp + ' XP'}
            className="level"
          >
            <Shield size={35} strokeWidth={1.4} />
            <strong>{profile.level}</strong>
          </button>
          <label>
            <input
              aria-label="Callsign"
              maxLength={16}
              value={callsign}
              onChange={(e) => onCallsignChange(e.target.value)}
              placeholder="Operator"
            />
            <Pencil size={11} />
            <progress max={xp} value={profile.xp} />
          </label>
          <button aria-label={muted ? 'Enable audio' : 'Mute audio'} onClick={onMute}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button aria-label="Settings" onClick={onOpenSettings}>
            <Settings />
          </button>
        </div>
      </header>
      <section className="stage">
        <div className="start">
          <div className="operation">
            <i /> Operation Wildfront
          </div>
          <h1>
            Vanguard
            <br />
            <span>Zero</span>
          </h1>
          <div className="queue">
            <button className="selector" data-tick onClick={() => setPanel('mode')}>
              <Swords />
              <span>
                <small>Game mode</small>
                {mode.name}
              </span>
              <ChevronDown />
            </button>
            <button className="launch" onClick={onQuickPlay}>
              <ChevronsRight strokeWidth={3} />
              Quick play <kbd>Enter</kbd>
            </button>
          </div>
        </div>
        <aside data-tick>
          <div className="location">
            <small>
              <MapPin size={15} />
              Selected map
            </small>
            <span>
              {number(ix + 1)} <b>/ {number(MAP_REGISTRY.length)}</b>
            </span>
          </div>
          <div className="postcard" key={map.id} title={map.description}>
            <button className="scene" onClick={() => setPanel('map')} aria-label="Browse maps">
              <MapThumbnailSvg map={map} className="mapshot" />
              <span>
                <strong>{map.name}</strong>
                <small>{map.location}</small>
              </span>
            </button>
            <div className="arrows">
              <button aria-label="Previous map" onClick={() => cycle(-1)}>
                <ChevronLeft />
              </button>
              <button aria-label="Next map" onClick={() => cycle(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
        </aside>
      </section>
      <footer>
        <button onClick={onHostLobby}>
          <Plus />
          Host lobby
        </button>
        <button data-tick onClick={() => setPanel('join')}>
          <Users />
          Join by code
        </button>
        <button className="kit" onClick={onOpenArmory}>
          <Crosshair />
          {WEAPON_BY_ID[activeLoadout.primaryId]?.name}
        </button>
        <button data-tick onClick={() => setPanel('controls')}>
          <Keyboard />
          Controls
        </button>
      </footer>
      <dialog
        ref={dialog}
        onClose={() => setPanel(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setPanel(null);
        }}
        aria-label={panel ?? 'Options'}
      >
        <section className={'picker ' + panel} data-tick>
          <div>
            <h2>
              {panel === 'map'
                ? 'Select map'
                : panel === 'mode'
                  ? 'Game mode'
                  : panel === 'join'
                    ? 'Join lobby'
                    : 'Field manual'}
            </h2>
            <button aria-label="Close" onClick={() => setPanel(null)}>
              <X />
            </button>
          </div>
          {panel === 'map' && (
            <article>
              {MAP_REGISTRY.map((m) => (
                <button
                  key={m.id}
                  title={m.description}
                  aria-pressed={m === map}
                  onClick={() => {
                    onSelectMap(m.id);
                    setPanel(null);
                  }}
                >
                  <MapThumbnailSvg map={m} className="mapshot" />
                  <span>
                    {m.name}
                    <small>
                      {m.size} · {m.recommendedPlayers}
                    </small>
                  </span>
                  {m === map && <Check />}
                </button>
              ))}
            </article>
          )}
          {panel === 'mode' &&
            GAME_MODES.map((m) => (
              <button
                key={m.id}
                aria-pressed={mode === m}
                onClick={() => {
                  onSelectMode(m.id);
                  setPanel(null);
                }}
              >
                <span>
                  {m.name}
                  <p>{m.description}</p>
                </span>
                {mode === m ? <Check /> : <ChevronRight />}
              </button>
            ))}
          {panel === 'join' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onJoinRoom(code);
              }}
            >
              <p>Enter your host’s room code.</p>
              <input
                required
                minLength={5}
                maxLength={5}
                aria-label="Room code"
                placeholder="CODE"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
              />
              <button className="launch">
                Join lobby <ArrowRight />
              </button>
            </form>
          )}
          {panel === 'controls' && (
            <>
              <p>
                Quick play starts a bot match. Host a lobby to change team sizes, score limits and match
                rules, or invite friends.
              </p>
              <p>
                Move with WASD. Left click to fire, right click to aim. Press 1 or 2 to swap weapons and Esc
                to pause.
              </p>
              <p>
                On Pinefall and Ember Shrine, approach a glowing supply case and hold Interact to collect a
                field kit for the match.
              </p>
              <button
                onClick={() => {
                  setPanel(null);
                  onOpenSettings();
                }}
              >
                Settings &amp; bindings <ArrowRight />
              </button>
            </>
          )}
        </section>
      </dialog>
    </main>
  );
};
