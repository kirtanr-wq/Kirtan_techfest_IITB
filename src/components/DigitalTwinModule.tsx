import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  SkipForward,
  X,
} from 'lucide-react';
import type { SimulationHistoryEntry } from '../../server/store.ts';
import {
  computePreFailureImpactPreview,
  traceCriticalChainsForNode,
  traceNodeDependencies,
  type FailureImpactPreview,
} from '../engine/graphLayout.ts';
import type { GeneratorPlacement } from '../engine/simulator.ts';
import type {
  FaultInjection,
  GeneratorTickState,
  InfraCategory,
  InfraEdge,
  InfraNode,
  SimulationResult,
} from '../engine/types.ts';
import {
  NetworkGraph,
  type DependencyFilterMode,
  type HealthOverlayMode,
} from './NetworkGraph.tsx';
import {
  ModuleContextBanner,
  type ConfirmActionConfig,
  type WorkflowStageNumber,
} from './WorkflowChrome.tsx';

export type PlaybackSpeed = 0.5 | 1 | 2;

interface DigitalTwinModuleProps {
  nodes: InfraNode[];
  edges: InfraEdge[];
  simulation: SimulationResult;
  scenarioLabel: string;
  currentTick: number;
  setCurrentTick: (tick: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: PlaybackSpeed;
  onChangePlaybackSpeed: (speed: PlaybackSpeed) => void;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  faults: FaultInjection[];
  onTriggerFault: (
    nodeId: string,
    severity: number,
    durationTicks?: number
  ) => void;
  onRestoreNode: (nodeId: string) => void;
  onResetScenario: () => void;
  onSaveRun: () => void;
  savingRun: boolean;
  history: SimulationHistoryEntry[];
  repairingNodeIds: string[];
  activeGeneratorNodeIds: string[];
  portableGenerators?: GeneratorPlacement[];
  generatorLimit?: number;
  onToggleGenerator?: (nodeId: string) => void;
  criticalityScores: Record<string, number>;
  activeWorkflowStage?: WorkflowStageNumber;
  onOpenFailureIntel?: () => void;
  onOpenRecoveryOpt?: () => void;
  onOpenResults?: () => void;
  requestConfirm?: (cfg: ConfirmActionConfig) => void;
}

const ALL_CATEGORIES: Array<{ id: InfraCategory; label: string }> = [
  { id: 'electricity', label: 'Electricity' },
  { id: 'water', label: 'Water' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'transport', label: 'Transport' },
  { id: 'communication', label: 'Comms' },
  { id: 'emergency', label: 'Emergency' },
];

const OVERLAY_MODES: Array<{
  id: HealthOverlayMode;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'status',
    shortLabel: 'A · Status',
    description: 'Operational, Degraded, Critical, Failed & Recovering asset states',
  },
  {
    id: 'capacity',
    shortLabel: 'B · Capacity',
    description: 'Current demand vs effective remaining capacity utilisation %',
  },
  {
    id: 'criticality',
    shortLabel: 'C · Criticality',
    description: 'Calculated vulnerability criticality score (0–100)',
  },
  {
    id: 'stress',
    shortLabel: 'D · Stress',
    description: 'Incoming dependency deficits and stressed supply connections',
  },
  {
    id: 'impact',
    shortLabel: 'E · Impact',
    description: 'Live cascade impact and pre-failure preview footprint',
  },
  {
    id: 'availability',
    shortLabel: 'F · Service',
    description: 'Population-weighted service availability across essential nodes',
  },
];

export const DigitalTwinModule: React.FC<DigitalTwinModuleProps> = ({
  nodes,
  edges,
  simulation,
  scenarioLabel,
  currentTick,
  setCurrentTick,
  isPlaying,
  onTogglePlay,
  playbackSpeed,
  onChangePlaybackSpeed,
  selectedNodeId,
  onSelectNode,
  faults,
  onTriggerFault,
  onRestoreNode,
  onResetScenario,
  onSaveRun,
  savingRun,
  history,
  repairingNodeIds,
  activeGeneratorNodeIds,
  portableGenerators = [],
  generatorLimit,
  onToggleGenerator,
  criticalityScores,
  activeWorkflowStage = 3,
  onOpenFailureIntel,
  onOpenRecoveryOpt,
  onOpenResults,
  requestConfirm,
}) => {
  const [visibleCategories, setVisibleCategories] = useState<Set<InfraCategory>>(
    () => new Set(ALL_CATEGORIES.map((c) => c.id))
  );
  const [overlayMode, setOverlayMode] = useState<HealthOverlayMode>('status');
  const [dependencyFilter, setDependencyFilter] =
    useState<DependencyFilterMode>('all');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [savedRunsOpen, setSavedRunsOpen] = useState<boolean>(false);
  const [faultSeverity, setFaultSeverity] = useState<number>(0.95);
  const [outageDuration, setOutageDuration] = useState<number>(0);
  const [confirmResetArmed, setConfirmResetArmed] = useState<boolean>(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [focusRequest, setFocusRequest] = useState<{
    nodeId: string;
    nonce: number;
  } | null>(null);

  // Pre-Failure Impact Preview state (isolated from live simulation)
  const [previewImpact, setPreviewImpact] = useState<FailureImpactPreview | null>(
    null
  );

  // Collapsible inspector sections
  const [openSections, setOpenSections] = useState<{
    overview: boolean;
    dependencies: boolean;
    performance: boolean;
    failure: boolean;
    controls: boolean;
  }>({
    overview: true,
    dependencies: true,
    performance: true,
    failure: true,
    controls: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const clampedTick = Math.min(currentTick, simulation.ticks.length - 1);
  const snapshot = simulation.ticks[clampedTick];
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const selectedLive = snapshot.nodeStates[selectedNode.id];
  const activeFaultsAtTick = useMemo(
    () =>
      faults.filter((f) => {
        const st = snapshot.nodeStates[f.nodeId];
        const withinWindow =
          clampedTick >= f.startTick &&
          (f.durationTicks <= 0 || clampedTick < f.startTick + f.durationTicks);
        return withinWindow && (st ? st.baseHealth < 0.99 : true);
      }),
    [faults, snapshot.nodeStates, clampedTick]
  );
  const activeFault = activeFaultsAtTick.find((f) => f.nodeId === selectedNode.id);
  const isCurrentlyRepairing = repairingNodeIds.includes(selectedNode.id);
  const generatorStateList: GeneratorTickState[] = useMemo(() => {
    const fromSnap = Object.values(snapshot.generatorStates ?? {});
    if (fromSnap.length > 0) return fromSnap;
    return portableGenerators.map((gen) => {
      const targetNode = nodes.find((n) => n.id === gen.nodeId);
      const endTick = gen.startTick + gen.durationTicks;
      const inWindow = clampedTick >= gen.startTick && clampedTick < endTick;
      return {
        nodeId: gen.nodeId,
        nodeCode: targetNode?.code ?? gen.nodeId,
        status: inWindow ? 'ACTIVE' : 'UNAVAILABLE',
        boostApplied: inWindow ? gen.capacityBoost : 0,
        startTick: gen.startTick,
        endTick,
        reason: inWindow
          ? 'Portable generator deployed.'
          : 'Outside scheduled generator window.',
      };
    });
  }, [snapshot.generatorStates, portableGenerators, nodes, clampedTick]);

  const selectedGenState = generatorStateList.find(
    (g) => g.nodeId === selectedNode.id
  );
  const isGeneratorDeployedOnSelected = portableGenerators.some(
    (g) => g.nodeId === selectedNode.id
  );
  const effectiveGeneratorLimit =
    generatorLimit ?? Math.max(1, portableGenerators.length);
  const activeGenCount = generatorStateList.filter(
    (g) => g.status === 'ACTIVE'
  ).length;
  const effectiveActiveGeneratorNodeIds =
    activeGeneratorNodeIds.length > 0
      ? activeGeneratorNodeIds
      : generatorStateList
          .filter((g) => g.status === 'ACTIVE')
          .map((g) => g.nodeId);

  const criticalEdgeIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const edge of edges) {
      const st = snapshot.edgeStates?.[edge.id];
      if (st ? st.isCriticalPath : edge.critical) {
        set.add(edge.id);
      }
    }
    return set;
  }, [edges, snapshot.edgeStates]);

  const traced = useMemo(
    () => traceNodeDependencies(selectedNode.id, edges, criticalEdgeIdSet),
    [selectedNode.id, edges, criticalEdgeIdSet]
  );

  const upstreamEdges = useMemo(
    () => edges.filter((e) => e.targetId === selectedNode.id),
    [edges, selectedNode.id]
  );
  const directDownstreamEdges = useMemo(
    () => edges.filter((e) => e.sourceId === selectedNode.id),
    [edges, selectedNode.id]
  );

  const failedOrCriticalCount =
    snapshot.counts.FAILED + snapshot.counts.CRITICAL;

  // Smart search matches across name, code/id, category, and description
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return nodes
      .filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.code.toLowerCase().includes(q) ||
          n.id.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q) ||
          n.description.toLowerCase().includes(q)
      )
      .slice(0, 7);
  }, [nodes, searchQuery]);

  const handleSelectAndFocusNode = (nodeId: string) => {
    onSelectNode(nodeId);
    setInspectorOpen(true);
    setFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }));
    setSearchFocused(false);
  };

  const toggleCategory = (cat: InfraCategory) => {
    setVisibleCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        if (next.size > 1) next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const criticalChains = useMemo(
    () =>
      traceCriticalChainsForNode(
        selectedNode.id,
        nodes,
        edges,
        4,
        criticalEdgeIdSet
      ),
    [selectedNode.id, nodes, edges, criticalEdgeIdSet]
  );

  const indirectDownstreamNodes = useMemo(
    () =>
      Array.from(traced.indirectDownstreamNodeIds)
        .map((id) => nodes.find((n) => n.id === id))
        .filter((n): n is InfraNode => Boolean(n)),
    [traced.indirectDownstreamNodeIds, nodes]
  );

  const affectedDependencies = useMemo(() => {
    const depIds = new Set<string>([
      ...traced.directDownstreamNodeIds,
      ...traced.indirectDownstreamNodeIds,
    ]);
    return Array.from(depIds)
      .map((id) => {
        const node = nodes.find((n) => n.id === id);
        const st = snapshot.nodeStates[id];
        if (!node || !st || st.status === 'OPERATIONAL') return null;
        return {
          id,
          code: node.code,
          name: node.name,
          status: st.status,
          pct: Math.round(st.serviceLevel * 100),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [traced, nodes, snapshot.nodeStates]);

  const handleStartPreview = () => {
    const preview = computePreFailureImpactPreview(
      nodes,
      edges,
      faults,
      selectedNode.id,
      faultSeverity,
      simulation.horizonTicks,
      outageDuration
    );
    setPreviewImpact(preview);
    setOverlayMode('impact');
    setOpenSections((prev) => ({ ...prev, failure: true }));
  };

  const handleApplyPreview = () => {
    if (!previewImpact) return;
    onTriggerFault(
      previewImpact.targetNodeId,
      previewImpact.severity,
      previewImpact.durationTicks
    );
    setPreviewImpact(null);
    setOverlayMode('status');
  };

  // Compute real operational diagnosis from timeline & live node state
  const nodeTimelineEvents = useMemo(
    () =>
      simulation.timeline.filter(
        (ev) => ev.nodeId === selectedNode.id && ev.tick <= clampedTick
      ),
    [simulation.timeline, selectedNode.id, clampedTick]
  );

  const latestDiagnosis =
    nodeTimelineEvents[nodeTimelineEvents.length - 1]?.cause ??
    (selectedLive.status === 'OPERATIONAL'
      ? 'All upstream dependencies within nominal operating thresholds.'
      : `Power satisfaction ${Math.round(selectedLive.powerSatisfaction * 100)}%, water satisfaction ${Math.round(selectedLive.waterSatisfaction * 100)}%.`);

  const upstreamHealthAvg = useMemo(() => {
    if (upstreamEdges.length === 0) return 100;
    const sum = upstreamEdges.reduce(
      (acc, e) => acc + (snapshot.nodeStates[e.sourceId]?.serviceLevel ?? 1),
      0
    );
    return Math.round((sum / upstreamEdges.length) * 100);
  }, [upstreamEdges, snapshot.nodeStates]);

  const utilisationPct = Math.round(
    (selectedNode.currentDemand /
      Math.max(1, selectedNode.capacity * Math.max(0.05, selectedLive.serviceLevel))) *
      100
  );

  const liveNodeLossPct = Math.round((1 - selectedLive.serviceLevel) * 100);
  const currentSeverityPct = activeFault
    ? Math.round(activeFault.severity * 100)
    : liveNodeLossPct;

  const twinGuideStage =
    activeWorkflowStage === 5
      ? {
          stageLabel: 'STAGE 05 · FAULT INJECTION',
          title: 'Controlled Fault Testing',
          whatToDo:
            'Select a node, preview hypothetical failure impact without altering live state, then confirm & trigger failure.',
          nextLabel: onOpenRecoveryOpt ? 'Plan Recovery (Stage 07)' : undefined,
          nextAction: onOpenRecoveryOpt,
        }
      : activeWorkflowStage === 6
      ? {
          stageLabel: 'STAGE 06 · SIMULATION',
          title: 'Cascade Timeline Playback',
          whatToDo:
            'Use Play Simulation or Advance One Tick to track propagation across edges before planning recovery.',
          nextLabel: onOpenRecoveryOpt ? 'Continue to Recovery Optimisation' : undefined,
          nextAction: onOpenRecoveryOpt,
        }
      : {
          stageLabel: 'STAGE 03 · DIGITAL TWIN',
          title: 'Topology & Asset Inspection',
          whatToDo:
            'Click any asset to inspect upstream feeds, reserves & critical paths, then identify weak points in Failure Intelligence.',
          nextLabel: onOpenFailureIntel ? 'Continue to Failure Intelligence' : undefined,
          nextAction: onOpenFailureIntel,
        };

  return (
    <div className="flex h-full w-full min-w-0 flex-col lg:flex-row lg:overflow-hidden">
      {/* Central Workspace Column */}
      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden p-3 gap-2">
        {/* Compact Workflow Guide Bar */}
        <ModuleContextBanner
          compact
          stageLabel={twinGuideStage.stageLabel}
          title={twinGuideStage.title}
          whatItDoes="Visualises the 24-node dependency topology and runs tick-by-tick infrastructure failure propagation."
          whyNeeded="Shows exactly how faults cascade across sectors so interventions target upstream root causes."
          whatToDo={twinGuideStage.whatToDo}
          nextStepLabel={twinGuideStage.nextLabel}
          onNextStep={twinGuideStage.nextAction}
          secondaryActionLabel={onOpenResults ? 'View Results' : undefined}
          onSecondaryAction={onOpenResults}
        />

        {/* 1. City Digital Twin Heading + Simulation Command Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#111827] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 border-r border-slate-800 pr-2.5 mr-0.5">
              <h1 className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
                City Digital Twin
              </h1>
              <span className="hidden 2xl:inline-block rounded border border-cyan-500/30 bg-cyan-950/40 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 whitespace-nowrap">
                LIVE
              </span>
            </div>

            <button
              type="button"
              onClick={onTogglePlay}
              className="flex items-center gap-1.5 rounded-md bg-cyan-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {isPlaying ? 'Pause Simulation' : 'Play Simulation'}
            </button>

            <button
              type="button"
              onClick={() =>
                setCurrentTick(Math.min(simulation.horizonTicks, clampedTick + 1))
              }
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111B] px-2 py-1 text-xs font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap shrink-0"
              title="Advance one simulation tick"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Advance One Tick
            </button>

            {/* Speed Control */}
            <div className="flex items-center gap-0.5 rounded-md border border-slate-800 bg-[#0B111B] p-0.5 text-[11px]">
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangePlaybackSpeed(spd)}
                  className={`rounded px-1.5 py-0.5 font-mono ${
                    playbackSpeed === spd
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Guarded Reset */}
            {!confirmResetArmed ? (
              <button
                type="button"
                onClick={() => {
                  if (requestConfirm) {
                    requestConfirm({
                      title: 'Reset Current Simulation?',
                      description: `Reset ${scenarioLabel} back to T+0 and clear any manual repairs applied during this session.`,
                      consequence: 'All manual repairs and timeline progress will return to initial scenario defaults.',
                      confirmLabel: 'Reset Current Simulation',
                      tone: 'warning',
                      onConfirm: () => {
                        setPreviewImpact(null);
                        onResetScenario();
                      },
                    });
                  } else if (faults.length > 1) {
                    setConfirmResetArmed(true);
                  } else {
                    onResetScenario();
                  }
                }}
                className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111B] px-2 py-1 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Current Simulation
              </button>
            ) : (
              <div className="flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/30 px-2 py-0.5 text-[11px]">
                <span className="text-amber-200">Confirm reset?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetArmed(false);
                    setPreviewImpact(null);
                    onResetScenario();
                  }}
                  className="font-semibold text-amber-300 hover:underline px-1"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetArmed(false)}
                  className="text-slate-400 hover:text-slate-200 px-1"
                >
                  No
                </button>
              </div>
            )}

            {/* Tick Slider */}
            <div className="flex items-center gap-2 border-l border-slate-800 pl-2.5">
              <span className="font-mono text-xs font-semibold text-cyan-400 tabular-nums whitespace-nowrap">
                T+{clampedTick}/{simulation.horizonTicks}
              </span>
              <input
                type="range"
                min={0}
                max={simulation.horizonTicks}
                value={clampedTick}
                onChange={(e) => setCurrentTick(Number(e.target.value))}
                aria-label="Simulation timeline tick"
                className="w-20 xl:w-28 accent-cyan-500"
              />
            </div>
          </div>

          {/* Live Telemetry Summary inside Control Bar */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="hidden 2xl:block text-slate-400 truncate max-w-[160px]">
              {scenarioLabel}
            </div>
            <div className="font-mono tabular-nums whitespace-nowrap">
              <span className="text-slate-400">Faults </span>
              <span className="font-semibold text-rose-400">
                {activeFaultsAtTick.length}
              </span>
            </div>
            <div className="font-mono tabular-nums whitespace-nowrap">
              <span className="text-slate-400">Failed/Crit </span>
              <span className="font-semibold text-orange-400">
                {failedOrCriticalCount}
              </span>
            </div>
            <div className="font-mono tabular-nums whitespace-nowrap">
              <span className="text-slate-400">Avail </span>
              <span className="font-semibold text-emerald-400">
                {snapshot.essentialServiceAvailability.toFixed(1)}%
              </span>
            </div>
            {generatorStateList.length > 0 && (
              <div
                className="font-mono tabular-nums whitespace-nowrap"
                title={generatorStateList
                  .map((g) => `${g.nodeCode}: ${g.status} — ${g.reason}`)
                  .join(' | ')}
              >
                <span className="text-slate-400">Gen </span>
                <span
                  className={`font-semibold ${
                    activeGenCount > 0 ? 'text-cyan-400' : 'text-slate-300'
                  }`}
                >
                  {generatorStateList
                    .map(
                      (g) =>
                        `${g.nodeCode} (${
                          g.status === 'ACTIVE'
                            ? 'Active'
                            : g.status === 'NO_LONGER_REQUIRED'
                            ? 'No longer required'
                            : 'Unavailable'
                        })`
                    )
                    .join(', ')}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onSaveRun}
              disabled={savingRun}
              className="flex items-center gap-1 rounded border border-slate-700 bg-[#0B111B] px-2 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/50 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              {savingRun ? 'Saving...' : 'Save Current Simulation'}
            </button>

            <button
              type="button"
              onClick={() => setInspectorOpen((o) => !o)}
              className="flex items-center gap-1 rounded border border-slate-700 bg-[#0B111B] px-2 py-1 text-xs font-medium text-cyan-300 hover:border-cyan-500/50 whitespace-nowrap"
            >
              {inspectorOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              {inspectorOpen ? 'Hide Inspector' : 'Inspect'}
            </button>
          </div>
        </div>

        {/* 2. Search, Category Visibility & Health Overlay Modes Bar */}
        <div className="shrink-0 flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#111827] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Smart Infrastructure Search */}
            <div className="relative w-full sm:w-64">
              <div className="flex items-center rounded-md border border-slate-700 bg-[#0B111B] px-2.5 py-1">
                <Search className="h-3.5 w-3.5 text-slate-400 mr-2 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchResults.length > 0) {
                      handleSelectAndFocusNode(searchResults[0].id);
                    }
                  }}
                  placeholder="Search node name, ID, category..."
                  aria-label="Search infrastructure nodes"
                  className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-slate-400 hover:text-slate-200 ml-1"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-md border border-slate-700 bg-[#0E1624] shadow-xl">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectAndFocusNode(res.id);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-800/80"
                    >
                      <span className="truncate text-slate-200">
                        <span className="font-mono font-semibold text-cyan-400 mr-1.5">
                          {res.code}
                        </span>
                        {res.name}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-slate-400 shrink-0">
                        {res.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Category Visibility Toggles */}
            <div className="flex flex-wrap items-center gap-1">
              {ALL_CATEGORIES.map((cat) => {
                const active = visibleCategories.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-slate-100 border border-slate-700'
                        : 'bg-[#0B111B] text-slate-500 border border-slate-800/60 hover:text-slate-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Infrastructure Health Overlays */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {OVERLAY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setOverlayMode(m.id)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    overlayMode === m.id
                      ? 'bg-cyan-600 text-white'
                      : 'bg-[#0B111B] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
            <div className="hidden xl:block text-[11px] text-slate-400 truncate">
              {OVERLAY_MODES.find((m) => m.id === overlayMode)?.description}
            </div>
          </div>
        </div>

        {/* Preview Impact Active Banner */}
        {previewImpact && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-500/50 bg-orange-950/25 px-3 py-2 text-xs">
            <div>
              <span className="font-semibold text-orange-300">
                Pre-Failure Impact Preview: {previewImpact.targetNodeCode} ({previewImpact.targetNodeName}) at {Math.round(previewImpact.severity * 100)}% fault
              </span>
              <span className="ml-2 text-slate-300 font-mono tabular-nums">
                · Direct: {previewImpact.directlyAffectedNodes.length} · Indirect:{' '}
                {previewImpact.indirectlyAffectedNodes.length} · Est. Disruption:{' '}
                {previewImpact.estimatedServiceDisruptionPct}% · Live simulation unchanged
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyPreview}
                className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
              >
                Apply Failure to Simulation
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewImpact(null);
                  setOverlayMode('status');
                }}
                className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Cancel Preview
              </button>
            </div>
          </div>
        )}

        {/* 3. Large Interactive Infrastructure Graph Canvas */}
        <div className="flex-1 min-h-[500px] lg:min-h-0 min-w-0">
          <NetworkGraph
            nodes={nodes}
            edges={edges}
            tickNodeStates={snapshot.nodeStates}
            tickEdgeStates={snapshot.edgeStates}
            selectedNodeId={selectedNode.id}
            onSelectNode={(id) => {
              onSelectNode(id);
              setInspectorOpen(true);
            }}
            repairingNodeIds={repairingNodeIds}
            activeGeneratorNodeIds={effectiveActiveGeneratorNodeIds}
            originFaultNodeIds={activeFaultsAtTick.map((f) => f.nodeId)}
            visibleCategories={visibleCategories}
            overlayMode={overlayMode}
            dependencyFilter={dependencyFilter}
            onChangeDependencyFilter={setDependencyFilter}
            criticalityScores={criticalityScores}
            previewImpact={previewImpact}
            focusRequest={focusRequest}
          />
        </div>

        {/* Collapsible Saved Simulation Runs Footer Drawer (preserves canvas dominance) */}
        <div className="shrink-0 rounded-lg border border-slate-800 bg-[#111827]">
          <button
            type="button"
            onClick={() => setSavedRunsOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-1.5 text-xs hover:bg-slate-800/40"
          >
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              {savedRunsOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
              Saved Simulation Runs
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {history.length} persisted records
            </span>
          </button>
          {savedRunsOpen && (
            <div className="border-t border-slate-800 px-3 py-2 max-h-44 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Click &ldquo;Save Run&rdquo; in the simulation bar to persist snapshots of scenario availability and optimization outcomes.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-1.5 pr-4 font-medium">Scenario</th>
                        <th className="py-1.5 pr-4 font-medium">Faults</th>
                        <th className="py-1.5 pr-4 text-right font-medium">Avg Avail</th>
                        <th className="py-1.5 pr-4 text-right font-medium">Min Floor</th>
                        <th className="py-1.5 pr-4 text-right font-medium">Total Loss</th>
                        <th className="py-1.5 pr-4 font-medium">Best Strategy</th>
                        <th className="py-1.5 text-right font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {history.slice(0, 5).map((h) => (
                        <tr key={h.id} className="hover:bg-slate-800/40">
                          <td className="py-1.5 pr-4 font-medium text-slate-200">
                            {h.scenarioName}
                          </td>
                          <td className="py-1.5 pr-4 font-mono text-slate-300">
                            {h.faultNodes.join(', ') || 'None'}
                          </td>
                          <td className="py-1.5 pr-4 text-right font-mono text-emerald-400 tabular-nums">
                            {h.avgAvailability.toFixed(1)}%
                          </td>
                          <td className="py-1.5 pr-4 text-right font-mono text-amber-400 tabular-nums">
                            {h.minAvailability.toFixed(1)}%
                          </td>
                          <td className="py-1.5 pr-4 text-right font-mono text-slate-200 tabular-nums">
                            {h.totalServiceLoss.toFixed(1)}
                          </td>
                          <td className="py-1.5 pr-4 font-mono text-cyan-400">
                            {h.bestStrategy} (+{h.cascadeAdvantagePct.toFixed(1)}%)
                          </td>
                          <td className="py-1.5 text-right font-mono text-slate-400 tabular-nums">
                            {new Date(h.timestamp).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Full-Height Right Inspection Panel (~395px at reference desktop, independently scrollable) */}
      {inspectorOpen && (
        <aside className="w-full shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800/90 bg-[#0D1522] lg:w-[340px] xl:w-[372px] 2xl:w-[395px] lg:h-full lg:overflow-y-auto overscroll-contain p-4 space-y-3">
          {/* Top Header: ID, Sector, Operational Status, Name & Short Description */}
          <div className="border-b border-slate-800 pb-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-semibold uppercase text-cyan-400">
                {selectedNode.code} · {selectedNode.category}
              </span>
              <span
                className={`font-mono font-semibold ${
                  selectedLive.status === 'OPERATIONAL'
                    ? 'text-emerald-400'
                    : selectedLive.status === 'DEGRADED'
                    ? 'text-amber-400'
                    : selectedLive.status === 'CRITICAL'
                    ? 'text-orange-400'
                    : selectedLive.status === 'FAILED'
                    ? 'text-rose-400'
                    : 'text-cyan-400'
                }`}
              >
                {selectedLive.status} · {Math.round(selectedLive.serviceLevel * 100)}%
              </span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-100">
              {selectedNode.name}
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              {selectedNode.description}
            </p>
          </div>

          {/* 01. OVERVIEW */}
          <div className="border-b border-slate-800/80 pb-2.5">
            <button
              type="button"
              onClick={() => toggleSection('overview')}
              className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-slate-200"
            >
              <span>01. OVERVIEW</span>
              {openSections.overview ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
            {openSections.overview && (
              <div className="mt-2.5 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[11px] text-slate-400">Asset ID / Code</div>
                    <div className="font-mono font-semibold text-cyan-300">
                      {selectedNode.id} ({selectedNode.code})
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Sector &amp; Status</div>
                    <div className="font-mono font-semibold capitalize text-slate-100">
                      {selectedNode.category} · {selectedLive.status.toLowerCase()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Service Output</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      {Math.round(selectedNode.capacity * selectedLive.serviceLevel)} /{' '}
                      {selectedNode.capacity} {selectedNode.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Criticality Score</div>
                    <div className="font-mono font-semibold text-amber-400 tabular-nums">
                      {(criticalityScores[selectedNode.id] ?? selectedNode.criticalityScore).toFixed(1)} / 100
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Population Impact</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      {selectedNode.populationWeight.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Road Access</div>
                    <div className="font-mono font-semibold text-slate-200">
                      {selectedNode.roadAccessNodeId ?? 'Direct Arterial'}
                    </div>
                  </div>
                </div>

                <div className="rounded bg-[#0B111B] p-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    Operational Diagnosis
                  </div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-slate-200">
                    {latestDiagnosis}
                  </div>
                </div>
              </div>
            )}
          </div>

            {/* 02. DEPENDENCIES */}
            <div className="border-b border-slate-800/80 pb-2.5">
              <button
                type="button"
                onClick={() => toggleSection('dependencies')}
                className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-slate-200"
              >
                <span>
                  02. DEPENDENCIES ({upstreamEdges.length}↑ · {directDownstreamEdges.length}↓ ·{' '}
                  {indirectDownstreamNodes.length} ind)
                </span>
                {openSections.dependencies ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.dependencies && (
                <div className="mt-2.5 space-y-2.5 text-[11px]">
                  <div>
                    <div className="font-medium text-slate-300 mb-1">
                      Upstream Inputs ({upstreamEdges.length})
                    </div>
                    {upstreamEdges.length === 0 ? (
                      <div className="text-slate-500">Primary source node (no upstream feeds)</div>
                    ) : (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {upstreamEdges.map((e) => {
                          const src = nodes.find((n) => n.id === e.sourceId);
                          const lvl = Math.round(
                            (snapshot.nodeStates[e.sourceId]?.serviceLevel ?? 1) * 100
                          );
                          return (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => handleSelectAndFocusNode(e.sourceId)}
                              className="flex w-full items-center justify-between rounded bg-[#0B111B] px-2 py-1 text-left hover:bg-slate-800"
                            >
                              <span className="truncate text-slate-300">
                                <span className="font-mono text-cyan-400">
                                  {src?.code}
                                </span>{' '}
                                {src?.name}
                              </span>
                              <span className="ml-2 font-mono text-slate-400 shrink-0 tabular-nums">
                                {e.dependencyType} {Math.round(e.weight * 100)}% · {lvl}%
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-medium text-slate-300 mb-1">
                      Direct Downstream Dependents ({directDownstreamEdges.length})
                    </div>
                    {directDownstreamEdges.length === 0 ? (
                      <div className="text-slate-500">Terminal service node</div>
                    ) : (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {directDownstreamEdges.map((e) => {
                          const dst = nodes.find((n) => n.id === e.targetId);
                          const lvl = Math.round(
                            (snapshot.nodeStates[e.targetId]?.serviceLevel ?? 1) * 100
                          );
                          return (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => handleSelectAndFocusNode(e.targetId)}
                              className="flex w-full items-center justify-between rounded bg-[#0B111B] px-2 py-1 text-left hover:bg-slate-800"
                            >
                              <span className="truncate text-slate-300">
                                <span className="font-mono text-cyan-400">
                                  {dst?.code}
                                </span>{' '}
                                {dst?.name}
                              </span>
                              <span className="ml-2 font-mono text-slate-400 shrink-0 tabular-nums">
                                {e.dependencyType} {Math.round(e.weight * 100)}% · {lvl}%
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-medium text-slate-300 mb-1">
                      Indirect Dependents ({indirectDownstreamNodes.length})
                    </div>
                    {indirectDownstreamNodes.length === 0 ? (
                      <div className="text-slate-500">No multi-hop downstream assets</div>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {indirectDownstreamNodes.map((n) => {
                          const lvl = Math.round(
                            (snapshot.nodeStates[n.id]?.serviceLevel ?? 1) * 100
                          );
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleSelectAndFocusNode(n.id)}
                              className="rounded border border-slate-800 bg-[#0B111B] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 tabular-nums"
                              title={n.name}
                            >
                              {n.code} {lvl}%
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-medium text-slate-300 mb-1">
                      Critical Paths ({criticalChains.length})
                    </div>
                    {criticalChains.length === 0 ? (
                      <div className="text-slate-500">No critical edges attached</div>
                    ) : (
                      <div className="space-y-1">
                        {criticalChains.map((ch, idx) => (
                          <div
                            key={`${ch.direction}-${idx}`}
                            className="flex items-center justify-between rounded bg-[#0B111B] px-2 py-1 font-mono text-[10px] text-slate-300"
                          >
                            <span className="truncate">{ch.label}</span>
                            <span className="ml-2 shrink-0 text-[9px] uppercase text-blue-400">
                              {ch.direction === 'downstream' ? 'out' : 'in'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 03. PERFORMANCE & RESERVES */}
            <div className="border-b border-slate-800/80 pb-2.5">
              <button
                type="button"
                onClick={() => toggleSection('performance')}
                className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-slate-200"
              >
                <span>03. PERFORMANCE &amp; RESERVES</span>
                {openSections.performance ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.performance && (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-400">Capacity / Demand</div>
                    <div
                      className={`font-mono font-semibold tabular-nums ${
                        utilisationPct > 100 ? 'text-rose-400' : 'text-slate-100'
                      }`}
                    >
                      {Math.round(selectedNode.capacity * selectedLive.serviceLevel)} /{' '}
                      {selectedNode.currentDemand} {selectedNode.unit} ({utilisationPct}%)
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Upstream Health</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      {upstreamHealthAvg}% (P {Math.round(selectedLive.powerSatisfaction * 100)}% · W{' '}
                      {Math.round(selectedLive.waterSatisfaction * 100)}%)
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Failure Threshold</div>
                    <div className="font-mono font-semibold text-rose-400 tabular-nums">
                      &le;{Math.round(selectedNode.failureThreshold * 100)}% (Crit &le;{Math.round(selectedNode.criticalThreshold * 100)}%)
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Backup Reserve</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      {Math.round(selectedNode.backupCapacity * 100)}% ·{' '}
                      {selectedLive.backupRemaining}/{selectedNode.backupDurationTicks}t
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Recovery Duration</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      {selectedNode.recoveryDuration} ticks
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Repair Cost</div>
                    <div className="font-mono font-semibold text-slate-100 tabular-nums">
                      ₹{selectedNode.repairCost} Lakhs ({selectedNode.sparePartsRequired}sp)
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-[11px] text-slate-400">Portable Generator</div>
                    <div
                      className={`font-mono font-semibold ${
                        selectedGenState?.status === 'ACTIVE'
                          ? 'text-cyan-400'
                          : selectedGenState?.status === 'NO_LONGER_REQUIRED'
                          ? 'text-emerald-400'
                          : selectedGenState?.status === 'UNAVAILABLE'
                          ? 'text-amber-400'
                          : 'text-slate-300'
                      }`}
                    >
                      {selectedGenState
                        ? `${
                            selectedGenState.status === 'ACTIVE'
                              ? `Active (+${Math.round(selectedGenState.boostApplied * 100)}% power)`
                              : selectedGenState.status === 'NO_LONGER_REQUIRED'
                              ? 'No longer required'
                              : 'Unavailable'
                          } — ${selectedGenState.reason}`
                        : effectiveGeneratorLimit <= 0
                        ? 'Unavailable (0 portable generators allocated)'
                        : portableGenerators.length >= effectiveGeneratorLimit
                        ? `Unavailable (${portableGenerators.length}/${effectiveGeneratorLimit} deployed elsewhere)`
                        : `Not deployed (${effectiveGeneratorLimit - portableGenerators.length}/${effectiveGeneratorLimit} free)`}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 04. FAILURE ANALYSIS */}
            <div className="border-b border-slate-800/80 pb-2.5">
              <button
                type="button"
                onClick={() => toggleSection('failure')}
                className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-slate-200"
              >
                <span>04. FAILURE ANALYSIS</span>
                {openSections.failure ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.failure && (
                <div className="mt-2.5 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-3 gap-2 font-mono text-slate-300 tabular-nums">
                    <div>
                      <span className="block text-slate-500">Degraded</span>
                      &lt;{Math.round(selectedNode.degradedThreshold * 100)}%
                    </div>
                    <div>
                      <span className="block text-slate-500">Critical</span>
                      &le;{Math.round(selectedNode.criticalThreshold * 100)}%
                    </div>
                    <div>
                      <span className="block text-slate-500">Failed</span>
                      &le;{Math.round(selectedNode.failureThreshold * 100)}%
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 rounded bg-[#0B111B] p-2">
                    <div>
                      <div className="text-slate-400">Current Severity</div>
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          currentSeverityPct > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {currentSeverityPct}%{' '}
                        {activeFault
                          ? activeFault.durationTicks > 0
                            ? `(${activeFault.durationTicks}t)`
                            : '(Persistent)'
                          : liveNodeLossPct > 0
                          ? '(Cascade)'
                          : '(Nominal)'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Service Disruption</div>
                      <div className="font-mono font-semibold text-slate-100 tabular-nums">
                        Asset -{liveNodeLossPct}% · City{' '}
                        {(100 - snapshot.essentialServiceAvailability).toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="font-medium text-slate-300 mb-1">
                      Affected Dependencies at T+{clampedTick} ({affectedDependencies.length})
                    </div>
                    {affectedDependencies.length === 0 ? (
                      <div className="text-slate-500">
                        No degraded downstream dependents at current tick
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {affectedDependencies.map((dep) => (
                          <button
                            key={dep.id}
                            type="button"
                            onClick={() => handleSelectAndFocusNode(dep.id)}
                            className="rounded border border-rose-500/30 bg-rose-950/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300 hover:border-rose-400 tabular-nums"
                            title={`${dep.name} (${dep.status})`}
                          >
                            {dep.code} {dep.pct}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {previewImpact && previewImpact.targetNodeId === selectedNode.id && (
                    <div className="rounded border border-orange-500/40 bg-[#0B111B] p-2.5 space-y-1.5">
                      <div className="font-semibold text-orange-300">
                        Hypothetical Preview Summary
                      </div>
                      <div className="font-mono text-slate-300 tabular-nums">
                        City Min Floor: {previewImpact.baselineAvailabilityPct.toFixed(1)}% →{' '}
                        {previewImpact.previewMinAvailabilityPct.toFixed(1)}%
                      </div>
                      <div className="font-mono text-slate-300 tabular-nums">
                        Capacity Reduction: -{previewImpact.capacityReductionPct}%
                      </div>
                      {previewImpact.essentialServicesAtRisk.length > 0 && (
                        <div className="text-slate-300">
                          At Risk:{' '}
                          {previewImpact.essentialServicesAtRisk
                            .map((s) => `${s.code} (${s.minLevel}%)`)
                            .join(', ')}
                        </div>
                      )}
                      {previewImpact.criticalPaths.length > 0 && (
                        <div className="font-mono text-slate-400">
                          Paths: {previewImpact.criticalPaths.join(' | ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 05. INTERVENTION CONTROLS */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection('controls')}
                className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-slate-200"
              >
                <span>05. INTERVENTION CONTROLS</span>
                {openSections.controls ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.controls && (
                <div className="mt-2.5 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400">Recovery Duration</span>
                      <div className="font-mono font-semibold text-slate-100 tabular-nums">
                        {selectedNode.recoveryDuration} ticks
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Est. Repair Cost</span>
                      <div className="font-mono font-semibold text-slate-100 tabular-nums">
                        ₹{selectedNode.repairCost} Lakhs ({selectedNode.sparePartsRequired}sp)
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-300">Failure Severity</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {Math.round(faultSeverity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={faultSeverity}
                      onChange={(e) => setFaultSeverity(Number(e.target.value))}
                      aria-label="Failure severity"
                      className="w-full accent-rose-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-300">Outage Duration</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {outageDuration === 0 ? 'Persistent' : `${outageDuration} ticks`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      step={2}
                      value={outageDuration}
                      onChange={(e) => setOutageDuration(Number(e.target.value))}
                      aria-label="Outage duration ticks"
                      className="w-full accent-amber-500"
                    />
                  </div>

                  <div className="rounded border border-slate-800 bg-[#0B111B] px-2.5 py-1.5 text-[10px] leading-relaxed text-slate-400">
                    <span className="font-semibold text-slate-300">Fault Workflow (1–6): </span>
                    1. Select node · 2. Inspect dependencies · 3. Set severity &amp; duration · 4. Preview impact · 5. Confirm &amp; trigger · 6. Play ticks.
                  </div>

                  <button
                    type="button"
                    onClick={handleStartPreview}
                    className="flex w-full items-center justify-center gap-1.5 rounded border border-amber-500/50 bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-900/40"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview Hypothetical Failure Impact
                  </button>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const trigger = () => {
                          setPreviewImpact(null);
                          onTriggerFault(
                            selectedNode.id,
                            faultSeverity,
                            outageDuration
                          );
                        };
                        if (requestConfirm) {
                          requestConfirm({
                            title: `Confirm Fault Injection on ${selectedNode.code}?`,
                            description: `Inject a ${Math.round(faultSeverity * 100)}% ${
                              outageDuration === 0 ? 'persistent' : `${outageDuration}-tick`
                            } outage on ${selectedNode.name} at T+${clampedTick}.`,
                            consequence:
                              'Live simulation states, downstream dependencies, and resilience metrics will update immediately.',
                            confirmLabel: 'Confirm & Trigger Failure',
                            tone: 'danger',
                            onConfirm: trigger,
                          });
                        } else {
                          trigger();
                        }
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded bg-rose-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {activeFault ? 'Confirm & Update Fault' : 'Confirm & Trigger Failure'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestoreNode(selectedNode.id)}
                      disabled={
                        isCurrentlyRepairing ||
                        (!activeFault && selectedLive.baseHealth >= 0.99)
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isCurrentlyRepairing
                        ? 'Repairing Selected Infrastructure...'
                        : 'Restore Selected Infrastructure'}
                    </button>
                    {onToggleGenerator && (
                      <button
                        type="button"
                        onClick={() => onToggleGenerator(selectedNode.id)}
                        disabled={
                          !isGeneratorDeployedOnSelected &&
                          portableGenerators.length >= effectiveGeneratorLimit
                        }
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-cyan-500/40 bg-[#0B111B] px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                      >
                        {isGeneratorDeployedOnSelected
                          ? 'Recall Portable Generator'
                          : effectiveGeneratorLimit <= 0
                          ? 'Portable Generator Unavailable (0 Allocated)'
                          : portableGenerators.length >= effectiveGeneratorLimit
                          ? `Portable Generator Unavailable (${portableGenerators.length}/${effectiveGeneratorLimit} Used)`
                          : `Deploy Portable Generator (${portableGenerators.length}/${effectiveGeneratorLimit})`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
    </div>
  );
};
