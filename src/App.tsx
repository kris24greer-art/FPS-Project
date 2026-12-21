import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryView } from './components/ArmoryView';
import { GameHUD } from './components/GameHUD';
import { LobbyView } from './components/LobbyView';
import { MainMenu } from './components/MainMenu';
import { SettingsModal } from './components/SettingsModal';
import { DEFAULT_LOADOUTS } from './data/weapons';
import { soundEngine } from './game/audio';
import { VanguardFPSEngine } from './game/engine';
import { multiplayerNet } from './game/network';
import {
  AppScreen,
  GameModeId,
  GameSettings,
  HudSnapshot,
  LoadoutSlot,
  LobbyPlayer,
  TeamId,
} from './types/game';
import {
  loadActiveLoadoutIndex,
  loadCallsign,
  loadLoadouts,
  loadSettings,
  saveActiveLoadoutIndex,
  saveCallsign,
  saveLoadouts,
  saveSettings,
} from './utils/storage';

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VanguardFPSEngine | null>(null);

  // Persisted player state
  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [loadouts, setLoadouts] = useState<LoadoutSlot[]>(() => loadLoadouts());
  const [activeLoadoutIndex, setActiveLoadoutIndex] = useState<number>(() => loadActiveLoadoutIndex());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  // Navigation & Lobby state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('title');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<string>('ironbox');
  const [selectedModeId, setSelectedModeId] = useState<GameModeId>('tdm');
  const [botCount, setBotCount] = useState<number>(6);
  const [localTeam, setLocalTeam] = useState<TeamId>('alpha');
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Multiplayer room state
  const [roomCode, setRoomCode] = useState<string>('');
  const [isHost, setIsHost] = useState<boolean>(true);
  const [netStatus, setNetStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [netMessage, setNetMessage] = useState<string>('Ready');
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);

  // Live HUD state
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  // Refs for stable callbacks inside engine & listeners
  const latestStateRef = useRef({
    screen,
    selectedMapId,
    selectedModeId,
    botCount,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
  });
  latestStateRef.current = {
    screen,
    selectedMapId,
    selectedModeId,
    botCount,
    localTeam,
    callsign,
    loadouts,
    activeLoadoutIndex,
  };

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
    (override?: { mapId?: string; modeId?: GameModeId; botCount?: number }) => {
      const st = latestStateRef.current;
      const mapId = override?.mapId ?? st.selectedMapId;
      const modeId = override?.modeId ?? st.selectedModeId;
      const bots = override?.botCount ?? st.botCount;
      const activeLoadout = st.loadouts[st.activeLoadoutIndex] ?? st.loadouts[0];

      // Blur focused DOM button so Space/Enter don't re-trigger UI
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      document.body.dataset.state = 'playing';
      setScreen('playing');

      engineRef.current?.startMatch({
        mapId,
        modeId,
        botCount: bots,
        localTeam: st.localTeam,
        localName: st.callsign || 'OPERATOR',
        loadout: activeLoadout,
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

    const engine = new VanguardFPSEngine(mount, 'ironbox', activeLoadout, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPauseRequested: () => {
        if (latestStateRef.current.screen === 'playing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        }
      },
      onMatchOver: (finalSnap) => {
        setHud(finalSnap);
        setScreen('gameover');
      },
    });
    engineRef.current = engine;

    // Bind WebRTC PeerJS network callbacks
    multiplayerNet.setCallbacks({
      onStatusChange: (status, msg) => {
        setNetStatus(status);
        if (msg) setNetMessage(msg);
      },
      onLobbySync: (sync) => {
        setRoomCode(sync.roomCode);
        setSelectedMapId(sync.mapId);
        setSelectedModeId(sync.modeId);
        setBotCount(sync.botCount);
        setLobbyPlayers(sync.players);
        const me = sync.players.find((p) => p.id === multiplayerNet.getLocalId());
        if (me) setLocalTeam(me.team);
        engineRef.current?.loadMap(sync.mapId);
      },
      onStartMatch: (cfg) => {
        deployMatch({ mapId: cfg.mapId, modeId: cfg.modeId, botCount: cfg.botCount });
      },
      onRemoteState: (snap) => engineRef.current?.handleRemoteSnapshot(snap),
      onHitEvent: (ev) => engineRef.current?.handleRemoteHitEvent(ev),
    });

    // Check URL params (?autostart=1 or ?room=XXXXX)
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart');
    const urlRoom = params.get('room');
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

  // Enter / Space on Title triggers Quick Play (unless typing in an input)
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
    engineRef.current?.applySettings(next);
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

  const handleBotCountChange = (count: number) => {
    setBotCount(count);
    if (isHost) multiplayerNet.updateHostLobbyConfig({ botCount: count });
  };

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

  const handleResume = () => {
    engineRef.current?.setPaused(false);
    setScreen('playing');
    engineRef.current?.requestPointerLock();
  };

  const handleExitToMenu = () => {
    engineRef.current?.setTourMode();
    multiplayerNet.disconnect();
    setHud(null);
    setScreen('title');
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const activeLoadout = loadouts[activeLoadoutIndex] ?? loadouts[0];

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
          activeLoadout={activeLoadout}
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
                  },
                ]
          }
          localId={multiplayerNet.getLocalId()}
          localTeam={localTeam}
          selectedMapId={selectedMapId}
          selectedModeId={selectedModeId}
          botCount={botCount}
          onSelectMap={handleSelectMap}
          onSelectMode={handleSelectMode}
          onBotCountChange={handleBotCountChange}
          onSwitchTeam={handleSwitchTeam}
          onStartMatch={handleStartFromLobby}
          onOpenArmory={() => {
            setPreviousScreen('lobby');
            setScreen('armory');
          }}
          onLeaveLobby={handleLeaveLobby}
        />
      )}

      {/* CREATE-A-CLASS ARMORY */}
      {screen === 'armory' && (
        <ArmoryView
          loadouts={loadouts}
          activeIndex={activeLoadoutIndex}
          onSelectIndex={handleSelectLoadoutIndex}
          onUpdateLoadout={handleUpdateLoadout}
          onAddLoadoutSlot={handleAddLoadoutSlot}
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
          loadouts={loadouts}
          activeLoadoutIndex={activeLoadoutIndex}
          onToggleMute={handleToggleMute}
          onPause={() => {
            engineRef.current?.setPaused(true);
            setScreen('paused');
          }}
          onResume={handleResume}
          onRestart={() => deployMatch()}
          onOpenSettings={() => setSettingsOpen(true)}
          onSwitchLoadout={handleSelectLoadoutIndex}
          onExitToMenu={handleExitToMenu}
          onRequestLock={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {/* SETTINGS MODAL */}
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
