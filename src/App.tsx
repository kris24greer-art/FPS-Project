import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryView } from './components/ArmoryView';
import { BarracksView } from './components/BarracksView';
import { GameHUD } from './components/GameHUD';
import { LobbyView } from './components/LobbyView';
import { MainMenu } from './components/MainMenu';
import { SettingsModal } from './components/SettingsModal';
import { MAP_REGISTRY } from './data/maps';
import { DEFAULT_LOADOUTS } from './data/weapons';
import { soundEngine } from './game/audio';
import { CareerMatchEvent, MatchCareerDelta, VanguardFPSEngine } from './game/engine';
import { gamepadManager } from './game/gamepad';
import { multiplayerNet } from './game/network';
import { applyXpGain, canEnterPrestige, enterPrestige } from './game/progression';
import {
  AppScreen,
  BotDifficulty,
  CareerProfile,
  GameModeId,
  GameSettings,
  HealthPreset,
  HudSnapshot,
  LoadoutSlot,
  LobbyPlayer,
  MatchXpBreakdown,
  TeamId,
  TouchControlState,
} from './types/game';
import { loadAssetManifest } from './utils/assetManifest';
import {
  loadActiveLoadoutIndex,
  loadCallsign,
  loadCareerProfile,
  loadLoadouts,
  loadSettings,
  loadUnlockAllPrivate,
  saveActiveLoadoutIndex,
  saveCallsign,
  saveCareerProfile,
  saveLoadouts,
  saveSettings,
  saveUnlockAllPrivate,
} from './utils/storage';

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VanguardFPSEngine | null>(null);

  // Persisted player state
  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [loadouts, setLoadouts] = useState<LoadoutSlot[]>(() => loadLoadouts());
  const [activeLoadoutIndex, setActiveLoadoutIndex] = useState<number>(() => loadActiveLoadoutIndex());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const [unlockAllPrivate, setUnlockAllPrivate] = useState<boolean>(() => loadUnlockAllPrivate());

  // Navigation & Lobby state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('title');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<string>('canyon_killhouse');
  const [selectedModeId, setSelectedModeId] = useState<GameModeId>('tdm');
  const [customScoreLimit, setCustomScoreLimit] = useState<number | null>(null);
  const [customTimeLimitMin, setCustomTimeLimitMin] = useState<number | null>(null);
  const [healthPreset, setHealthPreset] = useState<HealthPreset>(100);
  const [headshotsOnly, setHeadshotsOnly] = useState<boolean>(false);
  const [botCount, setBotCount] = useState<number>(6);
  const [localTeam, setLocalTeam] = useState<TeamId>('alpha');
  const [isMuted, setIsMuted] = useState<boolean>(() => settings.muteAll);

  // Multiplayer room state
  const [roomCode, setRoomCode] = useState<string>('');
  const [isHost, setIsHost] = useState<boolean>(true);
  const [netStatus, setNetStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [netMessage, setNetMessage] = useState<string>('Ready');
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);

  // Live HUD state
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  // Refs for stable callbacks inside engine & listeners
  const profileRef = useRef<CareerProfile>(profile);
  profileRef.current = profile;

  const matchStartProgressRef = useRef<{ level: number; xp: number }>({
    level: profile.level,
    xp: profile.xp,
  });

  const botDifficulty: BotDifficulty = settings.botDifficulty ?? 'regular';

  const latestStateRef = useRef({
    screen,
    selectedMapId,
    selectedModeId,
    customScoreLimit,
    customTimeLimitMin,
    healthPreset,
    headshotsOnly,
    botCount,
    botDifficulty,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
  });
  latestStateRef.current = {
    screen,
    selectedMapId,
    selectedModeId,
    customScoreLimit,
    customTimeLimitMin,
    healthPreset,
    headshotsOnly,
    botCount,
    botDifficulty,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
  };

  // Load Colab asset manifest on mount (zero 404s when empty; activates assets automatically when present)
  useEffect(() => {
    void loadAssetManifest();
  }, []);

  // Unlock & resume Web Audio cleanly on any user gesture so menu music & gameplay SFX never stay suspended
  useEffect(() => {
    const ensureAudio = () => {
      soundEngine.unlock();
      soundEngine.setMenuMusicActive(latestStateRef.current.screen !== 'playing');
    };
    window.addEventListener('pointerdown', ensureAudio, { passive: true });
    window.addEventListener('keydown', ensureAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', ensureAudio);
      window.removeEventListener('keydown', ensureAudio);
    };
  }, []);

  // Toggle atmospheric menu music cleanly off during active match and back on in menus/pause/gameover
  useEffect(() => {
    soundEngine.setMenuMusicActive(screen !== 'playing');
  }, [screen]);

  // Sync document.body.dataset.state for accessibility & automation
  useEffect(() => {
    const bodyState =
      screen === 'playing'
        ? 'playing'
        : screen === 'paused'
        ? 'paused'
        : screen === 'gameover'
        ? 'gameover'
        : 'title';
    document.body.dataset.state = bodyState;
  }, [screen]);

  const deployMatch = useCallback(
    (override?: {
      mapId?: string;
      modeId?: GameModeId;
      botCount?: number;
      botDifficulty?: BotDifficulty;
      healthPreset?: HealthPreset;
      headshotsOnly?: boolean;
    }) => {
      const st = latestStateRef.current;
      const curProfile = profileRef.current;
      const mapId = override?.mapId ?? st.selectedMapId;
      const modeId = override?.modeId ?? st.selectedModeId;
      const bots = override?.botCount ?? st.botCount;
      const difficulty = override?.botDifficulty ?? st.botDifficulty;
      const hpPreset = override?.healthPreset ?? st.healthPreset;
      const hsOnly = override?.headshotsOnly ?? st.headshotsOnly;
      const activeLoadout = st.loadouts[st.activeLoadoutIndex] ?? st.loadouts[0];

      // Record match start rank/XP for post-match XP summary fill bar
      matchStartProgressRef.current = {
        level: curProfile.level,
        xp: curProfile.xp,
      };

      // Blur focused DOM button so Space/Enter don't re-trigger UI
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      soundEngine.unlock();
      soundEngine.setMenuMusicActive(false);

      document.body.dataset.state = 'playing';
      setScreen('playing');

      engineRef.current?.startMatch({
        mapId,
        modeId,
        botCount: bots,
        botDifficulty: difficulty,
        customScoreLimit: st.customScoreLimit ?? undefined,
        customTimeLimitSec: st.customTimeLimitMin ? st.customTimeLimitMin * 60 : undefined,
        healthPreset: hpPreset,
        headshotsOnly: hsOnly,
        localTeam: st.localTeam,
        localName: st.callsign || 'OPERATOR',
        loadout: activeLoadout,
        localLevel: curProfile.level,
        localPrestige: curProfile.prestige,
      });
    },
    [],
  );

  // Mount Three.js FPS Engine ONCE (never torn down by React HUD updates)
  useEffect(() => {
    const mount = canvasContainerRef.current;
    if (!mount) return;

    soundEngine.updateSettings(settings);
    const activeLoadout = loadouts[activeLoadoutIndex] ?? loadouts[0];

    const handleCareerEvent = (ev: CareerMatchEvent) => {
      if (ev.xp <= 0) return;
      const current = profileRef.current;
      const result = applyXpGain(current, ev.xp);
      profileRef.current = result.profile;
      saveCareerProfile(result.profile);
      setProfile(result.profile);

      if (result.levelsGained.length > 0) {
        soundEngine.playLevelUpStinger();
        soundEngine.playAnnouncerCallout('level_up');
        engineRef.current?.notifyLevelUp(result.profile.level, result.profile.prestige);
      }
    };

    const handleMatchSummary = (summary: MatchCareerDelta) => {
      const current = profileRef.current;
      const xpResult = applyXpGain(current, summary.matchBonusXp);
      const nextWeaponKills: Record<string, number> = { ...xpResult.profile.stats.weaponKills };
      for (const [weaponId, count] of Object.entries(summary.weaponKills)) {
        if (count > 0) {
          nextWeaponKills[weaponId] = (nextWeaponKills[weaponId] ?? 0) + count;
        }
      }

      const mergedProfile: CareerProfile = {
        ...xpResult.profile,
        stats: {
          kills: xpResult.profile.stats.kills + summary.kills,
          deaths: xpResult.profile.stats.deaths + summary.deaths,
          assists: xpResult.profile.stats.assists + summary.assists,
          headshots: xpResult.profile.stats.headshots + summary.headshots,
          wins: xpResult.profile.stats.wins + (summary.won ? 1 : 0),
          losses: xpResult.profile.stats.losses + (!summary.won && !summary.draw ? 1 : 0),
          matchesPlayed: xpResult.profile.stats.matchesPlayed + 1,
          shotsFired: xpResult.profile.stats.shotsFired + summary.shotsFired,
          shotsHit: xpResult.profile.stats.shotsHit + summary.shotsHit,
          timePlayedSec: xpResult.profile.stats.timePlayedSec + summary.timePlayedSec,
          weaponKills: nextWeaponKills,
          plants: xpResult.profile.stats.plants + summary.plants,
          defuses: xpResult.profile.stats.defuses + summary.defuses,
          captures: xpResult.profile.stats.captures + summary.captures,
          multiKills: xpResult.profile.stats.multiKills + summary.multiKills,
        },
      };

      profileRef.current = mergedProfile;
      saveCareerProfile(mergedProfile);
      setProfile(mergedProfile);
      engineRef.current?.setLocalCareerMeta(mergedProfile.level, mergedProfile.prestige);

      if (xpResult.levelsGained.length > 0) {
        soundEngine.playLevelUpStinger();
        soundEngine.playAnnouncerCallout('level_up');
      }

      const start = matchStartProgressRef.current;
      const breakdown: MatchXpBreakdown = {
        totalXpEarned: summary.totalXpEarnedInMatch,
        startLevel: start.level,
        startXp: start.xp,
        endLevel: mergedProfile.level,
        endXp: mergedProfile.xp,
        leveledUp: mergedProfile.level > start.level,
        items: summary.xpItems,
      };
      engineRef.current?.setMatchXpSummary(breakdown);
    };

    const engine = new VanguardFPSEngine(mount, 'canyon_killhouse', activeLoadout, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPauseRequested: () => {
        if (latestStateRef.current.screen === 'playing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        }
      },
      onCareerEvent: handleCareerEvent,
      onMatchSummary: handleMatchSummary,
      onMatchOver: (finalSnap) => {
        setHud(finalSnap);
        setScreen('gameover');
      },
    });
    engine.setLocalCareerMeta(profileRef.current.level, profileRef.current.prestige);
    engineRef.current = engine;

    // Bind WebRTC PeerJS network callbacks
    multiplayerNet.setCallbacks({
      onStatusChange: (status, msg) => {
        setNetStatus(status);
        if (msg) setNetMessage(msg);
      },
      onLobbySync: (sync) => {
        const prevMapId = latestStateRef.current.selectedMapId;
        setRoomCode(sync.roomCode);
        setSelectedMapId(sync.mapId);
        setSelectedModeId(sync.modeId);
        setBotCount(sync.botCount);
        if (sync.healthPreset) setHealthPreset(sync.healthPreset);
        if (sync.headshotsOnly !== undefined) setHeadshotsOnly(sync.headshotsOnly);
        if (sync.customScoreLimit !== undefined) setCustomScoreLimit(sync.customScoreLimit);
        if (sync.customTimeLimitMin !== undefined) setCustomTimeLimitMin(sync.customTimeLimitMin);
        if (sync.botDifficulty) {
          setSettings((prev) => {
            const next = { ...prev, botDifficulty: sync.botDifficulty! };
            engineRef.current?.applySettings(next);
            return next;
          });
        }
        setLobbyPlayers(sync.players);
        const me = sync.players.find((p) => p.id === multiplayerNet.getLocalId());
        if (me) setLocalTeam(me.team);
        if (sync.mapId !== prevMapId) {
          engineRef.current?.loadMap(sync.mapId);
        }
      },
      onStartMatch: (cfg) => {
        if (cfg.customScoreLimit !== undefined) setCustomScoreLimit(cfg.customScoreLimit);
        if (cfg.customTimeLimitMin !== undefined) setCustomTimeLimitMin(cfg.customTimeLimitMin);
        deployMatch({
          mapId: cfg.mapId,
          modeId: cfg.modeId,
          botCount: cfg.botCount,
          botDifficulty: cfg.botDifficulty,
          healthPreset: cfg.healthPreset,
          headshotsOnly: cfg.headshotsOnly,
        });
      },
      onRemoteState: (snap) => engineRef.current?.handleRemoteSnapshot(snap),
      onHitEvent: (ev) => engineRef.current?.handleRemoteHitEvent(ev),
    });

    // Check URL params (?autostart=1 or ?room=XXXXX / ?join=XXXXX)
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart');
    const urlRoom = params.get('room') || params.get('join');
    if (autostart === '1') {
      deployMatch();
    } else if (urlRoom && urlRoom.trim().length >= 4) {
      setIsHost(false);
      setRoomCode(urlRoom.trim().toUpperCase());
      setScreen('lobby');
      multiplayerNet.joinRoom(urlRoom.trim(), callsign, activeLoadout.primaryId);
    }

    return () => {
      multiplayerNet.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enter / Space on Title triggers Quick Play (unless typing in an input or Settings is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (latestStateRef.current.screen !== 'title' || settingsOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        deployMatch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deployMatch, settingsOpen]);

  // Handlers
  const handleCallsignChange = (next: string) => {
    setCallsign(next);
    saveCallsign(next);
  };

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    setIsMuted(next.muteAll);
    soundEngine.setMuted(next.muteAll);
    soundEngine.updateSettings(next);
    engineRef.current?.applySettings(next);

    if (next.showPrestigeBadge !== profileRef.current.showPrestigeBadge) {
      const updatedProfile: CareerProfile = {
        ...profileRef.current,
        showPrestigeBadge: next.showPrestigeBadge,
      };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      saveCareerProfile(updatedProfile);
    }
  };

  const handleToggleShowPrestige = (show: boolean) => {
    const updatedProfile: CareerProfile = {
      ...profileRef.current,
      showPrestigeBadge: show,
    };
    profileRef.current = updatedProfile;
    setProfile(updatedProfile);
    saveCareerProfile(updatedProfile);

    if (settings.showPrestigeBadge !== show) {
      const nextSettings: GameSettings = { ...settings, showPrestigeBadge: show };
      setSettings(nextSettings);
      saveSettings(nextSettings);
      engineRef.current?.applySettings(nextSettings);
    }
  };

  const handleEnterPrestige = () => {
    if (!canEnterPrestige(profileRef.current)) return;
    const nextProfile = enterPrestige(profileRef.current);
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    saveCareerProfile(nextProfile);
    engineRef.current?.setLocalCareerMeta(nextProfile.level, nextProfile.prestige);
    soundEngine.unlock();
    soundEngine.playPrestigeFanfare();
    soundEngine.playAnnouncerCallout('prestige');
  };

  const handleToggleUnlockAllPrivate = (next: boolean) => {
    setUnlockAllPrivate(next);
    saveUnlockAllPrivate(next);
  };

  const handleUpdateLoadout = (idx: number, updated: LoadoutSlot) => {
    const next = loadouts.map((l, i) => (i === idx ? updated : l));
    setLoadouts(next);
    saveLoadouts(next);
    if (idx === activeLoadoutIndex) {
      engineRef.current?.switchLoadout(updated);
    }
  };

  const handleSelectLoadoutIndex = (idx: number) => {
    setActiveLoadoutIndex(idx);
    saveActiveLoadoutIndex(idx);
    const chosen = loadouts[idx];
    if (chosen) engineRef.current?.switchLoadout(chosen);
  };

  const handleAddLoadoutSlot = () => {
    const base = DEFAULT_LOADOUTS[loadouts.length % DEFAULT_LOADOUTS.length];
    const nextSlot: LoadoutSlot = {
      ...base,
      id: `slot-${Date.now()}`,
      name: `Custom Class ${loadouts.length + 1}`,
    };
    const next = [...loadouts, nextSlot];
    setLoadouts(next);
    saveLoadouts(next);
    handleSelectLoadoutIndex(next.length - 1);
  };

  const handleHostLobby = () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setIsHost(true);
    const active = loadouts[activeLoadoutIndex] ?? loadouts[0];
    const code = multiplayerNet.hostRoom(
      callsign || 'OPERATOR',
      active.primaryId,
      selectedMapId,
      selectedModeId,
      botCount,
      botDifficulty,
      healthPreset,
      headshotsOnly,
    );
    setRoomCode(code);
    setScreen('lobby');
  };

  const handleJoinRoom = (code: string) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setIsHost(false);
    setRoomCode(code);
    setScreen('lobby');
    const active = loadouts[activeLoadoutIndex] ?? loadouts[0];
    multiplayerNet.joinRoom(code, callsign || 'OPERATOR', active.primaryId);
  };

  const handleSelectMap = (mapId: string) => {
    setSelectedMapId(mapId);
    engineRef.current?.loadMap(mapId);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ mapId });
  };

  const handleSelectMode = (modeId: GameModeId) => {
    setSelectedModeId(modeId);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ modeId });
  };

  const handleHealthPresetChange = (preset: HealthPreset) => {
    setHealthPreset(preset);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ healthPreset: preset });
  };

  const handleHeadshotsOnlyChange = (next: boolean) => {
    setHeadshotsOnly(next);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ headshotsOnly: next });
  };

  const handleBotCountChange = (count: number) => {
    setBotCount(count);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ botCount: count });
  };

  const handleBotDifficultyChange = (difficulty: BotDifficulty) => {
    const nextSettings: GameSettings = { ...settings, botDifficulty: difficulty };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    engineRef.current?.applySettings(nextSettings);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ botDifficulty: difficulty });
  };

  const handleNextMap = useCallback(() => {
    const currentId = latestStateRef.current.selectedMapId;
    const idx = MAP_REGISTRY.findIndex((m) => m.id === currentId);
    const nextMap = MAP_REGISTRY[(idx >= 0 ? idx + 1 : 1) % MAP_REGISTRY.length];
    if (!nextMap) return;
    setSelectedMapId(nextMap.id);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ mapId: nextMap.id });
    deployMatch({ mapId: nextMap.id });
  }, [deployMatch, isHost]);

  const handleTouchInput = useCallback((patch: Partial<TouchControlState>) => {
    engineRef.current?.setTouchInput(patch);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLookDelta(dx, dy);
  }, []);

  const handleTouchAction = useCallback(
    (action: 'jump' | 'crouch' | 'reload' | 'swap' | 'killstreak' | 'inspect' | 'melee' | 'lethal' | 'tactical') => {
      engineRef.current?.triggerTouchAction(action);
    },
    [],
  );

  const handleSwitchTeam = (team: TeamId) => {
    setLocalTeam(team);
    multiplayerNet.requestTeamSwitch(team);
  };

  const handleStartFromLobby = () => {
    soundEngine.playUiClick();
    if (isHost) {
      multiplayerNet.triggerHostMatchStart();
    }
    deployMatch();
  };

  const handleLeaveLobby = () => {
    soundEngine.playUiClick();
    multiplayerNet.disconnect();
    setRoomCode('');
    setScreen('title');
  };

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setScreen('playing');
    engineRef.current?.requestPointerLock();
  }, []);

  // Allow controller Start/Menu or A/Cross to resume cleanly while paused
  useEffect(() => {
    if (screen !== 'paused' || settingsOpen) return;
    let rafId = 0;
    const armedAt = performance.now() + 260;
    const pollPause = () => {
      const gp = gamepadManager.poll(settings);
      if (gp.connected && performance.now() >= armedAt && (gp.pausePressed || gp.jumpPressed)) {
        handleResume();
        return;
      }
      rafId = requestAnimationFrame(pollPause);
    };
    rafId = requestAnimationFrame(pollPause);
    return () => cancelAnimationFrame(rafId);
  }, [screen, settingsOpen, settings, handleResume]);

  const handleExitToMenu = () => {
    engineRef.current?.setTourMode();
    multiplayerNet.disconnect();
    setHud(null);
    setScreen('title');
  };

  const handleOpenBarracksFromMatch = () => {
    soundEngine.playUiClick();
    engineRef.current?.setTourMode();
    multiplayerNet.disconnect();
    setHud(null);
    setPreviousScreen('title');
    setScreen('barracks');
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
    const nextSettings: GameSettings = { ...settings, muteAll: next };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    soundEngine.updateSettings(nextSettings);
  };

  const activeLoadout = loadouts[activeLoadoutIndex] ?? loadouts[0];
  const showPrestigeBadge = settings.showPrestigeBadge && profile.showPrestigeBadge;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0d10]">
      {/* Dedicated isolated WebGL canvas mount — never re-mounted by HUD updates */}
      <div
        ref={canvasContainerRef}
        data-testid="fps-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE / MAIN MENU */}
      {screen === 'title' && (
        <MainMenu
          callsign={callsign}
          onCallsignChange={handleCallsignChange}
          selectedMapId={selectedMapId}
          selectedModeId={selectedModeId}
          onSelectMap={handleSelectMap}
          onSelectMode={handleSelectMode}
          activeLoadout={activeLoadout}
          profile={profile}
          controllerLayout={settings.controllerLayout}
          unlockAllPrivate={false}
          onQuickPlay={() => {
            soundEngine.playUiClick();
            deployMatch();
          }}
          onHostLobby={handleHostLobby}
          onJoinRoom={handleJoinRoom}
          onOpenArmory={() => {
            soundEngine.playUiClick();
            setPreviousScreen('title');
            setScreen('armory');
          }}
          onOpenBarracks={() => {
            soundEngine.playUiClick();
            setPreviousScreen('title');
            setScreen('barracks');
          }}
          onOpenSettings={() => {
            soundEngine.playUiClick();
            setSettingsOpen(true);
          }}
        />
      )}

      {/* MULTIPLAYER LOBBY */}
      {screen === 'lobby' && (
        <LobbyView
          roomCode={roomCode}
          isHost={isHost}
          netStatus={netStatus}
          netMessage={netMessage}
          players={
            lobbyPlayers.length > 0
              ? lobbyPlayers
              : [
                  {
                    id: multiplayerNet.getLocalId(),
                    name: callsign || 'OPERATOR',
                    team: localTeam,
                    isHost,
                    isBot: false,
                    ping: 0,
                    ready: true,
                    weaponId: activeLoadout.primaryId,
                    kills: 0,
                    deaths: 0,
                    assists: 0,
                    score: 0,
                    alive: true,
                    prestige: profile.prestige,
                    level: profile.level,
                  },
                ]
          }
          localId={multiplayerNet.getLocalId()}
          localTeam={localTeam}
          selectedMapId={selectedMapId}
          selectedModeId={selectedModeId}
          customScoreLimit={customScoreLimit}
          customTimeLimitMin={customTimeLimitMin}
          healthPreset={healthPreset}
          headshotsOnly={headshotsOnly}
          botCount={botCount}
          botDifficulty={botDifficulty}
          profile={profile}
          showPrestigeBadge={showPrestigeBadge}
          unlockAllPrivate={unlockAllPrivate}
          onToggleUnlockAllPrivate={handleToggleUnlockAllPrivate}
          onSelectMap={handleSelectMap}
          onSelectMode={handleSelectMode}
          onCustomScoreLimitChange={setCustomScoreLimit}
          onCustomTimeLimitMinChange={setCustomTimeLimitMin}
          onHealthPresetChange={handleHealthPresetChange}
          onHeadshotsOnlyChange={handleHeadshotsOnlyChange}
          onBotCountChange={handleBotCountChange}
          onBotDifficultyChange={handleBotDifficultyChange}
          onSwitchTeam={handleSwitchTeam}
          onStartMatch={handleStartFromLobby}
          onOpenArmory={() => {
            soundEngine.playUiClick();
            setPreviousScreen('lobby');
            setScreen('armory');
          }}
          onLeaveLobby={handleLeaveLobby}
        />
      )}

      {/* CREATE-A-CLASS ARMORY & GUNSMITH (Quick Play locks guns to player progression; Private Lobby lets all guns in) */}
      {screen === 'armory' && (
        <ArmoryView
          loadouts={loadouts}
          activeIndex={activeLoadoutIndex}
          profile={profile}
          unlockAllPrivate={previousScreen === 'lobby' ? unlockAllPrivate : false}
          onSelectIndex={handleSelectLoadoutIndex}
          onUpdateLoadout={handleUpdateLoadout}
          onAddLoadoutSlot={handleAddLoadoutSlot}
          onBack={() => {
            soundEngine.playUiClick();
            setScreen(previousScreen);
          }}
        />
      )}

      {/* BARRACKS & PRESTIGE */}
      {screen === 'barracks' && (
        <BarracksView
          callsign={callsign || 'OPERATOR'}
          profile={profile}
          onEnterPrestige={handleEnterPrestige}
          onToggleShowPrestige={handleToggleShowPrestige}
          onBack={() => {
            soundEngine.playUiClick();
            setScreen(previousScreen);
          }}
        />
      )}

      {/* LIVE IN-GAME HUD, PAUSE & GAMEOVER MODALS */}
      {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && hud && (
        <GameHUD
          hud={hud}
          isPaused={screen === 'paused'}
          isMuted={isMuted}
          settings={settings}
          profile={profile}
          callsign={callsign || 'OPERATOR'}
          loadouts={loadouts}
          activeLoadoutIndex={activeLoadoutIndex}
          onToggleMute={handleToggleMute}
          onPause={() => {
            engineRef.current?.setPaused(true);
            setScreen('paused');
          }}
          onResume={handleResume}
          onRestart={() => deployMatch()}
          onNextMap={handleNextMap}
          onOpenSettings={() => {
            soundEngine.playUiClick();
            setSettingsOpen(true);
          }}
          onOpenBarracks={handleOpenBarracksFromMatch}
          onSwitchLoadout={handleSelectLoadoutIndex}
          onExitToMenu={handleExitToMenu}
          onRequestLock={() => engineRef.current?.requestPointerLock()}
          onTriggerKillstreak={() => {
            engineRef.current?.triggerKillstreak();
          }}
          onInspectWeapon={() => {
            engineRef.current?.startWeaponInspect();
          }}
          onTouchInput={handleTouchInput}
          onTouchLook={handleTouchLook}
          onTouchAction={handleTouchAction}
        />
      )}

      {/* NATIVE TOP-LAYER SETTINGS DIALOG (accessible from Main Menu OR in-match Pause) */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
