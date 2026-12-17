import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Droplets,
  Flame,
  HeartPulse,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Route,
  SkipForward,
  Sliders,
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
import {
  demoHighlightClass,
  PageDemoBar,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import { PageHeader } from './WorkflowChrome.tsx';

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
  onOpenResults?: () => void;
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

function SectorIcon({ category }: { category: InfraCategory }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (category) {
    case 'electricity':
      return <Zap className={`${cls} text-[#B66D50]`} />;
    case 'water':
      return <Droplets className={`${cls} text-[#3B6E8C]`} />;
    case 'healthcare':
      return <HeartPulse className={`${cls} text-[#3F6E4F]`} />;
    case 'transport':
      return <Route className={`${cls} text-[#6D6F65]`} />;
    case 'communication':
      return <Radio className={`${cls} text-[#777B59]`} />;
    case 'emergency':
      return <Flame className={`${cls} text-[#A83E3B]`} />;
  }
}

export const OverviewDashboardModule: React.FC<OverviewDashboardModuleProps> = ({
  nodes,
  simulation,
  optimization,
  activeStrategy,
  scenarioLabel,
  faults,
  currentTick,
  setCurrentTick,
  isPlaying,
  onTogglePlay,
  onOpenDigitalTwin,
  onOpenRecoveryOpt,
  onOpenResults,
  onResetScenario,
  onStartNewSimulation,
}) => {
  const activeSim = simulation;
  const activeFaults = faults;
  const activeLabel = scenarioLabel;
  const clampedTick = Math.min(currentTick, activeSim.ticks.length - 1);

  const snapshot = activeSim.ticks[clampedTick];
  const prevSnapshot =
    clampedTick > 0 ? activeSim.ticks[clampedTick - 1] : snapshot;

  const resilienceScore = snapshot.essentialServiceAvailability;
  const resilienceDelta = Number(
    (
      snapshot.essentialServiceAvailability -
      prevSnapshot.essentialServiceAvailability
    ).toFixed(1)
  );
  const degradedAndCriticalCount =
    snapshot.counts.DEGRADED + snapshot.counts.CRITICAL;
  const totalDisrupted = snapshot.counts.FAILED + degradedAndCriticalCount;

  const activeOptStrategy = optimization.strategies[activeStrategy];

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

  const activeFaultList = useMemo(() => {
    return activeFaults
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
  }, [activeFaults, nodes, snapshot.nodeStates, clampedTick]);

  const criticalAffectedAssets = useMemo(() => {
    const statusOrder: Record<string, number> = {
      FAILED: 0,
      CRITICAL: 1,
      DEGRADED: 2,
      RECOVERING: 3,
      OPERATIONAL: 4,
    };
    return nodes
      .map((node) => {
        const st = snapshot.nodeStates[node.id];
        return {
          node,
          status: st?.status ?? 'OPERATIONAL',
          servicePct: Math.round((st?.serviceLevel ?? 1) * 100),
          isOriginFault: activeFaultList.some((f) => f.nodeId === node.id),
        };
      })
      .filter((item) => item.status !== 'OPERATIONAL')
      .sort((a, b) => {
        const rankDiff =
          (statusOrder[a.status] ?? 4) - (statusOrder[b.status] ?? 4);
        if (rankDiff !== 0) return rankDiff;
        return a.servicePct - b.servicePct;
      })
      .slice(0, 8);
  }, [nodes, snapshot.nodeStates, activeFaultList]);

  const lowestSector = useMemo(() => {
    return sectorStats.reduce(
      (min, s) => (s.availabilityPct < min.availabilityPct ? s : min),
      sectorStats[0]
    );
  }, [sectorStats]);

  const demoBeats: PageDemoBeat[] = useMemo(
    () => [
      {
        id: 'overview-status',
        title: 'City-Wide Resilience Summary',
        description:
          'City Overview summarizes Navapur’s live operational health: essential service availability, operational asset count, active disruptions, and unmet citizen demand at the current tick.',
        readout: `${resilienceScore.toFixed(1)}% availability · ${snapshot.counts.OPERATIONAL}/${nodes.length} nominal`,
        highlightTarget: 'kpis',
        placement: 'bottom',
      },
      {
        id: 'overview-controls',
        title: 'Timeline & Navigation Controls',
        description:
          'Use Play, +1 Tick, or Reset to step through the simulation right from here, or jump directly to the Digital Twin, Scenario Simulation, or City Impact & Changes.',
        readout: `Active tick: T+${clampedTick}/${activeSim.horizonTicks}`,
        highlightTarget: 'actions',
        placement: 'bottom',
      },
      {
        id: 'overview-disruptions',
        title: 'Active Faults & Critical Disruptions',
        description:
          'This panel separates origin faults from downstream affected facilities. Clicking any listed facility focuses it directly inside the 3D Digital Twin for inspection.',
        readout: `${activeFaultList.length} fault(s) · ${criticalAffectedAssets.length} affected asset(s)`,
        highlightTarget: 'disruptions',
        placement: 'right',
      },
      {
        id: 'overview-sectors',
        title: 'Six-Sector Service Breakdown',
        description:
          'Population-weighted bars reveal how a disruption in one utility propagates across electricity, water, healthcare, transport, communications, and emergency response.',
        readout: lowestSector
          ? `Most stressed: ${lowestSector.label} (${lowestSector.availabilityPct.toFixed(1)}%)`
          : '6 monitored sectors',
        highlightTarget: 'sectors',
        placement: 'left',
      },
      {
        id: 'overview-purpose',
        title: 'Connecting Overview to Recovery Decisions',
        description:
          'Drag the tick scrubber below the sector bars to watch service levels shift over time—giving decision-makers a single live briefing before optimising crew dispatch.',
        readout: `${activeStrategy} est. recovery ${activeOptStrategy.totalRecoveryTime}t`,
        highlightTarget: 'scrubber',
        placement: 'top',
      },
    ],
    [
      resilienceScore,
      snapshot.counts.OPERATIONAL,
      nodes.length,
      clampedTick,
      activeSim.horizonTicks,
      activeFaultList.length,
      criticalAffectedAssets.length,
      lowestSector,
      activeStrategy,
      activeOptStrategy.totalRecoveryTime,
    ]
  );

  const demo = usePageDemo({
    pageId: 'overview',
    beats: demoBeats,
  });

  return (
    <div className="space-y-6">
      <div
        data-demo-target="actions"
        className={`rounded-md ${demoHighlightClass(demo.isHighlighted('actions'))}`}
      >
        <PageHeader
          title="City Overview"
          description={`${activeLabel} · Tick T+${clampedTick}/${activeSim.horizonTicks} · ${nodes.length} monitored urban assets`}
          onReplayDemo={demo.replayDemo}
          demoActive={demo.isActive}
          actions={
            <>
              <button
                type="button"
                onClick={onTogglePlay}
                className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors whitespace-nowrap"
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
                onClick={() =>
                  setCurrentTick(
                    Math.min(simulation.horizonTicks, currentTick + 1)
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
              >
                <SkipForward className="h-3.5 w-3.5 text-[#77796E]" />
                +1 Tick
              </button>
              <button
                type="button"
                onClick={onResetScenario}
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              {onStartNewSimulation && (
                <button
                  type="button"
                  onClick={onStartNewSimulation}
                  className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] transition-colors whitespace-nowrap"
                >
                  <Sliders className="h-3.5 w-3.5 text-[#77796E]" />
                  Run Scenario
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenDigitalTwin()}
                className="inline-flex items-center gap-1 rounded border border-[#777B59] bg-[#ECEEE4] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:bg-[#E2E5D6] transition-colors whitespace-nowrap"
              >
                Open Digital Twin
                <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
              </button>
            </>
          }
        />
      </div>

      <PageDemoBar
        pageTitle="City Overview"
        purpose="High-level operational status of Navapur’s 24 urban infrastructure assets and 6 essential service sectors."
        demo={demo}
        beats={demoBeats}
      />

      {/* Primary KPI Strip */}
      <section
        aria-label="City Resilience Summary"
        data-demo-target="kpis"
        className={`grid grid-cols-2 lg:grid-cols-4 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] divide-y lg:divide-y-0 lg:divide-x divide-[#ECEAE0] ${demoHighlightClass(
          demo.isHighlighted('kpis')
        )}`}
      >
        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            City Resilience Score
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span
              className={`text-2xl font-semibold ${
                resilienceScore >= 85
                  ? 'text-[#3F6E4F]'
                  : resilienceScore >= 60
                  ? 'text-[#B66D50]'
                  : 'text-[#A83E3B]'
              }`}
            >
              {resilienceScore.toFixed(1)}
            </span>
            <span className="text-xs text-[#929489]">/ 100</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            {resilienceDelta === 0
              ? 'Steady this tick'
              : resilienceDelta > 0
              ? `+${resilienceDelta}% recovering`
              : `${resilienceDelta}% this tick`}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Operational Assets
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#292D25]">
              {snapshot.counts.OPERATIONAL}
            </span>
            <span className="text-xs text-[#929489]">/ {nodes.length}</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            {snapshot.counts.RECOVERING > 0 ? (
              <span className="text-[#3B6E8C]">
                {snapshot.counts.RECOVERING} recovering
              </span>
            ) : (
              'Nominal baseline'
            )}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Active Disruptions
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span
              className={`text-2xl font-semibold ${
                snapshot.counts.FAILED > 0
                  ? 'text-[#A83E3B]'
                  : degradedAndCriticalCount > 0
                  ? 'text-[#B66D50]'
                  : 'text-[#292D25]'
              }`}
            >
              {totalDisrupted}
            </span>
            <span className="text-[11px] text-[#77796E]">
              {snapshot.counts.FAILED} failed · {degradedAndCriticalCount} stressed
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            {activeFaultList.length} direct fault
            {activeFaultList.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Unmet Demand
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
            <span
              className={
                snapshot.unmetDemandRatio > 15
                  ? 'text-[#A83E3B]'
                  : snapshot.unmetDemandRatio > 0
                  ? 'text-[#B66D50]'
                  : 'text-[#3F6E4F]'
              }
            >
              {snapshot.unmetDemandRatio.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            Min {activeSim.metrics.minAvailability.toFixed(1)}% · Avg{' '}
            {activeSim.metrics.avgAvailability.toFixed(1)}%
          </div>
        </div>
      </section>

      {/* Main 2-Column Overview: Active Disruptions + Sector Service Levels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          data-demo-target="disruptions"
          className={`lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 flex flex-col space-y-4 ${demoHighlightClass(
            demo.isHighlighted('disruptions')
          )}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Critical Affected Infrastructure
              </h2>
              <p className="text-xs text-[#77796E]">
                Origin faults and highest-impact cascading disruptions at T+{clampedTick}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenResults && (
                <button
                  type="button"
                  onClick={onOpenResults}
                  className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-[11px] font-medium text-[#292D25] hover:border-[#777B59] transition-colors whitespace-nowrap"
                >
                  City Impact
                </button>
              )}
              <button
                type="button"
                onClick={onOpenRecoveryOpt}
                className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-[11px] font-medium text-[#77796E] hover:border-[#777B59] hover:text-[#292D25] transition-colors whitespace-nowrap"
              >
                Recovery Plan
              </button>
            </div>
          </div>

          {activeFaultList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-y border-[#ECEAE0] py-2.5">
              <span className="text-[11px] font-medium text-[#77796E] mr-1">
                Origin Faults:
              </span>
              {activeFaultList.map((f) => (
                <button
                  key={f.nodeId}
                  type="button"
                  onClick={() => onOpenDigitalTwin(f.nodeId)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#E4BEBC] bg-[#F9ECEB] px-2 py-0.5 text-[11px] font-mono text-[#A83E3B] hover:bg-[#F3DDDB] transition-colors"
                  title="Inspect faulted node in Digital Twin"
                >
                  <span className="font-semibold">{f.code}</span>
                  <span className="text-[#A83E3B]/80">
                    {Math.round(f.severity * 100)}% (T+{f.startTick})
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-[#ECEAE0] flex-1">
            {criticalAffectedAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <CheckCircle2 className="h-5 w-5 text-[#3F6E4F]" />
                <div className="text-xs font-medium text-[#292D25]">
                  All {nodes.length} infrastructure assets are nominal at T+{clampedTick}
                </div>
                <p className="text-[11px] text-[#77796E] max-w-xs">
                  Load a failure scenario or inject a fault in the Digital Twin to inspect cascading impacts.
                </p>
              </div>
            ) : (
              criticalAffectedAssets.map(({ node, status, servicePct, isOriginFault }) => {
                const statusColor =
                  status === 'FAILED'
                    ? 'text-[#A83E3B]'
                    : status === 'CRITICAL'
                    ? 'text-[#B66D50]'
                    : status === 'RECOVERING'
                    ? 'text-[#3B6E8C]'
                    : 'text-[#966424]';
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => onOpenDigitalTwin(node.id)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded text-left text-xs hover:bg-[#F8F6EF] transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${statusColor}`}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#292D25]">
                          <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                            {node.code}
                          </span>
                          {node.name}
                        </div>
                        <div className="text-[11px] text-[#77796E]">
                          {isOriginFault ? 'Direct origin fault' : 'Downstream cascade'} ·{' '}
                          {node.category}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className={`text-[11px] font-semibold ${statusColor}`}>
                        {status}
                      </div>
                      <div className="text-[11px] text-[#77796E]">
                        {servicePct}% output
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <section
          data-demo-target="sectors"
          className={`lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 flex flex-col justify-between space-y-4 ${demoHighlightClass(
            demo.isHighlighted('sectors')
          )}`}
        >
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Sector Service Levels
            </h2>
            <p className="text-xs text-[#77796E]">
              Population-weighted availability across all 6 urban sectors at T+{clampedTick}
            </p>
          </div>

          <div className="divide-y divide-[#ECEAE0] flex-1">
            {sectorStats.map((sec) => {
              const barColor =
                sec.availabilityPct >= 85
                  ? 'bg-[#4D7C5B]'
                  : sec.availabilityPct >= 60
                  ? 'bg-[#B66D50]'
                  : 'bg-[#B54743]';
              const textColor =
                sec.availabilityPct >= 85
                  ? 'text-[#3F6E4F]'
                  : sec.availabilityPct >= 60
                  ? 'text-[#B66D50]'
                  : 'text-[#A83E3B]';

              return (
                <div
                  key={sec.id}
                  className="py-2.5 first:pt-1 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#292D25]">
                      <SectorIcon category={sec.id} />
                      {sec.label}
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-[11px] text-[#77796E]">
                        {sec.operationalCount}/{sec.totalCount}
                        {sec.failedCount > 0 ? (
                          <span className="text-[#A83E3B]">
                            {' '}
                            · {sec.failedCount} failed
                          </span>
                        ) : sec.recoveringCount > 0 ? (
                          <span className="text-[#3B6E8C]">
                            {' '}
                            · {sec.recoveringCount} rec
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={`font-semibold w-12 text-right ${textColor}`}
                      >
                        {sec.availabilityPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE0]">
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

          <div
            data-demo-target="scrubber"
            className={`flex items-center gap-3 border-t border-[#ECEAE0] pt-3 rounded ${demoHighlightClass(
              demo.isHighlighted('scrubber')
            )}`}
          >
            <span className="font-mono text-[11px] text-[#77796E] whitespace-nowrap">
              Tick
            </span>
            <input
              type="range"
              min={0}
              max={simulation.horizonTicks}
              value={Math.min(currentTick, simulation.horizonTicks)}
              onChange={(e) => setCurrentTick(Number(e.target.value))}
              aria-label="Dashboard simulation tick scrubber"
              className="flex-1"
            />
            <span className="font-mono text-xs font-medium text-[#292D25] tabular-nums w-14 text-right">
              T+{clampedTick}/{activeSim.horizonTicks}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
