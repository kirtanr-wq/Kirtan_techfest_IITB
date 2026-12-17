import React, { useCallback, useMemo, useState } from 'react';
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
import type {
  DependencyFilterMode,
  HealthOverlayMode,
} from './NetworkGraph.tsx';
import { NavapurCity3D } from './twin3d/NavapurCity3D.tsx';
import {
  demoHighlightClass,
  PageDemoBar,
  ReplayDemoButton,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import type {
  ConfirmActionConfig,
  WorkflowStageNumber,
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
  repairingNodeIds,
  activeGeneratorNodeIds,
  portableGenerators = [],
  generatorLimit,
  onToggleGenerator,
  criticalityScores,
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
  const [faultSeverity, setFaultSeverity] = useState<number>(0.95);
  const [outageDuration, setOutageDuration] = useState<number>(0);
  const [confirmResetArmed, setConfirmResetArmed] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [focusRequest, setFocusRequest] = useState<{
    nodeId: string;
    nonce: number;
  } | null>(null);

  const [previewImpact, setPreviewImpact] = useState<FailureImpactPreview | null>(
    null
  );

  const [openSections, setOpenSections] = useState<{
    dependencies: boolean;
    details: boolean;
  }>({
    dependencies: false,
    details: false,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const clampedTick = Math.min(currentTick, simulation.ticks.length - 1);
  const snapshot = simulation.ticks[clampedTick];
  const selectedNode =
    nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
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

  const disruptedNowCount =
    snapshot.counts.FAILED +
    snapshot.counts.CRITICAL +
    snapshot.counts.DEGRADED;

  const demoBeats: PageDemoBeat[] = useMemo(() => {
    return [
      {
        id: 'twin-canvas',
        title: 'Live 3D Navapur Digital Twin',
        description: `Explore all ${nodes.length} real infrastructure assets and ${edges.length} directed utility links in interactive 3D (or switch to 2D Schematic). Click any building or drag to orbit the city.`,
        readout: `${nodes.length} assets · ${edges.length} links · ${snapshot.essentialServiceAvailability.toFixed(1)}% avail`,
        highlightTarget: 'canvas',
        placement: 'top',
      },
      {
        id: 'twin-toolbar',
        title: 'Playback & Timeline Scrubbing',
        description:
          'Play, step tick-by-tick (+1 Tick), or scrub across the simulation horizon to watch faults propagate and repairs restore upstream service over time.',
        readout: `Tick T+${clampedTick}/${simulation.horizonTicks} · ${disruptedNowCount} disrupted`,
        highlightTarget: 'toolbar',
        placement: 'bottom',
      },
      {
        id: 'twin-layers',
        title: 'Search, Sectors & Visual Overlays',
        description:
          'Search any asset by code or name, toggle the 6 utility sectors on or off, or switch overlays between Status, Cascade Risk, and Load Stress.',
        readout: `${visibleCategories.size}/6 sectors active`,
        highlightTarget: 'layers',
        placement: 'bottom',
      },
      {
        id: 'twin-inspector',
        title: 'Asset Inspector & Live Interventions',
        description: `Inspect ${selectedNode.code} (${selectedNode.name}) to see its upstream dependencies, preview failure impact, deploy a portable generator, trigger a fault, or restore service immediately.`,
        readout: `${selectedNode.code} · ${selectedLive.status} (${Math.round(selectedLive.serviceLevel * 100)}%)`,
        highlightTarget: 'inspector',
        placement: 'left',
      },
      {
        id: 'twin-next',
        title: 'Save Runs or Open City Impact',
        description:
          'Use Save Run to archive this scenario to Simulation History, or open City Impact & Results for a plain-language breakdown of every change and before-and-after comparison.',
        readout: `${scenarioLabel}`,
        highlightTarget: 'toolbar',
        placement: 'bottom',
      },
    ];
  }, [
    nodes.length,
    edges.length,
    snapshot.essentialServiceAvailability,
    clampedTick,
    simulation.horizonTicks,
    disruptedNowCount,
    visibleCategories.size,
    selectedNode.code,
    selectedNode.name,
    selectedLive.status,
    selectedLive.serviceLevel,
    scenarioLabel,
  ]);

  const handleDemoBeatChange = useCallback((idx: number) => {
    if (idx === 3) {
      setInspectorOpen(true);
    }
  }, []);

  const demo = usePageDemo({
    pageId: 'twin',
    beats: demoBeats,
    onBeatChange: handleDemoBeatChange,
  });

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
    if (demo.isActive) demo.skipDemo();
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
    if (demo.isActive) demo.skipDemo();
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
      ? 'Upstream dependencies operating within nominal thresholds.'
      : `Power ${Math.round(selectedLive.powerSatisfaction * 100)}% · Water ${Math.round(selectedLive.waterSatisfaction * 100)}%.`);

  const utilisationPct = Math.round(
    (selectedNode.currentDemand /
      Math.max(1, selectedNode.capacity * Math.max(0.05, selectedLive.serviceLevel))) *
      100
  );

  const statusToneClass =
    selectedLive.status === 'OPERATIONAL'
      ? 'text-[#3F6E4F]'
      : selectedLive.status === 'DEGRADED'
      ? 'text-[#966424]'
      : selectedLive.status === 'CRITICAL'
      ? 'text-[#B66D50]'
      : selectedLive.status === 'FAILED'
      ? 'text-[#A83E3B]'
      : 'text-[#3B6E8C]';

  return (
    <div className="flex h-full w-full min-w-0 flex-col lg:flex-row lg:overflow-hidden">
      {/* Main Digital Twin Canvas Column */}
      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden p-3.5 gap-2.5">
        {/* Compact Command Bar */}
        <div
          data-demo-target="toolbar"
          className={`shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] px-3.5 py-2 ${demoHighlightClass(
            demo.isHighlighted('toolbar')
          )}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-sm font-medium tracking-tight text-[#292D25] pr-2 border-r border-[#DCD9CE] whitespace-nowrap">
              City Digital Twin
            </h1>

            <button
              type="button"
              onClick={() => {
                if (demo.isActive) demo.skipDemo();
                onTogglePlay();
              }}
              className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-2.5 py-1 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (demo.isActive) demo.skipDemo();
                setCurrentTick(Math.min(simulation.horizonTicks, currentTick + 1));
              }}
              className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-1 text-xs font-medium text-[#292D25] hover:border-[#777B59] whitespace-nowrap shrink-0"
              title="Advance one simulation tick"
            >
              <SkipForward className="h-3.5 w-3.5" />
              +1 Tick
            </button>

            <div className="flex items-center gap-0.5 rounded border border-[#DCD9CE] bg-[#F5F3EB] p-0.5 text-[11px]">
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangePlaybackSpeed(spd)}
                  className={`rounded px-1.5 py-0.5 font-mono transition-colors ${
                    playbackSpeed === spd
                      ? 'bg-[#FFFEFA] text-[#292D25] font-medium shadow-2xs'
                      : 'text-[#77796E] hover:text-[#292D25]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 border-l border-[#DCD9CE] pl-2.5">
              <span className="font-mono text-xs font-medium text-[#292D25] tabular-nums whitespace-nowrap">
                T+{clampedTick}/{simulation.horizonTicks}
              </span>
              <input
                type="range"
                min={0}
                max={simulation.horizonTicks}
                value={clampedTick}
                onChange={(e) => {
                  if (demo.isActive) demo.skipDemo();
                  setCurrentTick(Number(e.target.value));
                }}
                aria-label="Simulation timeline tick"
                className="w-20 xl:w-28"
              />
            </div>

            {!confirmResetArmed ? (
              <button
                type="button"
                onClick={() => {
                  if (demo.isActive) demo.skipDemo();
                  if (requestConfirm) {
                    requestConfirm({
                      title: 'Reset Current Simulation?',
                      description: `Reset ${scenarioLabel} back to T+0 and clear any manual repairs applied during this session.`,
                      consequence:
                        'All manual repairs and timeline progress will return to initial scenario defaults.',
                      confirmLabel: 'Reset Simulation',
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
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-1 text-xs font-medium text-[#77796E] hover:border-[#B66D50] hover:text-[#292D25] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded border border-[#B66D50] bg-[#F8EFEA] px-2 py-0.5 text-[11px]">
                <span className="text-[#9C5338]">Reset?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetArmed(false);
                    setPreviewImpact(null);
                    onResetScenario();
                  }}
                  className="font-semibold text-[#A83E3B] hover:underline px-1"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetArmed(false)}
                  className="text-[#77796E] hover:text-[#292D25] px-1"
                >
                  No
                </button>
              </div>
            )}
          </div>

          {/* Quiet Inline Telemetry + Actions */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
              <span className="text-[#77796E] whitespace-nowrap">
                Faults{' '}
                <strong
                  className={
                    activeFaultsAtTick.length > 0
                      ? 'text-[#A83E3B]'
                      : 'text-[#292D25]'
                  }
                >
                  {activeFaultsAtTick.length}
                </strong>
              </span>
              <span className="text-[#DCD9CE]">·</span>
              <span className="text-[#77796E] whitespace-nowrap">
                Failed/Crit{' '}
                <strong
                  className={
                    failedOrCriticalCount > 0
                      ? 'text-[#B66D50]'
                      : 'text-[#292D25]'
                  }
                >
                  {failedOrCriticalCount}
                </strong>
              </span>
              <span className="text-[#DCD9CE]">·</span>
              <span className="text-[#77796E] whitespace-nowrap">
                Avail{' '}
                <strong
                  className={
                    snapshot.essentialServiceAvailability >= 85
                      ? 'text-[#3F6E4F]'
                      : snapshot.essentialServiceAvailability >= 60
                      ? 'text-[#B66D50]'
                      : 'text-[#A83E3B]'
                  }
                >
                  {snapshot.essentialServiceAvailability.toFixed(1)}%
                </strong>
              </span>
              {generatorStateList.length > 0 && (
                <>
                  <span className="text-[#DCD9CE]">·</span>
                  <span
                    className="whitespace-nowrap"
                    title={generatorStateList
                      .map((g) => `${g.nodeCode}: ${g.status} — ${g.reason}`)
                      .join(' | ')}
                  >
                    <span className="text-[#77796E]">Gen </span>
                    <strong
                      className={
                        activeGenCount > 0 ? 'text-[#777B59]' : 'text-[#77796E]'
                      }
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
                    </strong>
                  </span>
                </>
              )}
            </div>

            {!demo.isActive && <ReplayDemoButton onClick={demo.replayDemo} />}

            {onOpenResults && (
              <button
                type="button"
                onClick={onOpenResults}
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-xs font-medium text-[#292D25] hover:border-[#777B59] whitespace-nowrap"
              >
                City Impact
              </button>
            )}

            <button
              type="button"
              onClick={onSaveRun}
              disabled={savingRun}
              className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-xs font-medium text-[#292D25] hover:border-[#777B59] disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5 text-[#77796E]" />
              {savingRun ? 'Saving...' : 'Save Run'}
            </button>

            <button
              type="button"
              onClick={() => setInspectorOpen((o) => !o)}
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                inspectorOpen
                  ? 'border-[#777B59] bg-[#ECEEE4] text-[#292D25]'
                  : 'border-[#DCD9CE] bg-[#FFFEFA] text-[#77796E] hover:text-[#292D25]'
              }`}
            >
              {inspectorOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              Inspector
            </button>
          </div>
        </div>

        {/* Compact Digital Twin Mini-Demo Bar */}
        <PageDemoBar
          pageTitle="Digital Twin"
          purpose="Interactive 3D architectural model of Navapur visualizing live infrastructure status and cascading dependencies."
          demo={demo}
          beats={demoBeats}
          compact
        />

        {/* Slim Search & Discreet Layer Bar */}
        <div
          data-demo-target="layers"
          className={`shrink-0 flex flex-wrap items-center justify-between gap-2 px-0.5 rounded ${demoHighlightClass(
            demo.isHighlighted('layers')
          )}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative w-56">
              <div className="flex items-center rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1">
                <Search className="h-3.5 w-3.5 text-[#77796E] mr-2 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() =>
                    window.setTimeout(() => setSearchFocused(false), 180)
                  }
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchResults.length > 0) {
                      handleSelectAndFocusNode(searchResults[0].id);
                    }
                  }}
                  placeholder="Find asset..."
                  aria-label="Search infrastructure nodes"
                  className="w-full bg-transparent text-xs text-[#292D25] placeholder:text-[#929489] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[#77796E] hover:text-[#292D25] ml-1"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded border border-[#DCD9CE] bg-[#FFFEFA] shadow-lg">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectAndFocusNode(res.id);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#F5F3EB]"
                    >
                      <span className="truncate text-[#292D25]">
                        <span className="font-mono font-medium text-[#777B59] mr-1.5">
                          {res.code}
                        </span>
                        {res.name}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-[#77796E] shrink-0">
                        {res.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sector Layers */}
            <div className="flex flex-wrap items-center gap-1">
              {ALL_CATEGORIES.map((cat) => {
                const active = visibleCategories.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#DCD9CE] bg-[#FFFEFA] text-[#292D25]'
                        : 'border-transparent bg-transparent text-[#929489] hover:text-[#5C5F54]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden xl:block text-[11px] text-[#77796E] truncate max-w-[240px]">
            Drag to orbit · Scroll to zoom · Click any facility
          </div>
        </div>

        {/* Hypothetical Preview Banner */}
        {previewImpact && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#B66D50] bg-[#F8EFEA] px-3.5 py-2 text-xs">
            <div className="text-[#292D25]">
              <span className="font-medium text-[#9C5338]">
                Preview: {previewImpact.targetNodeCode} (
                {previewImpact.targetNodeName}) at{' '}
                {Math.round(previewImpact.severity * 100)}%
              </span>
              <span className="ml-2 font-mono text-[11px] text-[#77796E] tabular-nums">
                Direct {previewImpact.directlyAffectedNodes.length} · Indirect{' '}
                {previewImpact.indirectlyAffectedNodes.length} · Est. Disruption{' '}
                {previewImpact.estimatedServiceDisruptionPct}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyPreview}
                className="rounded bg-[#A83E3B] px-2.5 py-1 font-medium text-[#FFFEFA] hover:bg-[#8E3230] whitespace-nowrap"
              >
                Apply Failure
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewImpact(null);
                  setOverlayMode('status');
                }}
                className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 font-medium text-[#77796E] hover:text-[#292D25] whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Dominant 3D City Digital Twin Canvas (~80% workspace focus) */}
        <div
          data-demo-target="canvas"
          className={`flex-1 min-h-[540px] lg:min-h-0 min-w-0 rounded-md ${demoHighlightClass(
            demo.isHighlighted('canvas')
          )}`}
        >
          <NavapurCity3D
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
            isPlaying={isPlaying}
          />
        </div>
      </div>

      {/* Compact Right Node Inspector */}
      {inspectorOpen && (
        <aside
          data-demo-target="inspector"
          className={`w-full shrink-0 border-t lg:border-t-0 lg:border-l border-[#DCD9CE] bg-[#FFFEFA] lg:w-[300px] xl:w-[316px] lg:h-full lg:overflow-y-auto overscroll-contain p-3.5 space-y-3.5 ${demoHighlightClass(
            demo.isHighlighted('inspector')
          )}`}
        >
          {/* Asset Header */}
          <div className="border-b border-[#DCD9CE] pb-3.5 space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="uppercase text-[#77796E]">
                {selectedNode.code} · {selectedNode.category}
              </span>
              <span className={`font-semibold tabular-nums ${statusToneClass}`}>
                {selectedLive.status} · {Math.round(selectedLive.serviceLevel * 100)}
                %
              </span>
            </div>
            <h2 className="font-display text-base font-medium text-[#292D25]">
              {selectedNode.name}
            </h2>
            <p className="text-xs leading-relaxed text-[#77796E]">
              {latestDiagnosis}
            </p>
          </div>

          {/* Core Asset Telemetry */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs border-b border-[#DCD9CE] pb-3.5">
            <div>
              <div className="text-[11px] text-[#77796E]">Output / Capacity</div>
              <div className="mt-0.5 font-mono font-medium text-[#292D25] tabular-nums">
                {Math.round(selectedNode.capacity * selectedLive.serviceLevel)} /{' '}
                {selectedNode.capacity} {selectedNode.unit}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#77796E]">Criticality</div>
              <div className="mt-0.5 font-mono font-medium text-[#B66D50] tabular-nums">
                {(
                  criticalityScores[selectedNode.id] ??
                  selectedNode.criticalityScore
                ).toFixed(1)}{' '}
                / 100
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#77796E]">Backup Reserve</div>
              <div className="mt-0.5 font-mono font-medium text-[#292D25] tabular-nums">
                {Math.round(selectedNode.backupCapacity * 100)}% ·{' '}
                {selectedLive.backupRemaining}/{selectedNode.backupDurationTicks}t
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#77796E]">Load Ratio</div>
              <div
                className={`mt-0.5 font-mono font-medium tabular-nums ${
                  utilisationPct > 100 ? 'text-[#A83E3B]' : 'text-[#292D25]'
                }`}
              >
                {utilisationPct}%
              </div>
            </div>
            <div className="col-span-2 pt-1">
              <div className="text-[11px] text-[#77796E]">
                Portable Generator
              </div>
              <div
                className={`mt-0.5 font-mono text-[11px] font-medium ${
                  selectedGenState?.status === 'ACTIVE'
                    ? 'text-[#777B59]'
                    : selectedGenState?.status === 'NO_LONGER_REQUIRED'
                    ? 'text-[#3F6E4F]'
                    : selectedGenState?.status === 'UNAVAILABLE'
                    ? 'text-[#B66D50]'
                    : 'text-[#77796E]'
                }`}
              >
                {selectedGenState
                  ? selectedGenState.status === 'ACTIVE'
                    ? `Active (+${Math.round(selectedGenState.boostApplied * 100)}% power)`
                    : selectedGenState.status === 'NO_LONGER_REQUIRED'
                    ? 'No longer required'
                    : `Unavailable — ${selectedGenState.reason}`
                  : effectiveGeneratorLimit <= 0
                  ? 'None allocated'
                  : portableGenerators.length >= effectiveGeneratorLimit
                  ? `${portableGenerators.length}/${effectiveGeneratorLimit} deployed elsewhere`
                  : `Available (${effectiveGeneratorLimit - portableGenerators.length} free)`}
              </div>
            </div>
          </div>

          {/* Primary Interventions */}
          <div className="space-y-3 border-b border-[#DCD9CE] pb-4 text-xs">
            <div className="font-display text-xs font-medium text-[#292D25]">
              Interventions
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#77796E]">Fault Severity</span>
                  <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#77796E]">Outage Duration</span>
                  <span className="font-mono font-medium text-[#292D25] tabular-nums">
                    {outageDuration === 0
                      ? 'Persistent'
                      : `${outageDuration} ticks`}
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
                  className="w-full"
                />
              </div>
            </div>

            {previewImpact && previewImpact.targetNodeId === selectedNode.id && (
              <div className="rounded border border-[#B66D50]/50 bg-[#F8EFEA] p-2.5 text-[11px] space-y-1">
                <div className="font-medium text-[#9C5338]">
                  Hypothetical Impact
                </div>
                <div className="font-mono text-[#292D25] tabular-nums">
                  Floor {previewImpact.baselineAvailabilityPct.toFixed(1)}% →{' '}
                  {previewImpact.previewMinAvailabilityPct.toFixed(1)}% ·
                  Capacity -{previewImpact.capacityReductionPct}%
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleStartPreview}
                className="flex w-full items-center justify-center gap-1.5 rounded border border-[#DCD9CE] bg-[#F5F3EB] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] transition-colors"
              >
                <Eye className="h-3.5 w-3.5 text-[#77796E]" />
                Preview Impact
              </button>

              <button
                type="button"
                onClick={() => {
                  if (demo.isActive) demo.skipDemo();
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
                      title: `Inject Fault on ${selectedNode.code}?`,
                      description: `Trigger a ${Math.round(faultSeverity * 100)}% ${
                        outageDuration === 0
                          ? 'persistent'
                          : `${outageDuration}-tick`
                      } outage on ${selectedNode.name} at T+${currentTick}.`,
                      consequence:
                        'Live node states, downstream dependencies, and city resilience metrics update immediately.',
                      confirmLabel: 'Trigger Failure',
                      tone: 'danger',
                      onConfirm: trigger,
                    });
                  } else {
                    trigger();
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded bg-[#A83E3B] px-3 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#8E3230] transition-colors whitespace-nowrap"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {activeFault ? 'Update Active Fault' : 'Trigger Failure'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (demo.isActive) demo.skipDemo();
                  onRestoreNode(selectedNode.id);
                }}
                disabled={
                  isCurrentlyRepairing ||
                  (!activeFault && selectedLive.baseHealth >= 0.99)
                }
                className="flex w-full items-center justify-center gap-1.5 rounded bg-[#777B59] px-3 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isCurrentlyRepairing ? 'Repair In Progress' : 'Initiate Repair'}
              </button>

              {onToggleGenerator && (
                <button
                  type="button"
                  onClick={() => {
                    if (demo.isActive) demo.skipDemo();
                    onToggleGenerator(selectedNode.id);
                  }}
                  disabled={
                    !isGeneratorDeployedOnSelected &&
                    portableGenerators.length >= effectiveGeneratorLimit
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {isGeneratorDeployedOnSelected
                    ? 'Recall Portable Generator'
                    : effectiveGeneratorLimit <= 0
                    ? 'No Portable Generators Available'
                    : portableGenerators.length >= effectiveGeneratorLimit
                    ? `All Generators Used (${portableGenerators.length}/${effectiveGeneratorLimit})`
                    : `Deploy Generator (${portableGenerators.length}/${effectiveGeneratorLimit})`}
                </button>
              )}
            </div>
          </div>

          {/* Expandable: Dependencies */}
          <div className="border-b border-[#DCD9CE] pb-3">
            <button
              type="button"
              onClick={() => toggleSection('dependencies')}
              className="flex w-full items-center justify-between text-xs font-medium text-[#292D25]"
            >
              <span>
                Dependencies ({upstreamEdges.length}↑ ·{' '}
                {directDownstreamEdges.length}↓)
              </span>
              {openSections.dependencies ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#77796E]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#77796E]" />
              )}
            </button>

            {openSections.dependencies && (
              <div className="mt-3 space-y-3 text-[11px]">
                <div>
                  <div className="text-[#77796E] mb-1">Upstream Inputs</div>
                  {upstreamEdges.length === 0 ? (
                    <div className="text-[#929489]">Primary source asset</div>
                  ) : (
                    <div className="divide-y divide-[#ECEAE0] border border-[#DCD9CE] rounded">
                      {upstreamEdges.map((e) => {
                        const src = nodes.find((n) => n.id === e.sourceId);
                        const lvl = Math.round(
                          (snapshot.nodeStates[e.sourceId]?.serviceLevel ?? 1) *
                            100
                        );
                        return (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => handleSelectAndFocusNode(e.sourceId)}
                            className="flex w-full items-center justify-between px-2 py-1.5 text-left hover:bg-[#F5F3EB]"
                          >
                            <span className="truncate text-[#292D25]">
                              <span className="font-mono font-medium text-[#777B59] mr-1">
                                {src?.code}
                              </span>
                              {src?.name}
                            </span>
                            <span className="ml-2 font-mono text-[#77796E] shrink-0 tabular-nums">
                              {lvl}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[#77796E] mb-1">Direct Downstream</div>
                  {directDownstreamEdges.length === 0 ? (
                    <div className="text-[#929489]">Terminal service asset</div>
                  ) : (
                    <div className="divide-y divide-[#ECEAE0] border border-[#DCD9CE] rounded">
                      {directDownstreamEdges.map((e) => {
                        const dst = nodes.find((n) => n.id === e.targetId);
                        const lvl = Math.round(
                          (snapshot.nodeStates[e.targetId]?.serviceLevel ?? 1) *
                            100
                        );
                        return (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => handleSelectAndFocusNode(e.targetId)}
                            className="flex w-full items-center justify-between px-2 py-1.5 text-left hover:bg-[#F5F3EB]"
                          >
                            <span className="truncate text-[#292D25]">
                              <span className="font-mono font-medium text-[#777B59] mr-1">
                                {dst?.code}
                              </span>
                              {dst?.name}
                            </span>
                            <span className="ml-2 font-mono text-[#77796E] shrink-0 tabular-nums">
                              {lvl}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {affectedDependencies.length > 0 && (
                  <div>
                    <div className="text-[#77796E] mb-1">
                      Affected Downstream ({affectedDependencies.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      {affectedDependencies.map((dep) => (
                        <button
                          key={dep.id}
                          type="button"
                          onClick={() => handleSelectAndFocusNode(dep.id)}
                          className="rounded border border-[#E6C5C3] bg-[#F9ECEB] px-1.5 py-0.5 text-[#A83E3B] hover:border-[#A83E3B]"
                        >
                          {dep.code} {dep.pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {indirectDownstreamNodes.length > 0 && (
                  <div className="text-[#77796E]">
                    Indirect dependents:{' '}
                    <span className="font-mono text-[#292D25]">
                      {indirectDownstreamNodes.map((n) => n.code).join(', ')}
                    </span>
                  </div>
                )}

                {criticalChains.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[#77796E]">Critical Paths</div>
                    {criticalChains.map((ch, idx) => (
                      <div
                        key={`${ch.direction}-${idx}`}
                        className="font-mono text-[10px] text-[#5C5F54] truncate"
                      >
                        {ch.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Expandable: Technical Specifications */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('details')}
              className="flex w-full items-center justify-between text-xs font-medium text-[#292D25]"
            >
              <span>Engineering Specifications</span>
              {openSections.details ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#77796E]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#77796E]" />
              )}
            </button>

            {openSections.details && (
              <div className="mt-3 space-y-2.5 text-[11px]">
                <p className="leading-relaxed text-[#77796E]">
                  {selectedNode.description}
                </p>
                <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <div>
                    <span className="block text-[#77796E]">Population</span>
                    <span className="text-[#292D25]">
                      {selectedNode.populationWeight.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#77796E]">Road Access</span>
                    <span className="text-[#292D25]">
                      {selectedNode.roadAccessNodeId ?? 'Direct Arterial'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#77796E]">Recovery Time</span>
                    <span className="text-[#292D25]">
                      {selectedNode.recoveryDuration} ticks
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#77796E]">Repair Cost</span>
                    <span className="text-[#292D25]">
                      ₹{selectedNode.repairCost}L (
                      {selectedNode.sparePartsRequired}sp)
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[#77796E]">
                      Thresholds (Deg / Crit / Fail)
                    </span>
                    <span className="text-[#292D25]">
                      &lt;{Math.round(selectedNode.degradedThreshold * 100)}% /
                      &le;
                      {Math.round(selectedNode.criticalThreshold * 100)}% / &le;
                      {Math.round(selectedNode.failureThreshold * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
