import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crosshair,
  Lock,
  Play,
  ShieldAlert,
  Skull,
  Star,
  Target,
  Timer,
  Unlock,
  Wrench,
} from 'lucide-react';
import {
  CAMPAIGN_MISSIONS,
  CAMPAIGN_OPERATION_TAGLINE,
  CAMPAIGN_OPERATION_TITLE,
} from '../data/campaign';
import { MAP_BY_ID } from '../data/maps';
import { WEAPON_BY_ID } from '../data/weapons';
import { CampaignMissionDef, CampaignSaveData, LoadoutSlot } from '../types/game';
import { MapThumbnailSvg, VanguardEmblem } from './TitleEmblem';

interface CampaignViewProps {
  progress: CampaignSaveData;
  activeLoadout: LoadoutSlot;
  useCustomLoadout: boolean;
  initialMissionId?: string;
  onToggleCustomLoadout: (useCustom: boolean) => void;
  onToggleUnlockAll: (unlockAll: boolean) => void;
  onPreviewMap: (mapId: string) => void;
  onDeployMission: (mission: CampaignMissionDef, useCustomLoadout: boolean) => void;
  onOpenArmory: () => void;
  onBack: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

function objectiveBadgeLabel(type: CampaignMissionDef['objectiveType']): string {
  switch (type) {
    case 'eliminate':
      return 'Elimination';
    case 'waves':
      return 'Ambush Waves';
    case 'defuse':
      return 'EOD Defuse';
    case 'hvt':
      return 'HVT Boss';
    case 'hardpoint':
      return 'Hardpoint Hold';
    case 'sniper':
      return 'Sniper Overwatch';
    case 'finale':
      return '3-Stage Finale';
  }
}

export const CampaignView: React.FC<CampaignViewProps> = ({
  progress,
  activeLoadout,
  useCustomLoadout,
  initialMissionId,
  onToggleCustomLoadout,
  onToggleUnlockAll,
  onPreviewMap,
  onDeployMission,
  onOpenArmory,
  onBack,
}) => {
  const defaultMissionId = useMemo(() => {
    if (initialMissionId && CAMPAIGN_MISSIONS.some((m) => m.id === initialMissionId)) {
      return initialMissionId;
    }
    const nextIdx = Math.min(CAMPAIGN_MISSIONS.length - 1, progress.unlockedMissionIndex);
    return CAMPAIGN_MISSIONS[nextIdx]?.id ?? CAMPAIGN_MISSIONS[0].id;
  }, [initialMissionId, progress.unlockedMissionIndex]);

  const [selectedId, setSelectedId] = useState<string>(defaultMissionId);

  const selectedMission = useMemo(
    () => CAMPAIGN_MISSIONS.find((m) => m.id === selectedId) ?? CAMPAIGN_MISSIONS[0],
    [selectedId],
  );

  useEffect(() => {
    onPreviewMap(selectedMission.mapId);
  }, [selectedMission.mapId, onPreviewMap]);

  const completedCount = useMemo(
    () => CAMPAIGN_MISSIONS.filter((m) => progress.missions[m.id]?.completed).length,
    [progress.missions],
  );
  const totalStars = useMemo(
    () =>
      CAMPAIGN_MISSIONS.reduce((acc, m) => acc + (progress.missions[m.id]?.stars ?? 0), 0),
    [progress.missions],
  );

  const selectedIndex = selectedMission.number - 1;
  const isSelectedUnlocked =
    progress.unlockAllMissions || selectedIndex <= progress.unlockedMissionIndex;
  const selectedRecord = progress.missions[selectedMission.id];
  const selectedMap = MAP_BY_ID[selectedMission.mapId];
  const assignedPrimary = WEAPON_BY_ID[selectedMission.assignedPrimaryId];
  const assignedSecondary = WEAPON_BY_ID[selectedMission.assignedSecondaryId];
  const customPrimary = WEAPON_BY_ID[activeLoadout.primaryId];
  const customSecondary = WEAPON_BY_ID[activeLoadout.secondaryId];

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col bg-[#0b0d0e]/92 overflow-hidden"
      data-testid="campaign-view"
    >
      {/* Top Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-7 py-3.5 bg-[#0b0d0e]/96 border-b border-[rgba(214,205,184,0.14)]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            data-testid="campaign-back-btn"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#141716] hover:bg-[#1a1e1b] border border-[rgba(214,205,184,0.16)] text-xs font-semibold text-[#e8e4da] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#c8b58a]" />
            <span>Menu</span>
          </button>
          <div className="h-5 w-px bg-[rgba(214,205,184,0.14)] hidden sm:block" />
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="hidden sm:block shrink-0">
              <VanguardEmblem compact />
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg sm:text-xl font-bold uppercase tracking-[0.12em] text-[#e8e4da] leading-none truncate">
                {CAMPAIGN_OPERATION_TITLE}
              </div>
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#8e948f] mt-0.5 hidden md:block truncate">
                10-Mission Tactical Story Dossier
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-3 px-3 py-1.5 rounded bg-[#141716] border border-[rgba(214,205,184,0.14)] font-mono-num text-xs">
            <span className="text-[#c8b58a] font-bold">
              {completedCount}/{CAMPAIGN_MISSIONS.length} CLEARED
            </span>
            <span className="text-[rgba(214,205,184,0.2)]">|</span>
            <span className="flex items-center gap-1 text-[#c98a2c] font-bold">
              <Star className="w-3.5 h-3.5 fill-[#c98a2c]" />
              {totalStars}/30
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleUnlockAll(!progress.unlockAllMissions)}
            data-testid="campaign-unlock-all"
            aria-pressed={progress.unlockAllMissions}
            className={`flex items-center gap-2 px-3 py-1.5 rounded border text-xs font-semibold transition-colors cursor-pointer ${
              progress.unlockAllMissions
                ? 'bg-[#c98a2c]/18 border-[#c98a2c]/60 text-[#e8e4da]'
                : 'bg-[#141716] hover:bg-[#1a1e1b] border-[rgba(214,205,184,0.16)] text-[#8e948f]'
            }`}
          >
            {progress.unlockAllMissions ? (
              <Unlock className="w-3.5 h-3.5 text-[#c98a2c]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#8e948f]" />
            )}
            <span className="whitespace-nowrap">Unlock All Missions</span>
          </button>
        </div>
      </header>

      {/* Body Grid */}
      <div className="flex-1 min-h-0 max-w-7xl w-full mx-auto px-4 sm:px-7 py-4 sm:py-5 flex flex-col lg:grid lg:grid-cols-12 gap-4 sm:gap-5 overflow-y-auto lg:overflow-hidden">
        {/* Left: 10-Mission List */}
        <section className="lg:col-span-5 flex flex-col shrink-0 lg:shrink lg:min-h-0 bg-[#141716]/94 border border-[rgba(214,205,184,0.14)] rounded overflow-hidden">
          <div className="shrink-0 px-4 py-3 bg-[#0b0d0e]/90 border-b border-[rgba(214,205,184,0.12)] flex items-center justify-between gap-2">
            <span className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#c8b58a]">
              Mission Roster (M01 – M10)
            </span>
            <span className="text-[10px] font-mono-num uppercase text-[#8e948f]">
              {progress.unlockAllMissions ? 'All Unlocked' : 'Sequential'}
            </span>
          </div>

          <div className="max-h-[34vh] lg:max-h-none lg:flex-1 overflow-y-auto divide-y divide-[rgba(214,205,184,0.08)]">
            {CAMPAIGN_MISSIONS.map((mission, idx) => {
              const unlocked =
                progress.unlockAllMissions || idx <= progress.unlockedMissionIndex;
              const rec = progress.missions[mission.id];
              const isSelected = mission.id === selectedMission.id;
              const map = MAP_BY_ID[mission.mapId];

              return (
                <button
                  key={mission.id}
                  type="button"
                  data-testid={`campaign-mission-${mission.code.toLowerCase()}`}
                  onClick={() => setSelectedId(mission.id)}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1a1e1b] border-l-2 border-l-[#c98a2c]'
                      : unlocked
                      ? 'hover:bg-[#1a1e1b]/70 border-l-2 border-l-transparent'
                      : 'opacity-70 hover:opacity-90 border-l-2 border-l-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`shrink-0 w-10 h-10 rounded border flex flex-col items-center justify-center font-mono-num ${
                        rec?.completed
                          ? 'bg-[#5a6b4c]/25 border-[#5a6b4c]/70 text-[#c8b58a]'
                          : isSelected
                          ? 'bg-[#c98a2c]/18 border-[#c98a2c]/65 text-[#c98a2c]'
                          : unlocked
                          ? 'bg-[#0b0d0e] border-[rgba(214,205,184,0.16)] text-[#e8e4da]'
                          : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.1)] text-[#8e948f]'
                      }`}
                    >
                      {unlocked ? (
                        <span className="text-xs font-bold leading-none">{mission.code}</span>
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      {rec?.completed && <Check className="w-3 h-3 text-[#8ca478] mt-0.5" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-display text-base font-bold uppercase tracking-wide truncate ${
                            isSelected ? 'text-[#e8e4da]' : 'text-[#e8e4da]/90'
                          }`}
                        >
                          {mission.title}
                        </span>
                        {mission.boss && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#b83a2d]/20 border border-[#b83a2d]/45 text-[9px] font-mono-num font-bold uppercase text-[#d46255]">
                            BOSS
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-[#8e948f] truncate mt-0.5">
                        {map?.name ?? mission.mapId} · {objectiveBadgeLabel(mission.objectiveType)}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            (rec?.stars ?? 0) >= s
                              ? 'text-[#c98a2c] fill-[#c98a2c]'
                              : 'text-[#8e948f]/30'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-mono-num text-[#c8b58a]">
                      +{mission.xpReward} XP
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Mission Briefing Dossier */}
        <section className="lg:col-span-7 flex flex-col shrink-0 lg:shrink lg:min-h-0 bg-[#141716]/94 border border-[rgba(214,205,184,0.14)] rounded overflow-hidden">
          <div className="lg:flex-1 lg:overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
            {/* Map Visual Header */}
            <div className="relative h-40 sm:h-48 rounded overflow-hidden border border-[rgba(214,205,184,0.16)] bg-[#0b0d0e]">
              {selectedMap && (
                <MapThumbnailSvg map={selectedMap} className="w-full h-full object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d0e] via-[#0b0d0e]/50 to-transparent" />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#0b0d0e]/90 border border-[#c98a2c]/55 font-mono-num text-[11px] font-bold text-[#c98a2c]">
                  {selectedMission.code}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#0b0d0e]/88 border border-[rgba(214,205,184,0.18)] font-mono-num text-[10px] uppercase text-[#c8b58a]">
                  {objectiveBadgeLabel(selectedMission.objectiveType)}
                </span>
                {selectedMission.boss && (
                  <span className="px-2 py-0.5 rounded bg-[#b83a2d]/30 border border-[#b83a2d]/65 font-mono-num text-[10px] font-bold uppercase text-[#e8e4da] flex items-center gap-1">
                    <Skull className="w-3 h-3 text-[#d46255]" />
                    {selectedMission.boss.name} · {selectedMission.boss.maxHealth} HP
                  </span>
                )}
              </div>

              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#c8b58a]">
                    {selectedMission.operationSubtitle} · {selectedMap?.location ?? ''}
                  </div>
                  <h2
                    className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wider text-[#e8e4da] leading-none mt-1"
                    data-testid="campaign-selected-title"
                  >
                    {selectedMission.title}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Reward</div>
                  <div className="font-mono-num text-base font-bold text-[#c98a2c]">
                    +{selectedMission.xpReward} XP
                  </div>
                </div>
              </div>
            </div>

            {/* Tactical Briefing */}
            <div className="bg-[#1a1e1b] border border-[rgba(214,205,184,0.12)] rounded p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#c8b58a] flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#c98a2c]" />
                  Mission Objective
                </span>
                <span className="text-[10px] font-mono-num uppercase text-[#8e948f]">
                  {CAMPAIGN_OPERATION_TITLE}
                </span>
              </div>
              <p className="text-sm font-semibold text-[#e8e4da] leading-snug">
                {selectedMission.objectiveSummary}
              </p>
              <p className="text-xs text-[#8e948f] leading-relaxed">{selectedMission.briefing}</p>
            </div>

            {/* Mission Parameters & Best Record */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded px-3 py-2.5">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">AO / Map</div>
                <div className="text-xs font-bold text-[#e8e4da] truncate mt-0.5">
                  {selectedMap?.name ?? selectedMission.mapId}
                </div>
              </div>
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded px-3 py-2.5">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Threat Level</div>
                <div className="text-xs font-bold uppercase text-[#c8b58a] mt-0.5">
                  {selectedMission.botDifficulty}
                </div>
              </div>
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded px-3 py-2.5">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f] flex items-center gap-1">
                  <Timer className="w-3 h-3" /> 3★ Par Time
                </div>
                <div className="font-mono-num text-xs font-bold text-[#e8e4da] mt-0.5">
                  {formatDuration(selectedMission.parTimeSec)}
                </div>
              </div>
              <div className="bg-[#0b0d0e] border border-[rgba(214,205,184,0.12)] rounded px-3 py-2.5">
                <div className="text-[10px] font-mono-num uppercase text-[#8e948f]">Best Clear</div>
                <div className="font-mono-num text-xs font-bold text-[#c98a2c] mt-0.5">
                  {selectedRecord?.bestTimeSec != null
                    ? `${formatDuration(selectedRecord.bestTimeSec)} · ${selectedRecord.stars}★`
                    : 'Not Cleared'}
                </div>
              </div>
            </div>

            {/* Loadout Selector: Assigned vs Custom */}
            <div className="bg-[#1a1e1b] border border-[rgba(214,205,184,0.12)] rounded p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-[#c8b58a] flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-[#c98a2c]" />
                  Deployment Loadout
                </span>
                <button
                  type="button"
                  onClick={onOpenArmory}
                  className="text-[11px] font-mono-num text-[#c8b58a] hover:text-[#e8e4da] flex items-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3 h-3" />
                  Edit Armory
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="campaign-loadout-assigned"
                  onClick={() => onToggleCustomLoadout(false)}
                  className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                    !useCustomLoadout
                      ? 'bg-[#c98a2c]/14 border-[#c98a2c]/70 text-[#e8e4da]'
                      : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:border-[rgba(214,205,184,0.28)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold uppercase tracking-wider text-[#e8e4da]">
                      Assigned Mission Kit
                    </span>
                    {!useCustomLoadout && (
                      <span className="text-[9px] font-mono-num uppercase font-bold text-[#c98a2c]">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#c8b58a] mt-1 truncate">
                    {assignedPrimary?.name ?? selectedMission.assignedPrimaryId}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#8e948f] truncate">
                    Sidearm: {assignedSecondary?.name ?? selectedMission.assignedSecondaryId}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="campaign-loadout-custom"
                  onClick={() => onToggleCustomLoadout(true)}
                  className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                    useCustomLoadout
                      ? 'bg-[#c98a2c]/14 border-[#c98a2c]/70 text-[#e8e4da]'
                      : 'bg-[#0b0d0e] border-[rgba(214,205,184,0.12)] text-[#8e948f] hover:border-[rgba(214,205,184,0.28)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold uppercase tracking-wider text-[#e8e4da]">
                      Custom Armory Class
                    </span>
                    {useCustomLoadout && (
                      <span className="text-[9px] font-mono-num uppercase font-bold text-[#c98a2c]">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#c8b58a] mt-1 truncate">
                    {activeLoadout.name}: {customPrimary?.name ?? activeLoadout.primaryId}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#8e948f] truncate">
                    Sidearm: {customSecondary?.name ?? activeLoadout.secondaryId}
                  </div>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#8e948f]/85 italic">{CAMPAIGN_OPERATION_TAGLINE}</p>
          </div>

          {/* Deploy Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#0b0d0e]/94 border-t border-[rgba(214,205,184,0.14)] flex flex-wrap items-center justify-between gap-3">
            {!isSelectedUnlocked ? (
              <div className="flex items-center gap-2 text-xs text-[#d46255]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  Complete M{String(selectedMission.number - 1).padStart(2, '0')} first or enable{' '}
                  <button
                    type="button"
                    onClick={() => onToggleUnlockAll(true)}
                    className="underline font-semibold text-[#c98a2c] hover:text-[#e8e4da] cursor-pointer"
                  >
                    Unlock All Missions
                  </button>
                  .
                </span>
              </div>
            ) : (
              <div className="text-xs font-mono-num text-[#8e948f]">
                Ready · {selectedMission.code} {selectedMission.title}
              </div>
            )}

            <button
              type="button"
              disabled={!isSelectedUnlocked}
              data-testid="campaign-deploy-btn"
              onClick={() => onDeployMission(selectedMission, useCustomLoadout)}
              className={`px-6 py-2.5 rounded font-display text-lg font-bold uppercase tracking-wider flex items-center gap-2 transition-colors ${
                isSelectedUnlocked
                  ? 'bg-[#c98a2c] hover:bg-[#d89b3c] text-[#0b0d0e] cursor-pointer'
                  : 'bg-[#1a1e1b] border border-[rgba(214,205,184,0.12)] text-[#8e948f]/50 cursor-not-allowed'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Deploy Mission</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
