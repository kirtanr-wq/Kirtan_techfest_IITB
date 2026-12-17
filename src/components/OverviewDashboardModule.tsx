import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Droplets,
  Flame,
  HeartPulse,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Route,
  SkipForward,
  Wrench,
  Zap,
} from 'lucide-react';
import type { PlaybackSpeed } from './DigitalTwinModule.tsx';
import type {
  FaultInjection,
  InfraCategory,
  InfraNode,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  SimulationResult,
} from '../engine/types.ts';

import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface OverviewDashboardModuleProps {
  nodes: InfraNode[];
  simulation: SimulationResult;
  optimization: OptimizationComparisonResult;
  activeStrategy: RecoveryStrategyId;
  scenarioId: string;
  scenarioLabel: string;
  faults: FaultInjection[];
  currentTick: number;
  setCurrentTick: (tick: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: PlaybackSpeed;
  onSelectScenario: (id: string) => void;
  onOpenDigitalTwin: (nodeId?: string) => void;
  onOpenRecoveryOpt: () => void;
  onApplyOptimizedSchedule: () => void;
  onResetScenario: () => void;
  onStartNewSimulation?: () => void;
}

const SECTORS: Array<{
  id: InfraCategory;
  label: string;
}> = [
  { id: 'electricity', label: 'Electricity' },
  { id: 'water', label: 'Water' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'transport', label: 'Transport' },
  { id: 'communication', label: 'Communication' },
  { id: 'emergency', label: 'Emergency Response' },
];

const STRESS_TEST_SHORTCUTS = [
  {
    scenarioId: 'scenario-power-cascade',
    title: 'Grid Collapse',
    badge: 'E-01 220kV',
    description:
      'North Grid 220kV substation trip cascading into distribution, pumping, telecom, and hospitals.',
  },
  {
    scenarioId: 'scenario-multi-failure',
    title: 'Monsoon Multi-Hazard',
    badge: '5 Faults',
    description:
      'Concurrent monsoon surge outages across E-02, W-02, T-01, C-01, and E-04 with constrained crews.',
  },
  {
    scenarioId: 'scenario-simultaneous-critical',
    title: 'Multiple Critical Infrastructure Failures',
    badge: 'E-01 · W-02 · C-01 · T-02',
    description:
      'Simultaneous backbone outage across grid power, water pumping, fiber exchange, and ring road corridor.',
  },
];

function SectorIcon({ category }: { category: InfraCategory }) {
  const cls = 'h-4 w-4 shrink-0';
  switch (category) {
    case 'electricity':
      return <Zap className={`${cls} text-amber-400`} />;
    case 'water':
      return <Droplets className={`${cls} text-sky-400`} />;
    case 'healthcare':
      return <HeartPulse className={`${cls} text-emerald-400`} />;
    case 'transport':
      return <Route className={`${cls} text-slate-300`} />;
    case 'communication':
      return <Radio className={`${cls} text-violet-400`} />;
    case 'emergency':
      return <Flame className={`${cls} text-rose-400`} />;
  }
}

export const OverviewDashboardModule: React.FC<OverviewDashboardModuleProps> = ({
  nodes,
  simulation,
  optimization,
  activeStrategy,
  scenarioId,
  scenarioLabel,
  faults,
  currentTick,
  setCurrentTick,
  isPlaying,
  onTogglePlay,
  onSelectScenario,
  onOpenDigitalTwin,
  onOpenRecoveryOpt,
  onApplyOptimizedSchedule,
  onResetScenario,
  onStartNewSimulation,
}) => {
  const clampedTick = Math.min(currentTick, simulation.ticks.length - 1);
  const snapshot = simulation.ticks[clampedTick];
  const prevSnapshot =
    clampedTick > 0 ? simulation.ticks[clampedTick - 1] : snapshot;

  const resilienceScore = snapshot.essentialServiceAvailability;
  const resilienceDelta = Number(
    (
      snapshot.essentialServiceAvailability -
      prevSnapshot.essentialServiceAvailability
    ).toFixed(1)
  );
  const degradedAndCriticalCount =
    snapshot.counts.DEGRADED + snapshot.counts.CRITICAL;

  const activeOptStrategy = optimization.strategies[activeStrategy];

  // Sector-wise service levels derived directly from current live tick snapshot
  const sectorStats = useMemo(() => {
    return SECTORS.map((sector) => {
      const sectorNodes = nodes.filter((n) => n.category === sector.id);
      const totalPop = sectorNodes.reduce((s, n) => s + n.populationWeight, 0);
      const weightedAvail =
        totalPop > 0
          ? (sectorNodes.reduce(
              (s, n) =>
                s +
                (snapshot.nodeStates[n.id]?.serviceLevel ?? n.serviceLevel) *
                  n.populationWeight,
              0
            ) /
              totalPop) *
            100
          : 100;
      const operationalCount = sectorNodes.filter(
        (n) => snapshot.nodeStates[n.id]?.status === 'OPERATIONAL'
      ).length;
      const failedCount = sectorNodes.filter(
        (n) => snapshot.nodeStates[n.id]?.status === 'FAILED'
      ).length;
      const recoveringCount = sectorNodes.filter(
        (n) => snapshot.nodeStates[n.id]?.status === 'RECOVERING'
      ).length;

      return {
        ...sector,
        availabilityPct: Number(weightedAvail.toFixed(1)),
        operationalCount,
        failedCount,
        recoveringCount,
        totalCount: sectorNodes.length,
      };
    });
  }, [nodes, snapshot.nodeStates]);

  // Active faults currently impacting the network at clampedTick
  const activeFaultList = useMemo(() => {
    return faults
      .filter((f) => {
        const st = snapshot.nodeStates[f.nodeId];
        const withinWindow =
          clampedTick >= f.startTick &&
          (f.durationTicks <= 0 || clampedTick < f.startTick + f.durationTicks);
        return withinWindow && (st ? st.baseHealth < 0.99 : true);
      })
      .map((f) => {
        const node = nodes.find((n) => n.id === f.nodeId);
        const st = snapshot.nodeStates[f.nodeId];
        return {
          ...f,
          code: node?.code ?? f.nodeId,
          name: node?.name ?? f.nodeId,
          status: st?.status ?? 'FAILED',
          servicePct: Math.round((st?.serviceLevel ?? 0) * 100),
        };
      });
  }, [faults, nodes, snapshot.nodeStates, clampedTick]);

  // Timeline events from the live simulation up to clampedTick (most recent first)
  const recentEvents = useMemo(() => {
    return simulation.timeline
      .filter((ev) => ev.tick <= clampedTick)
      .slice()
      .reverse()
      .slice(0, 14)
      .map((ev) => {
        const tickSnap = simulation.ticks[ev.tick];
        const prevTickSnap = ev.tick > 0 ? simulation.ticks[ev.tick - 1] : null;
        const deltaResilience =
          tickSnap && prevTickSnap
            ? Number(
                (
                  tickSnap.essentialServiceAvailability -
                  prevTickSnap.essentialServiceAvailability
                ).toFixed(1)
              )
            : tickSnap
            ? Number((tickSnap.essentialServiceAvailability - 100).toFixed(1))
            : 0;
        return {
          ...ev,
          deltaResilience,
        };
      });
  }, [simulation.timeline, simulation.ticks, clampedTick]);

  // Live Trajectory Chart geometry
  const chartW = 680;
  const chartH = 210;
  const padX = 38;
  const padY = 18;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const toPolylinePoints = (ticks: SimulationResult['ticks']) =>
    ticks
      .map((snap, i) => {
        const x = padX + (i / Math.max(1, ticks.length - 1)) * innerW;
        const y =
          padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const livePoints = toPolylinePoints(simulation.ticks);
  const optPoints = toPolylinePoints(activeOptStrategy.simulation.ticks);

  const markerX =
    padX +
    (clampedTick / Math.max(1, simulation.ticks.length - 1)) * innerW;
  const markerY =
    padY +
    ((100 - snapshot.essentialServiceAvailability) / 100) * innerH;

  const liveAreaPath = useMemo(() => {
    if (simulation.ticks.length === 0) return '';
    const pts = simulation.ticks.map((snap, i) => {
      const x = padX + (i / Math.max(1, simulation.ticks.length - 1)) * innerW;
      const y =
        padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    const lastX = padX + innerW;
    const baseY = padY + innerH;
    return `M ${padX} ${baseY} L ${pts.join(' L ')} L ${lastX.toFixed(1)} ${baseY} Z`;
  }, [simulation.ticks, innerW, innerH]);

  return (
    <div className="space-y-5">
      {/* Stage 01 Contextual Operational Guide */}
      <ModuleContextBanner
        stageLabel="STAGE 01 · OVERVIEW"
        title="Overview Dashboard"
        whatItDoes="Summarises live city resilience, sector-by-sector availability, active faults, and simulation trajectory across Navapur's 24 assets."
        whyNeeded="Establishes your operational baseline before loading a disaster scenario, inspecting network dependencies, or planning crew dispatch."
        whatToDo={
          faults.length === 0
            ? 'All systems are nominal. Start a new disaster scenario in Stage 02 or open the City Digital Twin to inspect baseline connections.'
            : `${faults.length} active fault(s) loaded (${scenarioLabel}). Start a new scenario or continue this simulation in the City Digital Twin.`
        }
        nextStepLabel="Start New Simulation"
        onNextStep={onStartNewSimulation ?? (() => onSelectScenario('scenario-power-cascade'))}
        secondaryActionLabel="Continue Previous Simulation"
        onSecondaryAction={() => onOpenDigitalTwin()}
      />

      {/* Top Simulation Sync Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-slate-100">
              Live City Command Status
            </h2>
            <span className="rounded border border-cyan-500/30 bg-cyan-950/40 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              LIVE ENGINE SYNC
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Active Scenario: <span className="text-slate-200">{scenarioLabel}</span> · Tick{' '}
            <span className="font-mono text-cyan-400 tabular-nums">
              T+{clampedTick}/{simulation.horizonTicks}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex items-center gap-1.5 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap"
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
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Advance One Tick
          </button>

          <button
            type="button"
            onClick={onResetScenario}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Current Simulation
          </button>

          <button
            type="button"
            onClick={() => onOpenDigitalTwin()}
            className="flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-950/30 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-950/60 whitespace-nowrap"
          >
            Open City Digital Twin
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* A. CITY RESILIENCE SUMMARY */}
      <section aria-label="City Resilience Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            City Resilience Score
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span
              className={`text-2xl font-bold ${
                resilienceScore >= 85
                  ? 'text-emerald-400'
                  : resilienceScore >= 60
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            >
              {resilienceScore.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">/ 100</span>
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
            {resilienceDelta === 0
              ? 'Steady this tick'
              : resilienceDelta > 0
              ? `+${resilienceDelta}% recovering`
              : `${resilienceDelta}% this tick`}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            Essential Service Avail.
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-400 tabular-nums">
            {snapshot.essentialServiceAvailability.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
            Min {simulation.metrics.minAvailability.toFixed(1)}% · Avg{' '}
            {simulation.metrics.avgAvailability.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            Operational Nodes
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-bold text-emerald-400">
              {snapshot.counts.OPERATIONAL}
            </span>
            <span className="text-xs text-slate-500">/ {nodes.length}</span>
          </div>
          <div className="mt-1 font-mono text-[10px] text-cyan-400 tabular-nums">
            {snapshot.counts.RECOVERING > 0
              ? `${snapshot.counts.RECOVERING} recovering`
              : 'Nominal baseline'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            Degraded &amp; Critical
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-400 tabular-nums">
            {degradedAndCriticalCount}
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
            {snapshot.counts.DEGRADED} deg · {snapshot.counts.CRITICAL} crit
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            Failed Nodes
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              snapshot.counts.FAILED > 0 ? 'text-rose-400' : 'text-slate-200'
            }`}
          >
            {snapshot.counts.FAILED}
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
            {activeFaultList.length} direct fault{activeFaultList.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">
            Unmet Demand
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              snapshot.unmetDemandRatio > 15
                ? 'text-rose-400'
                : snapshot.unmetDemandRatio > 0
                ? 'text-amber-400'
                : 'text-emerald-400'
            }`}
          >
            {snapshot.unmetDemandRatio.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
            Disruption {snapshot.populationWeightedDisruption.toFixed(1)}%
          </div>
        </div>
      </section>

      {/* B. LIVE SIMULATION TRAJECTORY + C. SECTOR SERVICE LEVELS */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* B. Live Simulation Trajectory */}
        <section className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <Activity className="h-4 w-4 text-cyan-400" />
                Live Simulation Trajectory
              </h2>
              <p className="text-xs text-slate-400">
                City resilience &amp; essential service availability across ticks 0–{simulation.horizonTicks}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {faults.length > 0 && (
                <button
                  type="button"
                  onClick={onApplyOptimizedSchedule}
                  className="flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-950/60 whitespace-nowrap"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  Execute {activeStrategy} Recovery Plan
                </button>
              )}
              <button
                type="button"
                onClick={onOpenRecoveryOpt}
                className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap"
              >
                Open Recovery Optimisation
              </button>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-auto rounded border border-slate-800/80 bg-[#080D15]"
            role="img"
            aria-label="Live City Resilience and Essential Service Availability Trajectory"
          >
            <defs>
              <linearGradient id="overview-resilience-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 25, 50, 75, 100].map((val) => {
              const y = padY + ((100 - val) / 100) * innerH;
              return (
                <g key={val}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="rgba(148,163,184,0.12)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {/* Area fill under live resilience curve */}
            {liveAreaPath && (
              <path d={liveAreaPath} fill="url(#overview-resilience-fill)" />
            )}

            {/* Optimised recovery comparison trajectory */}
            <polyline
              fill="none"
              stroke="#10b981"
              strokeWidth="1.8"
              strokeDasharray="5 4"
              strokeOpacity="0.8"
              points={optPoints}
            />

            {/* Authoritative live twin resilience trajectory */}
            <polyline
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.4"
              points={livePoints}
            />

            {/* Current simulation tick vertical indicator + live marker */}
            <line
              x1={markerX}
              y1={padY}
              x2={markerX}
              y2={padY + innerH}
              stroke="rgba(34, 211, 238, 0.45)"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
            <circle
              cx={markerX}
              cy={markerY}
              r={4.5}
              fill="#22d3ee"
              stroke="#080D15"
              strokeWidth={1.8}
            />
          </svg>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex items-center gap-1.5 text-slate-200">
                  <span className="inline-block h-0.5 w-4 bg-cyan-400" />
                  Live Resilience ({resilienceScore.toFixed(1)}% @ T+{clampedTick})
                </span>
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="inline-block h-0.5 w-4 border-t border-dashed border-emerald-400" />
                  {activeStrategy} Optimised Plan (Avg{' '}
                  {activeOptStrategy.essentialServiceAvailability.toFixed(1)}%)
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                Recovery Est: {activeOptStrategy.totalRecoveryTime}t
              </span>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                Scrub Tick
              </span>
              <input
                type="range"
                min={0}
                max={simulation.horizonTicks}
                value={clampedTick}
                onChange={(e) => setCurrentTick(Number(e.target.value))}
                aria-label="Dashboard simulation tick scrubber"
                className="flex-1 accent-cyan-500"
              />
              <span className="font-mono text-xs font-semibold text-cyan-400 tabular-nums w-16 text-right">
                T+{clampedTick}/{simulation.horizonTicks}
              </span>
            </div>
          </div>
        </section>

        {/* C. SECTOR SERVICE LEVELS */}
        <section className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Sector Service Levels
              </h2>
              <p className="text-xs text-slate-400">
                Live population-weighted availability &amp; asset counts at T+{clampedTick}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {sectorStats.map((sec) => {
              const barColor =
                sec.availabilityPct >= 85
                  ? 'bg-emerald-500'
                  : sec.availabilityPct >= 60
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              const textColor =
                sec.availabilityPct >= 85
                  ? 'text-emerald-400'
                  : sec.availabilityPct >= 60
                  ? 'text-amber-400'
                  : 'text-rose-400';

              return (
                <div
                  key={sec.id}
                  className="rounded-md border border-slate-800/80 bg-[#0B111B] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-200">
                      <SectorIcon category={sec.id} />
                      {sec.label}
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-[11px] text-slate-400">
                        {sec.operationalCount}/{sec.totalCount} operational
                        {sec.failedCount > 0 ? (
                          <span className="text-rose-400">
                            {' '}
                            · {sec.failedCount} failed
                          </span>
                        ) : sec.recoveringCount > 0 ? (
                          <span className="text-cyan-400">
                            {' '}
                            · {sec.recoveringCount} rec
                          </span>
                        ) : null}
                      </span>
                      <span className={`font-semibold ${textColor}`}>
                        {sec.availabilityPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                      style={{
                        width: `${Math.max(2, Math.min(100, sec.availabilityPct))}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* D. QUICK DISASTER STRESS TESTS + E. RECENT SIMULATION ACTIVITY */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* D. Quick Disaster Stress Tests */}
        <section className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Quick Disaster Stress Tests
            </h2>
            <p className="text-xs text-slate-400">
              Launch real fault scenarios across the simulation engine and inspect propagation
            </p>
          </div>

          <div className="space-y-2.5">
            {STRESS_TEST_SHORTCUTS.map((item) => {
              const active = scenarioId === item.scenarioId;
              return (
                <button
                  key={item.scenarioId}
                  type="button"
                  onClick={() => onSelectScenario(item.scenarioId)}
                  className={`w-full rounded-md border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-cyan-500/40 bg-cyan-950/30'
                      : 'border-slate-800 bg-[#0B111B] hover:border-slate-700 hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {item.title}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        active
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* E. Recent Simulation Activity */}
        <section className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Recent Simulation Activity
              </h2>
              <p className="text-xs text-slate-400">
                Active faults, dependency cascades, and node recovery events up to T+{clampedTick}
              </p>
            </div>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {activeFaultList.length} active faults · {recentEvents.length} events
            </span>
          </div>

          {/* Active Direct Fault Pills */}
          {activeFaultList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeFaultList.map((f) => (
                <button
                  key={f.nodeId}
                  type="button"
                  onClick={() => onOpenDigitalTwin(f.nodeId)}
                  className="inline-flex items-center gap-1.5 rounded border border-rose-500/35 bg-rose-950/30 px-2 py-1 text-[11px] font-mono text-rose-200 hover:bg-rose-950/60"
                  title="Inspect faulted node in City Digital Twin"
                >
                  <span className="font-semibold">{f.code}</span>
                  <span className="text-rose-300/80">
                    {Math.round(f.severity * 100)}% fault (T+{f.startTick})
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Event Stream */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/70 rounded-md border border-slate-800/80 bg-[#0B111B]">
            {recentEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-slate-400 px-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 mb-1.5" />
                <span>
                  All 24 infrastructure assets are currently operating within nominal parameters at T+{clampedTick}.
                </span>
              </div>
            ) : (
              recentEvents.map((ev) => {
                const isRecovery =
                  ev.newStatus === 'RECOVERING' || ev.newStatus === 'OPERATIONAL';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onOpenDigitalTwin(ev.nodeId)}
                    className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-xs hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-semibold text-cyan-400 tabular-nums">
                          T+{ev.tick}
                        </span>
                        {isRecovery ? (
                          <Wrench className="h-3 w-3 text-cyan-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-100">
                          {ev.nodeCode}
                        </span>
                        <span className="text-slate-400 truncate">
                          {ev.nodeName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300">{ev.cause}</p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div
                        className={`text-[11px] font-semibold ${
                          ev.newStatus === 'OPERATIONAL'
                            ? 'text-emerald-400'
                            : ev.newStatus === 'RECOVERING'
                            ? 'text-cyan-400'
                            : ev.newStatus === 'FAILED'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {ev.prevStatus} → {ev.newStatus}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {ev.deltaResilience > 0
                          ? `+${ev.deltaResilience}% res`
                          : ev.deltaResilience < 0
                          ? `${ev.deltaResilience}% res`
                          : `-${ev.serviceImpactPct.toFixed(1)}% pop`}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
