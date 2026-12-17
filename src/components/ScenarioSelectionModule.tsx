import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';
import {
  createInitialCityEdges,
  WORKFLOW_SCENARIOS,
  type WorkflowScenarioPreset,
} from '../engine/cityNetwork.ts';
import { optimizeRecoveryStrategies } from '../engine/optimizer.ts';
import { runCascadeSimulation } from '../engine/simulator.ts';
import type {
  FaultInjection,
  InfraEdge,
  InfraNode,
  ResourceConstraints,
  VulnerabilityDiscoveryResult,
} from '../engine/types.ts';

const BASE_CONSTRAINTS: ResourceConstraints = {
  crewCount: 2,
  crewSkills: {
    electrical: 1,
    hydraulic: 1,
    civil: 1,
    telecom: 1,
    multi: 1,
  },
  sparePartsBudget: 10,
  portableGenerators: 1,
  maxRepairBudget: 85,
  enforceRoadAccess: true,
};
import {
  demoHighlightClass,
  PageDemoBar,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import {
  DisclosureSection,
  PageHeader,
  type ConfirmActionConfig,
} from './WorkflowChrome.tsx';

interface ScenarioSelectionModuleProps {
  nodes: InfraNode[];
  edges?: InfraEdge[];
  activeScenarioId: string;
  activeFaults: FaultInjection[];
  hasUnsavedProgress: boolean;
  vulnerability?: VulnerabilityDiscoveryResult;
  horizonTicks?: number;
  onChangeHorizon?: (h: number) => void;
  onLoadScenario: (id: string) => void;
  onContinueToTwin: () => void;
  onInspectNodeInTwin?: (nodeId: string) => void;
  onInjectVulnerability?: (nodeIds: string[]) => void;
  requestConfirm?: (cfg: ConfirmActionConfig) => void;
}

export const ScenarioSelectionModule: React.FC<ScenarioSelectionModuleProps> = ({
  nodes,
  edges,
  activeScenarioId,
  activeFaults,
  hasUnsavedProgress,
  vulnerability,
  horizonTicks,
  onChangeHorizon,
  onLoadScenario,
  onContinueToTwin,
  onInspectNodeInTwin,
  onInjectVulnerability,
  requestConfirm,
}) => {
  const effectiveEdges = useMemo(
    () => (edges && edges.length > 0 ? edges : createInitialCityEdges()),
    [edges]
  );

  const initialSelected =
    WORKFLOW_SCENARIOS.find((s) => s.id === activeScenarioId)?.id ??
    WORKFLOW_SCENARIOS[1].id;
  const [previewScenarioId, setPreviewScenarioId] =
    useState<string>(initialSelected);
  const [previewTick, setPreviewTick] = useState<number>(6);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(false);

  const selectedPreset: WorkflowScenarioPreset =
    WORKFLOW_SCENARIOS.find((s) => s.id === previewScenarioId) ??
    WORKFLOW_SCENARIOS[0];

  const isAlreadyLoaded = activeScenarioId === selectedPreset.id;

  // Deterministic live preview simulation for the selected scenario
  const previewSim = useMemo(() => {
    return runCascadeSimulation(nodes, effectiveEdges, {
      scenarioId: selectedPreset.id,
      scenarioName: selectedPreset.name,
      horizonTicks: selectedPreset.defaultHorizon,
      faults: selectedPreset.faults,
      repairs: [],
    });
  }, [nodes, effectiveEdges, selectedPreset]);

  const previewCascadeOpt = useMemo(() => {
    if (selectedPreset.faults.length === 0) return null;
    return optimizeRecoveryStrategies(
      nodes,
      effectiveEdges,
      selectedPreset.faults,
      {
        ...BASE_CONSTRAINTS,
        crewCount: selectedPreset.recommendedCrews,
        sparePartsBudget: selectedPreset.recommendedSpareParts,
        portableGenerators: selectedPreset.recommendedPortableGenerators,
      },
      selectedPreset.defaultHorizon
    );
  }, [nodes, effectiveEdges, selectedPreset]);

  const maxPreviewTick = Math.max(0, previewSim.ticks.length - 1);
  const effectiveTick = Math.min(previewTick, maxPreviewTick);

  useEffect(() => {
    if (!previewPlaying) return;
    const id = window.setInterval(() => {
      setPreviewTick((t) => {
        if (t >= maxPreviewTick) {
          setPreviewPlaying(false);
          return t;
        }
        return t + 1;
      });
    }, 650);
    return () => window.clearInterval(id);
  }, [previewPlaying, maxPreviewTick]);

  const snap = previewSim.ticks[effectiveTick];

  const affectedAssets = useMemo(() => {
    return nodes
      .map((n) => {
        const st = snap.nodeStates[n.id];
        return {
          node: n,
          status: st?.status ?? 'OPERATIONAL',
          servicePct: Math.round((st?.serviceLevel ?? 1) * 100),
          isOrigin: selectedPreset.faults.some((f) => f.nodeId === n.id),
        };
      })
      .filter((x) => x.status !== 'OPERATIONAL')
      .sort((a, b) => a.servicePct - b.servicePct);
  }, [nodes, snap.nodeStates, selectedPreset.faults]);

  const dominoEvents = useMemo(
    () => previewSim.timeline.filter((ev) => ev.tick <= effectiveTick).slice(0, 14),
    [previewSim.timeline, effectiveTick]
  );

  const demoBeats: PageDemoBeat[] = useMemo(() => {
    return [
      {
        id: 'scen-select',
        title: 'Choose a Disruption Scenario',
        description:
          'Scenario Simulation lets you stress-test Navapur with curated urban incidents—from normal baseline operations to single-substation Power Cascade and multi-hazard failures.',
        readout: `${WORKFLOW_SCENARIOS.length} curated scenarios ready`,
        highlightTarget: 'list',
        placement: 'right',
      },
      {
        id: 'scen-conditions',
        title: 'Inspect Initial Faults & Resource Envelope',
        description:
          'Select any scenario on the left to inspect its initial failed assets, severity levels, horizon duration, and recommended repair crew and spare parts budget.',
        readout: `${selectedPreset.name} · ${selectedPreset.faults.length} initial fault(s)`,
        highlightTarget: 'conditions',
        placement: 'left',
      },
      {
        id: 'scen-cascade',
        title: 'Preview Cascading Trajectory & Domino Events',
        description:
          'Press Play or scrub the timeline to compare unmitigated service collapse against CASCADE recovery and trace exact domino transitions tick by tick.',
        readout: `T+${effectiveTick}: ${snap.essentialServiceAvailability.toFixed(1)}% avail · ${previewSim.timeline.length} domino events`,
        highlightTarget: 'cascade',
        placement: 'top',
      },
      {
        id: 'scen-affected',
        title: 'Affected Assets & Service Impact',
        description:
          'See every degraded or failed infrastructure asset at the preview tick, along with unmet citizen demand across the city.',
        readout: `${affectedAssets.length} asset(s) impacted at T+${effectiveTick}`,
        highlightTarget: 'affected',
        placement: 'left',
      },
      {
        id: 'scen-load',
        title: 'Load Scenario into Live Workspace',
        description:
          'Click Load Scenario to apply this incident across the 3D Digital Twin, City Overview, Recovery Optimisation, and City Impact & Changes.',
        readout: isAlreadyLoaded ? 'Currently active in workspace' : 'Ready to load',
        highlightTarget: 'conditions',
        placement: 'bottom',
      },
    ];
  }, [
    selectedPreset.name,
    selectedPreset.faults.length,
    effectiveTick,
    snap.essentialServiceAvailability,
    previewSim.timeline.length,
    affectedAssets.length,
    isAlreadyLoaded,
  ]);

  const demo = usePageDemo({
    pageId: 'scenarios',
    beats: demoBeats,
  });

  const handleConfirmLoad = () => {
    if (demo.isActive) demo.skipDemo();
    const runLoad = () => {
      onLoadScenario(selectedPreset.id);
    };

    if (
      requestConfirm &&
      (hasUnsavedProgress || activeFaults.length > 0 || !isAlreadyLoaded)
    ) {
      requestConfirm({
        title: `Load "${selectedPreset.name}" Scenario?`,
        description: `Replace the active simulation (${activeFaults.length} fault(s)) with "${selectedPreset.name}".`,
        consequence: `${selectedPreset.faults.length} initial fault(s), ${selectedPreset.recommendedCrews} repair crew(s), and a ${selectedPreset.defaultHorizon}-tick horizon will be loaded at T+0.`,
        confirmLabel: `Load ${selectedPreset.name} Scenario`,
        tone: selectedPreset.faults.length > 0 ? 'warning' : 'primary',
        onConfirm: runLoad,
      });
    } else {
      runLoad();
    }
  };

  // Trajectory SVG coordinates
  const chartW = 640;
  const chartH = 180;
  const padX = 36;
  const padY = 14;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const toPoints = (ticks: typeof previewSim.ticks) =>
    ticks
      .map((t, i) => {
        const x = padX + (i / Math.max(1, ticks.length - 1)) * innerW;
        const y =
          padY + ((100 - t.essentialServiceAvailability) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const unmitigatedPts = toPoints(previewSim.ticks);
  const cascadePts = previewCascadeOpt
    ? toPoints(previewCascadeOpt.strategies.CASCADE.simulation.ticks)
    : null;
  const markerX =
    padX + (effectiveTick / Math.max(1, previewSim.ticks.length - 1)) * innerW;
  const markerY =
    padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scenario Simulation"
        description="Select a predefined failure scenario, inspect initial conditions, and simulate cascading infrastructure consequences."
        onReplayDemo={demo.replayDemo}
        demoActive={demo.isActive}
        actions={
          <>
            {typeof horizonTicks === 'number' && onChangeHorizon && (
              <label className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs text-[#77796E]">
                <span>Horizon</span>
                <select
                  value={horizonTicks}
                  onChange={(e) => onChangeHorizon(Number(e.target.value))}
                  aria-label="Simulation horizon ticks"
                  className="bg-transparent font-mono font-medium text-[#292D25] focus:outline-none"
                >
                  {[12, 16, 20, 24, 30].map((h) => (
                    <option key={h} value={h}>
                      {h} ticks
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={onContinueToTwin}
              className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
            >
              Open Digital Twin
              <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
            </button>
          </>
        }
      />

      <PageDemoBar
        pageTitle="Scenario Simulation"
        purpose="Test predefined failure events, observe domino propagation tick-by-tick, and load any scenario into the workspace."
        demo={demo}
        beats={demoBeats}
      />

      {/* Row 1: Scenario Selector + Initial Conditions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Scenario List */}
        <div
          data-demo-target="list"
          className={`lg:col-span-5 rounded-md ${demoHighlightClass(
            demo.isHighlighted('list')
          )}`}
        >
          <div className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA] divide-y divide-[#ECEAE0] overflow-hidden">
            {WORKFLOW_SCENARIOS.map((sc) => {
              const isPreviewed = sc.id === selectedPreset.id;
              const isLoaded = sc.id === activeScenarioId;

              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setPreviewPlaying(false);
                    setPreviewScenarioId(sc.id);
                    setPreviewTick(sc.faults.length === 0 ? 0 : 6);
                  }}
                  className={`w-full px-4 py-3.5 text-left transition-colors border-l-2 ${
                    isPreviewed
                      ? 'border-l-[#777B59] bg-[#ECEEE4]'
                      : 'border-l-transparent hover:bg-[#F8F6EF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-medium text-[#292D25]">
                      {sc.name}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
                      {isLoaded && (
                        <span className="text-[#3F6E4F] font-medium">
                          Active
                        </span>
                      )}
                      <span
                        className={
                          sc.faults.length === 0
                            ? 'text-[#3F6E4F]'
                            : 'text-[#A83E3B]'
                        }
                      >
                        {sc.faults.length} fault
                        {sc.faults.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#77796E]">
                    {sc.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Focused Specification Panel */}
        <div
          data-demo-target="conditions"
          className={`lg:col-span-7 rounded-md ${demoHighlightClass(
            demo.isHighlighted('conditions')
          )}`}
        >
          <div className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#ECEAE0] pb-3.5">
              <div>
                <h2 className="text-lg font-medium text-[#292D25]">
                  {selectedPreset.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#77796E]">
                  {selectedPreset.subtitle}
                </p>
              </div>
              {isAlreadyLoaded ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#3F6E4F] shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Loaded in Workspace
                </span>
              ) : (
                <span className="font-mono text-[11px] text-[#929489] shrink-0">
                  Live Preview
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#77796E]">
                  Initial Conditions
                </div>
                <p className="leading-relaxed text-[#292D25]">
                  {selectedPreset.initialConditions}
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#77796E]">
                  Affected Systems
                </div>
                <div className="font-mono text-xs text-[#292D25] leading-relaxed">
                  {selectedPreset.affectedSystems.join(' · ')}
                </div>
              </div>
            </div>

            {/* Configured Faults */}
            <div className="border-t border-[#ECEAE0] pt-3.5 space-y-2">
              <div className="text-[11px] font-medium text-[#77796E]">
                Configured Fault Events ({selectedPreset.faults.length})
              </div>
              {selectedPreset.faults.length === 0 ? (
                <div className="flex items-center gap-2 rounded border border-[#C6DBC9] bg-[#EEF4EF] px-3 py-2 text-xs text-[#3F6E4F]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Nominal baseline — zero initial faults injected.
                </div>
              ) : (
                <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE] bg-[#F8F6EF]">
                  {selectedPreset.faults.map((f) => {
                    const node = nodes.find((n) => n.id === f.nodeId);
                    return (
                      <div
                        key={f.nodeId}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-semibold text-[#292D25] mr-1.5">
                            {node?.code ?? f.nodeId}
                          </span>
                          <span className="text-[#292D25]">
                            {node?.name ?? f.nodeId}
                          </span>
                          {f.label && (
                            <span className="ml-2 text-[11px] text-[#77796E]">
                              — {f.label}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-medium text-[#A83E3B] tabular-nums shrink-0">
                          {Math.round(f.severity * 100)}% @ T+{f.startTick}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Resource Envelope */}
            <div className="grid grid-cols-3 divide-x divide-[#ECEAE0] rounded border border-[#DCD9CE] bg-[#F8F6EF] py-2 text-xs font-mono">
              <div className="px-3">
                <div className="text-[10px] text-[#77796E]">Repair Crews</div>
                <div className="mt-0.5 font-semibold text-[#292D25]">
                  {selectedPreset.recommendedCrews} crews
                </div>
              </div>
              <div className="px-3">
                <div className="text-[10px] text-[#77796E]">Spare Parts</div>
                <div className="mt-0.5 font-semibold text-[#292D25]">
                  {selectedPreset.recommendedSpareParts} units
                </div>
              </div>
              <div className="px-3">
                <div className="text-[10px] text-[#77796E]">Horizon</div>
                <div className="mt-0.5 font-semibold text-[#777B59]">
                  {selectedPreset.defaultHorizon} ticks
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleConfirmLoad}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded bg-[#777B59] px-4 py-2.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors whitespace-nowrap"
              >
                <Cpu className="h-3.5 w-3.5" />
                Load {selectedPreset.name} Scenario
              </button>
              <button
                type="button"
                onClick={onContinueToTwin}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-4 py-2.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
              >
                Open Digital Twin
                <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Live Cascading Consequences (Trajectory + Domino Timeline + Affected Assets) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          data-demo-target="cascade"
          className={`lg:col-span-7 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
            demo.isHighlighted('cascade')
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Cascading Consequences — {selectedPreset.name}
              </h2>
              <p className="text-xs text-[#77796E]">
                Unmitigated failure curve vs. CASCADE recovery across ticks 0–
                {selectedPreset.defaultHorizon}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (demo.isActive) demo.skipDemo();
                  if (effectiveTick >= maxPreviewTick) setPreviewTick(0);
                  setPreviewPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 rounded border border-[#777B59] bg-[#ECEEE4] px-2.5 py-1 text-xs font-medium text-[#292D25] hover:bg-[#E2E5D6] transition-colors whitespace-nowrap"
              >
                {previewPlaying ? (
                  <Pause className="h-3 w-3 text-[#777B59]" />
                ) : (
                  <Play className="h-3 w-3 text-[#777B59]" />
                )}
                {previewPlaying ? 'Pause Simulation' : 'Run Simulation'}
              </button>
              <span className="font-mono text-xs font-medium text-[#292D25] tabular-nums">
                T+{effectiveTick}/{maxPreviewTick}
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-auto rounded border border-[#DCD9CE] bg-[#F8F6EF]"
            role="img"
            aria-label="Scenario cascading availability curve"
          >
            {[0, 25, 50, 75, 100].map((v) => {
              const y = padY + ((100 - v) / 100) * innerH;
              return (
                <g key={v}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="#DCD9CE"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#77796E"
                    fontSize="9"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {v}%
                  </text>
                </g>
              );
            })}

            {cascadePts && (
              <polyline
                fill="none"
                stroke="#3F6E4F"
                strokeWidth="1.8"
                strokeDasharray="5 4"
                points={cascadePts}
              />
            )}
            <polyline
              fill="none"
              stroke="#B66D50"
              strokeWidth="2.3"
              points={unmitigatedPts}
            />
            <line
              x1={markerX}
              y1={padY}
              x2={markerX}
              y2={padY + innerH}
              stroke="#777B59"
              strokeOpacity="0.5"
              strokeDasharray="3 3"
            />
            <circle
              cx={markerX}
              cy={markerY}
              r={4}
              fill="#B66D50"
              stroke="#FFFEFA"
              strokeWidth={1.6}
            />
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-4 text-[#292D25]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-[#B66D50]" />
                Unmitigated ({snap.essentialServiceAvailability.toFixed(1)}% at T+
                {effectiveTick})
              </span>
              {previewCascadeOpt && (
                <span className="flex items-center gap-1.5 text-[#77796E]">
                  <span className="inline-block h-0.5 w-4 border-t border-dashed border-[#3F6E4F]" />
                  With CASCADE (Avg{' '}
                  {previewCascadeOpt.strategies.CASCADE.essentialServiceAvailability.toFixed(
                    1
                  )}
                  %)
                </span>
              )}
            </div>
            <span className="font-mono text-[#77796E] tabular-nums">
              Floor {previewSim.metrics.minAvailability.toFixed(1)}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-[#77796E]">Tick</span>
            <input
              type="range"
              min={0}
              max={maxPreviewTick}
              value={effectiveTick}
              onChange={(e) => {
                if (demo.isActive) demo.skipDemo();
                setPreviewPlaying(false);
                setPreviewTick(Number(e.target.value));
              }}
              aria-label="Scenario preview tick scrubber"
              className="flex-1"
            />
          </div>

          {/* Domino Propagation Timeline */}
          <div className="border-t border-[#ECEAE0] pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#292D25]">
                Domino Propagation Timeline
              </span>
              <span className="font-mono text-[11px] text-[#77796E] tabular-nums">
                {dominoEvents.length} transition
                {dominoEvents.length === 1 ? '' : 's'} up to T+{effectiveTick}
              </span>
            </div>
            {dominoEvents.length === 0 ? (
              <div className="py-3 text-xs text-[#77796E]">
                No cascading transitions triggered up to T+{effectiveTick}.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-[#ECEAE0]">
                {dominoEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#777B59] mr-2">
                        T+{ev.tick}
                      </span>
                      <span className="font-mono font-semibold text-[#292D25] mr-1.5">
                        {ev.nodeCode}
                      </span>
                      <span className="text-[#77796E]">{ev.cause}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#B66D50]">
                      {ev.prevStatus} → {ev.newStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Affected Infrastructure & Services */}
        <section
          data-demo-target="affected"
          className={`lg:col-span-5 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 flex flex-col space-y-3 ${demoHighlightClass(
            demo.isHighlighted('affected')
          )}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Affected Infrastructure &amp; Services
              </h2>
              <p className="text-xs text-[#77796E]">
                Assets disrupted at T+{effectiveTick} ({affectedAssets.length} of{' '}
                {nodes.length})
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#B66D50] tabular-nums">
              {snap.unmetDemandRatio.toFixed(1)}% unmet
            </span>
          </div>

          <div className="divide-y divide-[#ECEAE0] flex-1 max-h-[380px] overflow-y-auto">
            {affectedAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-[#77796E]">
                <CheckCircle2 className="h-5 w-5 text-[#3F6E4F]" />
                <span>All {nodes.length} assets nominal at T+{effectiveTick}.</span>
              </div>
            ) : (
              affectedAssets.map(({ node, status, servicePct, isOrigin }) => {
                const tone =
                  status === 'FAILED'
                    ? 'text-[#A83E3B]'
                    : status === 'CRITICAL'
                    ? 'text-[#B66D50]'
                    : 'text-[#966424]';
                return (
                  <div
                    key={node.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${tone}`} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#292D25]">
                          <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                            {node.code}
                          </span>
                          {node.name}
                        </div>
                        <div className="text-[11px] text-[#77796E]">
                          {isOrigin ? 'Initial fault' : 'Cascaded impact'} ·{' '}
                          {node.category}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className={`text-[11px] font-semibold ${tone}`}>
                        {status}
                      </div>
                      <div className="text-[11px] text-[#77796E]">
                        {servicePct}%
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Consolidated Structural Vulnerability Discovery (from Failure Intelligence) */}
      {vulnerability && (
        <DisclosureSection
          title="Structural Vulnerabilities & Single Points of Failure"
          summary={`${vulnerability.singlePointsOfFailure.length} SPOFs · Top pair loss ${
            vulnerability.dangerousPairs[0]?.combinedServiceLoss.toFixed(0) ?? '0'
          }`}
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
            <div className="space-y-2.5">
              <div className="font-medium text-[#292D25]">
                Top Critical Single Assets
              </div>
              <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE]">
                {vulnerability.topNodes.slice(0, 5).map((item) => (
                  <div
                    key={item.nodeId}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                        {item.code}
                      </span>
                      <span className="text-[#292D25]">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[#B66D50]">
                        Score {item.criticalityScore.toFixed(0)} · {item.downstreamAffectedCount}↓
                      </span>
                      {onInspectNodeInTwin && (
                        <button
                          type="button"
                          onClick={() => onInspectNodeInTwin(item.nodeId)}
                          className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-0.5 text-[11px] text-[#292D25] hover:border-[#777B59]"
                        >
                          Inspect
                        </button>
                      )}
                      {onInjectVulnerability && (
                        <button
                          type="button"
                          onClick={() => onInjectVulnerability([item.nodeId])}
                          className="rounded border border-[#B66D50] bg-[#F8EFEA] px-2 py-0.5 text-[11px] text-[#9D5B40] hover:bg-[#F2E2D9]"
                        >
                          Simulate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-medium text-[#292D25]">
                Most Dangerous Dual-Failure Combinations
              </div>
              <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE]">
                {vulnerability.dangerousPairs.slice(0, 5).map((pair) => (
                  <div
                    key={`${pair.nodeAId}+${pair.nodeBId}`}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-semibold text-[#A83E3B] mr-1.5">
                        {pair.nodeACode} + {pair.nodeBCode}
                      </span>
                      <span className="text-[#77796E]">
                        {pair.criticalFacilitiesAffected} critical facilities
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[#292D25]">
                        Min {pair.minAvailabilityPct.toFixed(0)}%
                      </span>
                      {onInjectVulnerability && (
                        <button
                          type="button"
                          onClick={() =>
                            onInjectVulnerability([pair.nodeAId, pair.nodeBId])
                          }
                          className="rounded border border-[#B66D50] bg-[#F8EFEA] px-2 py-0.5 text-[11px] text-[#9D5B40] hover:bg-[#F2E2D9]"
                        >
                          Simulate Pair
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DisclosureSection>
      )}
    </div>
  );
};
