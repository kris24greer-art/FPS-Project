import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { DEFAULT_OPERATOR_ID } from './assets/visualRegistry';

// Code-split secondary menus and the Sight Alignment Sandbox editor out of the initial boot bundle
const ArmoryView = lazy(() =>
  import('./components/ArmoryView').then((m) => ({ default: m.ArmoryView })),
);
const BarracksView = lazy(() =>
  import('./components/BarracksView').then((m) => ({ default: m.BarracksView })),
);
const CampaignView = lazy(() =>
  import('./components/CampaignView').then((m) => ({ default: m.CampaignView })),
);
const GunDebugPanel = lazy(() =>
  import('./components/GunDebugPanel').then((m) => ({ default: m.GunDebugPanel })),
);
const LobbyView = lazy(() =>
  import('./components/LobbyView').then((m) => ({ default: m.LobbyView })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
import { CAMPAIGN_MISSIONS, CAMPAIGN_MISSION_BY_ID } from './data/campaign';
import { MAP_REGISTRY } from './data/maps';
import { DEFAULT_LOADOUTS } from './data/weapons';
import { soundEngine } from './game/audio';
import {
  CampaignCompleteResult,
  CareerMatchEvent,
  MatchCareerDelta,
  VanguardFPSEngine,
} from './game/engine';
import { gamepadManager } from './game/gamepad';
import { multiplayerNet } from './game/network';
import {
  applyXpGain,
  canEnterPrestige,
  enforceProgressionLoadout,
  enterPrestige,
} from './game/progression';
import { clampBotTeamAllocation } from './game/rules';
import {
  AppScreen,
  BotDifficulty,
  CampaignMissionDef,
  CampaignSaveData,
  CareerProfile,
  GameModeId,
  GameSettings,
  HealthPreset,
  HudSnapshot,
  LoadoutSlot,
  LobbyPlayer,
  MatchXpBreakdown,
  OpticId,
  TeamId,
  TouchControlState,
} from './types/game';
import { loadAssetManifest } from './utils/assetManifest';
import {
  loadActiveLoadoutIndex,
  loadCallsign,
  loadCampaignProgress,
  loadCareerProfile,
  loadLoadouts,
  loadSettings,
  loadUnlockAllPrivate,
  recordCampaignMissionComplete,
  saveActiveLoadoutIndex,
  saveCallsign,
  saveCampaignProgress,
  saveCareerProfile,
  saveLoadouts,
  saveSettings,
  saveUnlockAllPrivate,
} from './utils/storage';

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VanguardFPSEngine | null>(null);
  const isGunDebugMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === 'gun';

  // Persisted player state
  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [loadouts, setLoadouts] = useState<LoadoutSlot[]>(() => loadLoadouts());
  const [activeLoadoutIndex, setActiveLoadoutIndex] = useState<number>(() => loadActiveLoadoutIndex());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const [unlockAllPrivate, setUnlockAllPrivate] = useState<boolean>(() => loadUnlockAllPrivate());
  const [campaignProgress, setCampaignProgress] = useState<CampaignSaveData>(() =>
    loadCampaignProgress(),
  );

  // Navigation & Lobby state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('title');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sightEditorOpen, setSightEditorOpen] = useState<boolean>(() => isGunDebugMode);
  const [sightEditorReturnScreen, setSightEditorReturnScreen] = useState<AppScreen | null>(null);
  const [sightEditorSeed, setSightEditorSeed] = useState<{ weaponId?: string; opticId?: OpticId }>({});
  const [selectedMapId, setSelectedMapId] = useState<string>('pinefall');
  const [selectedModeId, setSelectedModeId] = useState<GameModeId>('tdm');
  const [customScoreLimit, setCustomScoreLimit] = useState<number | null>(null);
  const [customTimeLimitMin, setCustomTimeLimitMin] = useState<number | null>(null);
  const [healthPreset, setHealthPreset] = useState<HealthPreset>(100);
  const [headshotsOnly, setHeadshotsOnly] = useState<boolean>(false);
  const [friendlyBotCount, setFriendlyBotCount] = useState<number>(2);
  const [enemyBotCount, setEnemyBotCount] = useState<number>(4);
  const [lockPartySameTeam, setLockPartySameTeam] = useState<boolean>(true);
  const [localTeam, setLocalTeam] = useState<TeamId>('alpha');
  const [isMuted, setIsMuted] = useState<boolean>(() => settings.muteAll);

  // Story Campaign active session state
  const [activeCampaignMissionId, setActiveCampaignMissionId] = useState<string>(
    CAMPAIGN_MISSIONS[0].id,
  );
  const [campaignUseCustomLoadout, setCampaignUseCustomLoadout] = useState<boolean>(false);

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

  const campaignProgressRef = useRef<CampaignSaveData>(campaignProgress);
  campaignProgressRef.current = campaignProgress;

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
    friendlyBotCount,
    enemyBotCount,
    lockPartySameTeam,
    botDifficulty,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
    unlockAllPrivate,
    activeCampaignMissionId,
    campaignUseCustomLoadout,
  });
  latestStateRef.current = {
    screen,
    selectedMapId,
    selectedModeId,
    customScoreLimit,
    customTimeLimitMin,
    healthPreset,
    headshotsOnly,
    friendlyBotCount,
    enemyBotCount,
    lockPartySameTeam,
    botDifficulty,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
    unlockAllPrivate,
    activeCampaignMissionId,
    campaignUseCustomLoadout,
  };

  // Load Colab asset manifest on mount (zero 404s when empty; activates assets automatically when present)
  useEffect(() => {
    void loadAssetManifest();
  }, []);

  // Unlock & resume Web Audio cleanly on any tap/click/key gesture so AudioContext never throws or stays suspended
  useEffect(() => {
    const ensureAudio = () => {
      soundEngine.unlock();
      soundEngine.setMenuMusicActive(latestStateRef.current.screen !== 'playing');
    };
    window.addEventListener('pointerdown', ensureAudio, { passive: true });
    window.addEventListener('touchstart', ensureAudio, { passive: true });
    window.addEventListener('click', ensureAudio, { passive: true });
    window.addEventListener('keydown', ensureAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', ensureAudio);
      window.removeEventListener('touchstart', ensureAudio);
      window.removeEventListener('click', ensureAudio);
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
      friendlyBotCount?: number;
      enemyBotCount?: number;
      botDifficulty?: BotDifficulty;
      healthPreset?: HealthPreset;
      headshotsOnly?: boolean;
      fromPrivateLobby?: boolean;
    }) => {
      const st = latestStateRef.current;
      const curProfile = profileRef.current;
      const mapId = override?.mapId ?? st.selectedMapId;
      const modeId = override?.modeId ?? st.selectedModeId;
      const alloc = clampBotTeamAllocation(
        override?.friendlyBotCount ?? st.friendlyBotCount,
        override?.enemyBotCount ?? st.enemyBotCount,
        'enemy',
      );
      const difficulty = override?.botDifficulty ?? st.botDifficulty;
      const hpPreset = override?.healthPreset ?? st.healthPreset;
      const hsOnly = override?.headshotsOnly ?? st.headshotsOnly;
      const rawLoadout = st.loadouts[st.activeLoadoutIndex] ?? st.loadouts[0];
      const allowUnlockAll = Boolean(override?.fromPrivateLobby && st.unlockAllPrivate);
      const safeLoadout = enforceProgressionLoadout(rawLoadout, curProfile, allowUnlockAll);

      matchStartProgressRef.current = {
        level: curProfile.level,
        xp: curProfile.xp,
      };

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
        botCount: alloc.totalBots,
        friendlyBotCount: alloc.friendlyBots,
        enemyBotCount: alloc.enemyBots,
        botDifficulty: difficulty,
        customScoreLimit: st.customScoreLimit ?? undefined,
        customTimeLimitSec: st.customTimeLimitMin ? st.customTimeLimitMin * 60 : undefined,
        healthPreset: hpPreset,
        headshotsOnly: hsOnly,
        localTeam: st.localTeam,
        localName: st.callsign || 'OPERATOR',
        loadout: safeLoadout,
        localLevel: curProfile.level,
        localPrestige: curProfile.prestige,
      });
    },
    [],
  );

  const deployCampaignMission = useCallback(
    (mission: CampaignMissionDef, useCustom: boolean) => {
      const st = latestStateRef.current;
      const curProfile = profileRef.current;
      const rawLoadout = st.loadouts[st.activeLoadoutIndex] ?? st.loadouts[0];
      const safeLoadout = enforceProgressionLoadout(rawLoadout, curProfile, false);

      setActiveCampaignMissionId(mission.id);
      setCampaignUseCustomLoadout(useCustom);
      setSelectedMapId(mission.mapId);

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      soundEngine.unlock();
      soundEngine.setMenuMusicActive(false);

      document.body.dataset.state = 'playing';
      setScreen('playing');

      engineRef.current?.startCampaignMission({
        mission,
        loadout: safeLoadout,
        useCustomLoadout: useCustom,
        localName: st.callsign || 'OPERATOR',
        localLevel: curProfile.level,
        localPrestige: curProfile.prestige,
      });
    },
    [],
  );

  const handleResume = useCallback((lockPointer = true) => {
    soundEngine.unlock();
    engineRef.current?.setPaused(false);
    setScreen('playing');
    if (lockPointer) {
      engineRef.current?.requestPointerLock();
    }
  }, []);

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

    const handleCampaignComplete = (res: CampaignCompleteResult) => {
      const nextCampaign = recordCampaignMissionComplete(
        campaignProgressRef.current,
        res.mission.id,
        res.mission.number,
        res.stars,
        res.clearTimeSec,
      );
      campaignProgressRef.current = nextCampaign;
      setCampaignProgress(nextCampaign);

      const current = profileRef.current;
      const xpResult = applyXpGain(current, res.xpAwarded);
      const nextWeaponKills: Record<string, number> = { ...xpResult.profile.stats.weaponKills };
      for (const [weaponId, count] of Object.entries(res.weaponKills)) {
        if (count > 0) {
          nextWeaponKills[weaponId] = (nextWeaponKills[weaponId] ?? 0) + count;
        }
      }

      const mergedProfile: CareerProfile = {
        ...xpResult.profile,
        stats: {
          ...xpResult.profile.stats,
          kills: xpResult.profile.stats.kills + res.kills,
          headshots: xpResult.profile.stats.headshots + res.headshots,
          shotsFired: xpResult.profile.stats.shotsFired + res.shotsFired,
          shotsHit: xpResult.profile.stats.shotsHit + res.shotsHit,
          timePlayedSec: xpResult.profile.stats.timePlayedSec + Math.round(res.clearTimeSec),
          wins: xpResult.profile.stats.wins + 1,
          matchesPlayed: xpResult.profile.stats.matchesPlayed + 1,
          weaponKills: nextWeaponKills,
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
    };

    const engine = new VanguardFPSEngine(mount, 'pinefall', activeLoadout, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPauseRequested: () => {
        if (latestStateRef.current.screen === 'playing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        }
      },
      onResumeRequested: () => {
        if (latestStateRef.current.screen === 'paused') {
          handleResume();
        }
      },
      onCareerEvent: handleCareerEvent,
      onMatchSummary: handleMatchSummary,
      onCampaignComplete: handleCampaignComplete,
      onMatchOver: (finalSnap) => {
        setHud(finalSnap);
        setScreen('gameover');
      },
    });
    engine.setLocalCareerMeta(profileRef.current.level, profileRef.current.prestige);
    engineRef.current = engine;

    // Only does something inside the Playlot site, where play sessions are recorded
    const link = (window as unknown as { PlaylotLink?: { place(read: () => string, view: () => HTMLCanvasElement): void } }).PlaylotLink;
    link?.place(
      () => {
        const now = latestStateRef.current.screen;
        const inMatch = now === 'playing' || now === 'paused' || now === 'gameover';
        const names: Record<string, string> = { title: 'Title menu', campaign: 'Campaign mission list', lobby: 'Match lobby', armory: 'Armory', barracks: 'Barracks' };
        return inMatch ? `${now === 'playing' ? '' : now === 'paused' ? 'Paused, ' : 'Match over, '}${engine.describePlace()}` : names[now] ?? now;
      },
      () => engine.canvas,
    );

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
        const alloc = clampBotTeamAllocation(
          sync.friendlyBotCount ?? Math.floor(Math.max(0, sync.botCount - 1) / 2),
          sync.enemyBotCount ?? Math.max(1, sync.botCount - Math.floor(Math.max(0, sync.botCount - 1) / 2)),
          'enemy',
        );
        setFriendlyBotCount(alloc.friendlyBots);
        setEnemyBotCount(alloc.enemyBots);
        if (sync.lockPartySameTeam !== undefined) setLockPartySameTeam(sync.lockPartySameTeam);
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
          friendlyBotCount: cfg.friendlyBotCount,
          enemyBotCount: cfg.enemyBotCount,
          botDifficulty: cfg.botDifficulty,
          healthPreset: cfg.healthPreset,
          headshotsOnly: cfg.headshotsOnly,
          fromPrivateLobby: true,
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
      multiplayerNet.joinRoom(
        urlRoom.trim(),
        callsign,
        activeLoadout.primaryId,
        activeLoadout.operatorId ?? DEFAULT_OPERATOR_ID,
      );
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
      if (document.querySelector('dialog[open]') || tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        deployMatch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deployMatch, settingsOpen]);

  // Escape / P while paused cleanly resumes without trapping pointer lock
  useEffect(() => {
    if (screen !== 'paused' || settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        handleResume(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, settingsOpen, handleResume]);

  // Open Sight Alignment Editor from Settings, Pause, or Armory (launches silent sandbox outside matches)
  const handleOpenSightAlignment = useCallback(
    (requestedWeaponId?: string, requestedOpticId?: OpticId) => {
      const currentScreen = latestStateRef.current.screen;
      setSettingsOpen(false);
      setSightEditorReturnScreen(currentScreen);

      const currentLoadout =
        latestStateRef.current.loadouts[latestStateRef.current.activeLoadoutIndex] ??
        latestStateRef.current.loadouts[0];
      const engineSelection = engineRef.current?.getDebugGunSelection();
      const targetWeaponId =
        requestedWeaponId ??
        (currentScreen === 'playing' || currentScreen === 'paused'
          ? engineSelection?.weaponId
          : currentLoadout?.primaryId) ??
        'ar_vx4';
      const targetOpticId: OpticId =
        requestedOpticId ??
        (currentScreen === 'playing' || currentScreen === 'paused'
          ? engineSelection?.opticId
          : currentLoadout?.primaryAttachments?.optic) ??
        'iron';

      setSightEditorSeed({ weaponId: targetWeaponId, opticId: targetOpticId });
      setSightEditorOpen(true);

      if (currentScreen === 'playing' || currentScreen === 'paused') {
        engineRef.current?.setPaused(false);
        engineRef.current?.exitPointerLock();
        setScreen('playing');
        engineRef.current?.setDebugGunWeapon(targetWeaponId, targetOpticId);
      } else {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        soundEngine.setMenuMusicActive(false);
        document.body.dataset.state = 'playing';
        setScreen('playing');
        engineRef.current?.startSightSandbox({
          mapId: 'ironbox',
          loadout: currentLoadout,
          localName: latestStateRef.current.callsign || 'OPERATOR',
          weaponId: targetWeaponId,
          opticId: targetOpticId,
        });
        engineRef.current?.setDebugGunWeapon(targetWeaponId, targetOpticId);
      }
    },
    [],
  );

  const handleCloseSightAlignment = useCallback(() => {
    setSightEditorOpen(false);
    engineRef.current?.setDebugGunAdsLock(null);
    engineRef.current?.setDebugFreezeSway(false);

    const returnTo = sightEditorReturnScreen;
    const wasSandbox = engineRef.current?.isSightSandbox() ?? false;
    setSightEditorReturnScreen(null);
    if (returnTo === 'paused' && !wasSandbox) {
      engineRef.current?.setPaused(true);
      setScreen('paused');
    } else if (wasSandbox || (returnTo && returnTo !== 'playing')) {
      // Dispose sandbox viewmodel geometries, materials, and textures cleanly on exit
      engineRef.current?.exitSightSandbox();
      setHud(null);
      setScreen(returnTo && returnTo !== 'playing' && returnTo !== 'paused' ? returnTo : 'title');
    }
  }, [sightEditorReturnScreen]);

  const handleDebugDeployTestRange = useCallback(
    (weaponId: string, opticId: OpticId) => {
      const currentLoadout =
        latestStateRef.current.loadouts[latestStateRef.current.activeLoadoutIndex] ??
        latestStateRef.current.loadouts[0];
      soundEngine.setMenuMusicActive(false);
      document.body.dataset.state = 'playing';
      setScreen('playing');
      engineRef.current?.startSightSandbox({
        mapId: 'ironbox',
        loadout: currentLoadout,
        localName: latestStateRef.current.callsign || 'OPERATOR',
        weaponId,
        opticId,
      });
      engineRef.current?.setDebugGunWeapon(weaponId, opticId);
    },
    [],
  );

  const handleDebugSelectWeapon = useCallback(
    (
      weaponId: string,
      opticId: OpticId,
      tuning?: Parameters<VanguardFPSEngine['applyDebugGunTuning']>[0],
      reticleTuning?: Parameters<VanguardFPSEngine['applyDebugReticleTuning']>[0],
    ) => {
      engineRef.current?.setDebugGunWeapon(weaponId, opticId, tuning, reticleTuning);
    },
    [],
  );

  const handleDebugSetAdsLock = useCallback((locked: boolean | null) => {
    engineRef.current?.setDebugGunAdsLock(locked);
  }, []);

  const handleDebugSetFreezeSway = useCallback((freeze: boolean) => {
    engineRef.current?.setDebugFreezeSway(freeze);
  }, []);

  const handleDebugApplyTuning = useCallback(
    (tuning: Parameters<VanguardFPSEngine['applyDebugGunTuning']>[0]) => {
      engineRef.current?.applyDebugGunTuning(tuning);
    },
    [],
  );

  const handleDebugApplyReticleTuning = useCallback(
    (tuning: Parameters<VanguardFPSEngine['applyDebugReticleTuning']>[0]) => {
      engineRef.current?.applyDebugReticleTuning(tuning);
    },
    [],
  );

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

  const handleToggleUnlockAllCampaign = (unlockAll: boolean) => {
    const next: CampaignSaveData = {
      ...campaignProgressRef.current,
      unlockAllMissions: unlockAll,
    };
    campaignProgressRef.current = next;
    setCampaignProgress(next);
    saveCampaignProgress(next);
  };

  const handleUpdateLoadout = (idx: number, updated: LoadoutSlot) => {
    const next = loadouts.map((l, i) => (i === idx ? updated : l));
    setLoadouts(next);
    saveLoadouts(next);
    if (idx === activeLoadoutIndex) {
      engineRef.current?.switchLoadout(updated);
      multiplayerNet.updateLocalOperator(
        updated.operatorId ?? DEFAULT_OPERATOR_ID,
        updated.primaryId,
      );
    }
  };

  const handleSelectLoadoutIndex = (idx: number) => {
    setActiveLoadoutIndex(idx);
    saveActiveLoadoutIndex(idx);
    const chosen = loadouts[idx];
    if (chosen) {
      const safe = enforceProgressionLoadout(
        chosen,
        profileRef.current,
        previousScreen === 'lobby' && unlockAllPrivate,
      );
      engineRef.current?.switchLoadout(safe);
      multiplayerNet.updateLocalOperator(
        safe.operatorId ?? DEFAULT_OPERATOR_ID,
        safe.primaryId,
      );
    }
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
      friendlyBotCount,
      enemyBotCount,
      botDifficulty,
      healthPreset,
      headshotsOnly,
      lockPartySameTeam,
      active.operatorId ?? DEFAULT_OPERATOR_ID,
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
    multiplayerNet.joinRoom(
      code,
      callsign || 'OPERATOR',
      active.primaryId,
      active.operatorId ?? DEFAULT_OPERATOR_ID,
    );
  };

  const handleSelectMap = useCallback(
    (mapId: string) => {
      setSelectedMapId(mapId);
      if (latestStateRef.current.screen !== 'title') engineRef.current?.loadMap(mapId);
      if (isHost) multiplayerNet.updateHostLobbyConfig({ mapId });
    },
    [isHost],
  );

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

  const handleToggleLockPartySameTeam = (next: boolean) => {
    setLockPartySameTeam(next);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ lockPartySameTeam: next });
  };

  const handleFriendlyBotCountChange = (count: number) => {
    const alloc = clampBotTeamAllocation(count, enemyBotCount, 'friendly');
    setFriendlyBotCount(alloc.friendlyBots);
    setEnemyBotCount(alloc.enemyBots);
    if (isHost) {
      multiplayerNet.updateHostLobbyConfig({
        friendlyBotCount: alloc.friendlyBots,
        enemyBotCount: alloc.enemyBots,
        botCount: alloc.totalBots,
      });
    }
  };

  const handleEnemyBotCountChange = (count: number) => {
    const alloc = clampBotTeamAllocation(friendlyBotCount, count, 'enemy');
    setFriendlyBotCount(alloc.friendlyBots);
    setEnemyBotCount(alloc.enemyBots);
    if (isHost) {
      multiplayerNet.updateHostLobbyConfig({
        friendlyBotCount: alloc.friendlyBots,
        enemyBotCount: alloc.enemyBots,
        botCount: alloc.totalBots,
      });
    }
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

  const handleRetryCampaign = useCallback(() => {
    const m =
      CAMPAIGN_MISSION_BY_ID[latestStateRef.current.activeCampaignMissionId] ?? CAMPAIGN_MISSIONS[0];
    deployCampaignMission(m, latestStateRef.current.campaignUseCustomLoadout);
  }, [deployCampaignMission]);

  const handleNextCampaignMission = useCallback(() => {
    const cur =
      CAMPAIGN_MISSION_BY_ID[latestStateRef.current.activeCampaignMissionId] ?? CAMPAIGN_MISSIONS[0];
    const next = CAMPAIGN_MISSIONS[cur.number]; // cur.number is 1-based, so index = cur.number is next mission
    if (next) {
      deployCampaignMission(next, latestStateRef.current.campaignUseCustomLoadout);
    } else {
      engineRef.current?.setTourMode();
      setHud(null);
      setScreen('campaign');
    }
  }, [deployCampaignMission]);

  const handleOpenCampaignDossier = useCallback(() => {
    soundEngine.playUiClick();
    engineRef.current?.setTourMode();
    multiplayerNet.disconnect();
    setHud(null);
    setScreen('campaign');
  }, []);

  const handleTouchInput = useCallback((patch: Partial<TouchControlState>) => {
    engineRef.current?.setTouchInput(patch);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLookDelta(dx, dy);
  }, []);

  const handleTouchAction = useCallback(
    (
      action:
        | 'jump'
        | 'crouch'
        | 'reload'
        | 'swap'
        | 'killstreak'
        | 'inspect'
        | 'melee'
        | 'lethal'
        | 'tactical',
    ) => {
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
    deployMatch({ fromPrivateLobby: true });
  };

  const handleLeaveLobby = () => {
    soundEngine.playUiClick();
    multiplayerNet.disconnect();
    setRoomCode('');
    setScreen('title');
  };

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
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0d0e]">
      {/* Dedicated isolated WebGL canvas mount — never re-mounted by HUD updates */}
      <div
        ref={canvasContainerRef}
        data-testid="fps-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE / MAIN MENU */}
      {screen === 'title' && (
        <MainMenu muted={isMuted} onMute={handleToggleMute}
          callsign={callsign}
          onCallsignChange={handleCallsignChange}
          selectedMapId={selectedMapId}
          selectedModeId={selectedModeId}
          onSelectMap={handleSelectMap}
          onSelectMode={handleSelectMode}
          activeLoadout={activeLoadout}
          profile={profile}
          campaignProgress={campaignProgress}
          controllerLayout={settings.controllerLayout}
          onQuickPlay={() => {
            soundEngine.playUiClick();
            deployMatch();
          }}
          onOpenCampaign={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setScreen('campaign');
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

      {/* LAZY-LOADED SECONDARY MENUS & DIALOGS */}
      <Suspense fallback={null}>
        {/* STORY CAMPAIGN DOSSIER (OPERATION IRON VEIL — 12 MISSIONS) */}
        {screen === 'campaign' && (
          <CampaignView
            progress={campaignProgress}
            activeLoadout={activeLoadout}
            useCustomLoadout={campaignUseCustomLoadout}
            initialMissionId={activeCampaignMissionId}
            onToggleCustomLoadout={setCampaignUseCustomLoadout}
            onToggleUnlockAll={handleToggleUnlockAllCampaign}
            onPreviewMap={handleSelectMap}
            onDeployMission={(mission, useCustom) => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              deployCampaignMission(mission, useCustom);
            }}
            onOpenArmory={() => {
              soundEngine.playUiClick();
              setPreviousScreen('campaign');
              setScreen('armory');
            }}
            onBack={() => {
              soundEngine.playUiClick();
              setScreen('title');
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
            lockPartySameTeam={lockPartySameTeam}
            selectedMapId={selectedMapId}
            selectedModeId={selectedModeId}
            customScoreLimit={customScoreLimit}
            customTimeLimitMin={customTimeLimitMin}
            healthPreset={healthPreset}
            headshotsOnly={headshotsOnly}
            friendlyBotCount={friendlyBotCount}
            enemyBotCount={enemyBotCount}
            botDifficulty={botDifficulty}
            profile={profile}
            showPrestigeBadge={showPrestigeBadge}
            unlockAllPrivate={unlockAllPrivate}
            onToggleUnlockAllPrivate={handleToggleUnlockAllPrivate}
            onToggleLockPartySameTeam={handleToggleLockPartySameTeam}
            onSelectMap={handleSelectMap}
            onSelectMode={handleSelectMode}
            onCustomScoreLimitChange={setCustomScoreLimit}
            onCustomTimeLimitMinChange={setCustomTimeLimitMin}
            onHealthPresetChange={handleHealthPresetChange}
            onHeadshotsOnlyChange={handleHeadshotsOnlyChange}
            onFriendlyBotCountChange={handleFriendlyBotCountChange}
            onEnemyBotCountChange={handleEnemyBotCountChange}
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

        {/* CREATE-A-CLASS ARMORY & GUNSMITH */}
        {screen === 'armory' && (
          <ArmoryView
            loadouts={loadouts}
            activeIndex={activeLoadoutIndex}
            profile={profile}
            unlockAllPrivate={previousScreen === 'lobby' ? unlockAllPrivate : false}
            onSelectIndex={handleSelectLoadoutIndex}
            onUpdateLoadout={handleUpdateLoadout}
            onAddLoadoutSlot={handleAddLoadoutSlot}
            onOpenSightAlignment={(weaponId, opticId) => handleOpenSightAlignment(weaponId, opticId)}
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
      </Suspense>

      {/* LIVE IN-GAME HUD, PAUSE & GAMEOVER MODALS (SUPPRESSED IN SILENT SIGHT ALIGNMENT SANDBOX) */}
      {(screen === 'playing' || screen === 'paused' || screen === 'gameover') &&
        hud &&
        !hud.isSandbox && (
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
            onResume={() => handleResume(true)}
            onRestart={() => deployMatch()}
            onNextMap={handleNextMap}
            onRetryCampaign={handleRetryCampaign}
            onNextCampaignMission={handleNextCampaignMission}
            onOpenCampaignDossier={handleOpenCampaignDossier}
            onOpenSettings={() => {
              soundEngine.playUiClick();
              setSettingsOpen(true);
            }}
            onOpenSightAlignment={() => {
              soundEngine.playUiClick();
              handleOpenSightAlignment();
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

      {/* NATIVE TOP-LAYER SETTINGS DIALOG & LAZY-LOADED SIGHT ALIGNMENT SANDBOX PANEL */}
      <Suspense fallback={null}>
        {settingsOpen && (
          <SettingsModal
            settings={settings}
            onChange={handleSettingsChange}
            onClose={() => setSettingsOpen(false)}
            onOpenSightAlignment={() => handleOpenSightAlignment()}
          />
        )}

        {sightEditorOpen && (
          <GunDebugPanel
            key={sightEditorSeed.weaponId ?? 'default'}
            inMatch={screen === 'playing' || screen === 'paused'}
            initialWeaponId={sightEditorSeed.weaponId}
            initialOpticId={sightEditorSeed.opticId}
            onDeployTestRange={handleDebugDeployTestRange}
            onSelectWeapon={handleDebugSelectWeapon}
            onSetAdsLock={handleDebugSetAdsLock}
            onSetFreezeSway={handleDebugSetFreezeSway}
            onApplyTuning={handleDebugApplyTuning}
            onApplyReticleTuning={handleDebugApplyReticleTuning}
            onClose={handleCloseSightAlignment}
          />
        )}
      </Suspense>
    </div>
  );
}
