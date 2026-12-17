import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  createInitialCityEdges,
  WORKFLOW_SCENARIOS,
} from '../engine/cityNetwork.ts';
import {
  DEFAULT_UNCERTAINTY_CONFIG,
  runMonteCarloUncertainty,
} from '../engine/montecarlo.ts';
import { optimizeRecoveryStrategies } from '../engine/optimizer.ts';
import {
  runCascadeSimulation,
  type RepairActionSchedule,
} from '../engine/simulator.ts';
import type {
  CounterfactualScenarioResult,
  FaultInjection,
  InfraEdge,
  InfraNode,
  MonteCarloSummary,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  ResourceConstraints,
  SimulationResult,
} from '../engine/types.ts';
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

interface RecoveryOptModuleProps {
  nodes: InfraNode[];
  edges?: InfraEdge[];
  scenarioLabel?: string;
  faults: FaultInjection[];
  constraints: ResourceConstraints;
  onChangeConstraints: (next: ResourceConstraints) => void;
  unmitigatedSim?: SimulationResult;
  liveSim?: SimulationResult;
  manualRepairs?: RepairActionSchedule[];
  horizonTicks?: number;
  optimization: OptimizationComparisonResult;
  counterfactuals: CounterfactualScenarioResult[];
  activeStrategy: RecoveryStrategyId;
  onSelectStrategy: (id: RecoveryStrategyId) => void;
  onAddChallengeFault: (nodeId: string, severity: number) => void;
  onRemoveFault: (nodeId: string) => void;
  onExecuteRecoveryPlan?: () => void;
  onOpenResults?: () => void;
  onSaveRun?: () => void;
  savingRun?: boolean;
  onOpenHistory?: () => void;
  onOpenDigitalTwin?: () => void;
  appliedRepairsCount?: number;
  requestConfirm?: (cfg: ConfirmActionConfig) => void;
}

export const RecoveryOptModule: React.FC<RecoveryOptModuleProps> = ({
  nodes,
  edges,
  scenarioLabel = 'Active Scenario',
  faults,
  constraints,
  onChangeConstraints,
  unmitigatedSim,
  liveSim,
  manualRepairs = [],
  horizonTicks = 24,
  optimization,
  counterfactuals,
  activeStrategy,
  onSelectStrategy,
  onAddChallengeFault,
  onRemoveFault,
  onExecuteRecoveryPlan,
  onOpenResults,
  onSaveRun,
  savingRun = false,
  onOpenHistory,
  onOpenDigitalTwin,
  appliedRepairsCount = 0,
  requestConfirm,
}) => {
  const [challengeNodeId, setChallengeNodeId] = useState<string>('W-01');
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const [planCalculatedAt, setPlanCalculatedAt] = useState<string | null>(null);
  const [mcSummary, setMcSummary] = useState<MonteCarloSummary | null>(null);

  const effectiveEdges = useMemo(
    () => (edges && edges.length > 0 ? edges : createInitialCityEdges()),
    [edges]
  );

  const activeOpt = optimization;
  const activeFaults = faults;
  const activeConstraints = constraints;
  const displayedStrategyId: RecoveryStrategyId = activeStrategy;

  const strategiesList: RecoveryStrategyId[] = ['FCFS', 'HDF', 'CASCADE'];
  const activeEval = activeOpt.strategies[displayedStrategyId];
  const cascadeEval = activeOpt.strategies.CASCADE;

  // Derive unmitigated baseline when optional prop isn't passed (e.g., isolated unit tests)
  const effectiveUnmitigatedSim = useMemo(() => {
    if (unmitigatedSim) return unmitigatedSim;
    return runCascadeSimulation(nodes, effectiveEdges, {
      scenarioId: 'unmitigated',
      scenarioName: scenarioLabel,
      horizonTicks,
      faults,
      repairs: [],
    });
  }, [
    unmitigatedSim,
    nodes,
    effectiveEdges,
    faults,
    horizonTicks,
    scenarioLabel,
  ]);

  const effectivePostRecoverySim = useMemo(() => {
    if (manualRepairs.length > 0 && liveSim) return liveSim;
    return activeEval.simulation;
  }, [manualRepairs.length, liveSim, activeEval.simulation]);

  const unmitigatedLast =
    effectiveUnmitigatedSim.ticks[effectiveUnmitigatedSim.ticks.length - 1];
  const recoveredLast =
    effectivePostRecoverySim.ticks[effectivePostRecoverySim.ticks.length - 1];

  const resilienceGainPct = Number(
    (
      effectivePostRecoverySim.metrics.avgAvailability -
      effectiveUnmitigatedSim.metrics.avgAvailability
    ).toFixed(1)
  );
  const serviceLossPrevented = Number(
    Math.max(
      0,
      effectiveUnmitigatedSim.metrics.totalServiceLoss -
        effectivePostRecoverySim.metrics.totalServiceLoss
    ).toFixed(1)
  );

  const restoredAssets = useMemo(() => {
    return nodes
      .map((node) => {
        const unmitLvl = unmitigatedLast.nodeStates[node.id]?.serviceLevel ?? 1;
        const recLvl = recoveredLast.nodeStates[node.id]?.serviceLevel ?? 1;
        const gainPct = Math.round((recLvl - unmitLvl) * 100);
        return {
          node,
          beforePct: Math.round(unmitLvl * 100),
          afterPct: Math.round(recLvl * 100),
          gainPct,
        };
      })
      .filter((x) => x.gainPct > 1)
      .sort((a, b) => b.gainPct - a.gainPct);
  }, [nodes, unmitigatedLast.nodeStates, recoveredLast.nodeStates]);

  const demoBeats: PageDemoBeat[] = useMemo(
    () => [
      {
        id: 'rec-outcomes',
        title: 'Recovery Impact Indicators',
        description:
          'Recovery Optimisation finds the best repair order under real crew, spare parts, budget, and road-access constraints—showing availability gained, final restoration, recovery time, and prevented loss.',
        readout: `${resilienceGainPct >= 0 ? '+' : ''}${resilienceGainPct.toFixed(1)}% availability gain · ${activeEval.totalRecoveryTime}t recovery`,
        highlightTarget: 'outcomes',
        placement: 'bottom',
      },
      {
        id: 'rec-schedule',
        title: 'Repair Priority & Crew Allocation',
        description:
          'CASCADE dispatches specialized crews to upstream bottlenecks first—unlocking downstream water, telecom, and hospital facilities—and recommends portable generator placements.',
        readout: `${activeEval.tasks.length} repair task(s) across ${activeConstraints.crewCount} crew(s)`,
        highlightTarget: 'schedule',
        placement: 'right',
      },
      {
        id: 'rec-comparison',
        title: 'Strategy Comparison (CASCADE vs HDF vs FCFS)',
        description:
          'Switch between CASCADE, Highest-Demand-First (HDF), and First-Come-First-Served (FCFS) to compare how each scheduling rule performs under identical resource limits.',
        readout: `+${activeOpt.cascadeAdvantageVsFcfs.toFixed(1)}% vs FCFS`,
        highlightTarget: 'comparison',
        placement: 'left',
      },
      {
        id: 'rec-restored',
        title: 'Before & After Outcomes & Uncertainty Tools',
        description:
          'Inspect per-asset restoration below, or expand Resource Constraints, Counterfactual What-If Analysis, and Monte Carlo Uncertainty Bounds to stress-test the plan.',
        readout: `${restoredAssets.length} infrastructure asset(s) restored`,
        highlightTarget: 'restored',
        placement: 'top',
      },
      {
        id: 'rec-execute',
        title: 'Execute Plan & Review City Impact',
        description:
          'Click Execute Selected Recovery Plan in the header to apply repairs onto the live Digital Twin, then open Simulation Results to read the complete City Impact & Changes report.',
        readout: `${appliedRepairsCount} repair(s) currently active on twin`,
        highlightTarget: 'recovery-actions',
        placement: 'bottom',
      },
    ],
    [
      resilienceGainPct,
      activeEval.totalRecoveryTime,
      activeEval.tasks.length,
      activeConstraints.crewCount,
      activeOpt.cascadeAdvantageVsFcfs,
      restoredAssets.length,
      appliedRepairsCount,
    ]
  );

  const demo = usePageDemo({
    pageId: 'recovery',
    beats: demoBeats,
  });

  const maxTaskTick = Math.max(
    10,
    ...strategiesList.flatMap((id) =>
      activeOpt.strategies[id].tasks.map((t) => t.endTick)
    )
  );

  // Overlaid SVG comparison chart
  const chartW = 640;
  const chartH = 185;
  const padX = 36;
  const padY = 16;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const buildPolyline = (id: RecoveryStrategyId) =>
    activeOpt.strategies[id].simulation.ticks
      .map((snap, idx, arr) => {
        const x = padX + (idx / Math.max(1, arr.length - 1)) * innerW;
        const y =
          padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const explanations = cascadeEval.explanations;
  const activeExplanation =
    explanations[
      Math.min(selectedStepIdx, Math.max(0, explanations.length - 1))
    ];

  const handleCalculateBestPlan = () => {
    if (demo.isActive) demo.skipDemo();
    onSelectStrategy(optimization.bestStrategy);
    const best = optimization.strategies[optimization.bestStrategy];
    setPlanCalculatedAt(
      `Selected ${best.strategyName} — ${best.essentialServiceAvailability.toFixed(1)}% avg availability (+${optimization.cascadeAdvantageVsFcfs.toFixed(1)}% vs FCFS), ${best.tasks.length} crew task(s).`
    );
  };

  const handleExecuteSelectedPlan = () => {
    if (demo.isActive) demo.skipDemo();
    if (!onExecuteRecoveryPlan || faults.length === 0) return;
    const execute = () => {
      onExecuteRecoveryPlan();
    };
    const realActive = optimization.strategies[activeStrategy];
    if (requestConfirm) {
      requestConfirm({
        title: `Execute ${realActive.strategyName} Recovery Plan?`,
        description: `Deploy ${realActive.tasks.length} scheduled repair task(s) across ${constraints.crewCount} repair crew(s) onto the active Digital Twin simulation.`,
        consequence: `Estimated cost ₹${realActive.totalRepairCost.toFixed(1)}L; restores ${realActive.nodesRestoredCount} asset(s) over ${realActive.totalRecoveryTime} ticks.`,
        confirmLabel: 'Execute Selected Recovery Plan',
        tone: 'primary',
        onConfirm: execute,
      });
    } else {
      execute();
    }
  };

  const handleRunMonteCarlo = () => {
    const summary = runMonteCarloUncertainty(
      nodes,
      effectiveEdges,
      faults,
      constraints,
      {
        ...DEFAULT_UNCERTAINTY_CONFIG,
        trials: 40,
        horizonTicks,
      }
    );
    setMcSummary(summary);
  };

  return (
    <div className="space-y-6">
      <div
        data-demo-target="recovery-actions"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('recovery-actions')
        )}`}
      >
        <PageHeader
          title="Recovery Optimisation"
          description={`${scenarioLabel} · ${activeFaults.length} fault(s) · ${activeEval.strategyName} · Recovery ${
            activeEval.totalRecoveryTime
          }t · Budget ₹${activeEval.totalRepairCost.toFixed(1)}L${
            appliedRepairsCount > 0 ? ` · ${appliedRepairsCount} active on twin` : ''
          }`}
          onReplayDemo={demo.replayDemo}
          demoActive={demo.isActive}
          actions={
            <>
              <button
                type="button"
                onClick={handleCalculateBestPlan}
                className="inline-flex items-center gap-1.5 rounded border border-[#777B59] bg-[#ECEEE4] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:bg-[#E2E5D6] transition-colors whitespace-nowrap"
              >
                <Calculator className="h-3.5 w-3.5 text-[#777B59]" />
                Calculate Best Recovery Plan
              </button>

              {onExecuteRecoveryPlan && (
                <button
                  type="button"
                  disabled={
                    faults.length === 0 ||
                    (optimization.strategies[activeStrategy].tasks.length === 0 &&
                      optimization.strategies[activeStrategy].generatorAssignments
                        .length === 0)
                  }
                  onClick={handleExecuteSelectedPlan}
                  className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Execute Selected Recovery Plan
                </button>
              )}

              {onOpenResults && (
                <button
                  type="button"
                  onClick={onOpenResults}
                  className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] transition-colors whitespace-nowrap"
                >
                  City Impact &amp; Results
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
                </button>
              )}

              {onSaveRun && (
                <button
                  type="button"
                  onClick={onSaveRun}
                  disabled={savingRun}
                  className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5 text-[#77796E]" />
                  {savingRun ? 'Saving...' : 'Save Run'}
                </button>
              )}

              {onOpenDigitalTwin && (
                <button
                  type="button"
                  onClick={onOpenDigitalTwin}
                  className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] transition-colors whitespace-nowrap"
                >
                  Digital Twin
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          }
        />
      </div>

      <PageDemoBar
        pageTitle="Recovery Optimisation"
        purpose="Constrained repair scheduling, strategy benchmarks, counterfactuals, and Monte Carlo resilience analysis."
        demo={demo}
        beats={demoBeats}
      />

      {planCalculatedAt && (
        <div className="rounded-md border border-[#C6DBC9] bg-[#EEF4EF] px-4 py-2.5 text-xs text-[#3F6E4F]">
          {planCalculatedAt}
        </div>
      )}

      {/* Consolidated 4-KPI Recovery Impact Strip */}
      <section
        aria-label="Recovery Outcomes Summary"
        data-demo-target="outcomes"
        className={`grid grid-cols-2 lg:grid-cols-4 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] divide-y lg:divide-y-0 lg:divide-x divide-[#ECEAE0] ${demoHighlightClass(
          demo.isHighlighted('outcomes')
        )}`}
      >
        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Resilience Gain
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#3F6E4F] tabular-nums">
            {resilienceGainPct >= 0 ? '+' : ''}
            {resilienceGainPct.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            Avg {effectiveUnmitigatedSim.metrics.avgAvailability.toFixed(1)}% →{' '}
            {effectivePostRecoverySim.metrics.avgAvailability.toFixed(1)}%
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Final Service Availability
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#292D25] tabular-nums">
            {recoveredLast.essentialServiceAvailability.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            Unmitigated end: {unmitigatedLast.essentialServiceAvailability.toFixed(1)}%
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Recovery Time
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#777B59] tabular-nums">
            {activeEval.totalRecoveryTime} ticks
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            ₹{activeEval.totalRepairCost.toFixed(1)}L · {activeEval.tasks.length} repair
            {activeEval.tasks.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#77796E]">
            Service Loss Prevented
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#3F6E4F] tabular-nums">
            {serviceLossPrevented.toFixed(1)} pts
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#77796E] tabular-nums">
            Unmet demand: {activeEval.unmetDemandPct.toFixed(1)}%
          </div>
        </div>
      </section>

      {/* Primary Row: Recommended Dispatch Schedule + Strategy Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Crew Dispatch Schedule */}
        <section
          data-demo-target="schedule"
          className={`lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
            demo.isHighlighted('schedule')
          )}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Repair Priorities &amp; Crew Allocation ({activeEval.strategyName})
              </h2>
              <p className="text-xs text-[#77796E]">
                {activeEval.generatorAssignments.length > 0
                  ? `Portable generator → ${activeEval.generatorAssignments
                      .map((g) => `${g.nodeCode} (T+${g.tick})`)
                      .join(', ')}`
                  : 'No portable generator deployed in this strategy'}
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#77796E] tabular-nums shrink-0">
              {activeEval.tasks.length} task{activeEval.tasks.length === 1 ? '' : 's'} ·{' '}
              {activeConstraints.crewCount} crew
              {activeConstraints.crewCount === 1 ? '' : 's'}
            </span>
          </div>

          {activeEval.tasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#77796E]">
              {activeEval.unscheduledTasks.length > 0
                ? 'No repair tasks fit within current crew skill, spare-parts, or budget caps.'
                : 'No active faults require crew dispatch.'}
            </div>
          ) : (
            <div className="space-y-3">
              {activeEval.tasks.map((task) => {
                const leftPct = (task.startTick / maxTaskTick) * 100;
                const widthPct = Math.max(8, (task.duration / maxTaskTick) * 100);
                return (
                  <div
                    key={`${task.nodeId}-${task.startTick}`}
                    className="space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#292D25] truncate">
                        <span className="font-mono text-[#777B59] mr-1.5">
                          C{task.crewIndex}
                        </span>
                        {task.nodeCode} · {task.nodeName}
                        {task.roadPenaltyApplied ? (
                          <span className="text-[#B66D50]"> (+2t detour)</span>
                        ) : null}
                      </span>
                      <span className="font-mono text-[11px] text-[#77796E] tabular-nums shrink-0">
                        T+{task.startTick} → T+{task.endTick}
                      </span>
                    </div>
                    <div className="relative h-5 w-full rounded bg-[#F5F3EB] border border-[#DCD9CE]">
                      <div
                        className="absolute top-0.5 bottom-0.5 rounded-sm bg-[#777B59] flex items-center px-2 text-[10px] font-mono text-[#FFFEFA] truncate"
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.min(100 - leftPct, widthPct)}%`,
                        }}
                      >
                        Unlocks:{' '}
                        {task.unlockedDependencies.slice(0, 3).join(', ') ||
                          'Direct'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeEval.unscheduledTasks.length > 0 && (
            <div className="border-t border-[#ECEAE0] pt-3 space-y-2">
              <div className="text-[11px] font-medium text-[#B66D50]">
                Unscheduled Faults ({activeEval.unscheduledTasks.length})
              </div>
              <div className="divide-y divide-[#ECEAE0] rounded border border-[#E0C3B4] bg-[#F8EFEA]">
                {activeEval.unscheduledTasks.map((u) => (
                  <div key={u.nodeId} className="px-3 py-2 text-[11px]">
                    <div className="flex items-center justify-between font-mono text-[#9D5B40]">
                      <span className="font-medium">
                        {u.nodeCode} · {u.nodeName}
                      </span>
                      <span>
                        {u.reason} ({u.requiredSkill})
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#77796E]">{u.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Strategy Comparison & Curve */}
        <section
          data-demo-target="comparison"
          className={`lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
            demo.isHighlighted('comparison')
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Strategy Comparison
              </h2>
              <p className="text-xs text-[#77796E]">
                CASCADE gains +{activeOpt.cascadeAdvantageVsFcfs.toFixed(1)}% vs
                FCFS · +{activeOpt.cascadeAdvantageVsHdf.toFixed(1)}% vs HDF
              </p>
            </div>
            <div className="flex items-center gap-0.5 rounded border border-[#DCD9CE] bg-[#F5F3EB] p-0.5">
              {strategiesList.map((sid) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => {
                    if (demo.isActive) demo.skipDemo();
                    onSelectStrategy(sid);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-mono font-medium transition-colors ${
                    displayedStrategyId === sid
                      ? 'bg-[#777B59] text-[#FFFEFA]'
                      : 'text-[#77796E] hover:text-[#292D25]'
                  }`}
                >
                  {sid}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-1.5 pr-3 font-medium">Strategy</th>
                  <th className="py-1.5 pr-3 text-right font-medium">
                    Avg Avail
                  </th>
                  <th className="py-1.5 pr-3 text-right font-medium">Time</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Cost</th>
                  <th className="py-1.5 text-right font-medium">Total Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {strategiesList.map((sid) => {
                  const st = activeOpt.strategies[sid];
                  const isBest = activeOpt.bestStrategy === sid;
                  const isSelected = displayedStrategyId === sid;
                  return (
                    <tr
                      key={sid}
                      onClick={() => {
                        if (demo.isActive) demo.skipDemo();
                        onSelectStrategy(sid);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#ECEEE4]' : 'hover:bg-[#F8F6EF]'
                      }`}
                    >
                      <td className="py-2 pr-3 font-medium text-[#292D25]">
                        {st.strategyName}
                        {isBest && (
                          <span className="ml-2 font-mono text-[10px] text-[#3F6E4F]">
                            BEST
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold text-[#3F6E4F] tabular-nums">
                        {st.essentialServiceAvailability.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#292D25] tabular-nums">
                        {st.totalRecoveryTime}t
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#77796E] tabular-nums">
                        ₹{st.totalRepairCost.toFixed(1)}L
                      </td>
                      <td className="py-2 text-right font-mono font-medium text-[#292D25] tabular-nums">
                        {st.totalServiceLoss.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-auto rounded border border-[#DCD9CE] bg-[#F8F6EF]"
          >
            {[25, 50, 75, 100].map((v) => {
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
            <polyline
              fill="none"
              stroke="#929489"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              points={buildPolyline('FCFS')}
            />
            <polyline
              fill="none"
              stroke="#B66D50"
              strokeWidth="1.8"
              points={buildPolyline('HDF')}
            />
            <polyline
              fill="none"
              stroke="#777B59"
              strokeWidth="2.4"
              points={buildPolyline('CASCADE')}
            />
          </svg>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#77796E]">
            <span className="flex items-center gap-1.5 text-[#292D25]">
              <span className="inline-block h-0.5 w-4 bg-[#777B59]" /> CASCADE
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-[#B66D50]" /> HDF
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t border-dashed border-[#929489]" />{' '}
              FCFS
            </span>
          </div>
        </section>
      </div>

      {/* Results Row: Before-vs-After Comparison & Restored Infrastructure Services */}
      <div
        data-demo-target="restored"
        className={`grid grid-cols-1 gap-6 lg:grid-cols-12 rounded-md ${demoHighlightClass(
          demo.isHighlighted('restored')
        )}`}
      >
        <section className="lg:col-span-7 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Before &amp; After Operational Outcomes
            </h2>
            <p className="text-xs text-[#77796E]">
              Unmitigated disruption vs. {activeEval.strategyName} recovery across
              the horizon
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#DCD9CE] font-sans text-[11px] text-[#77796E]">
                  <th className="py-2 pr-3 font-medium">Metric</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Unmitigated
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    With Recovery
                  </th>
                  <th className="py-2 text-right font-medium">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#292D25]">
                    Average Service Availability
                  </td>
                  <td className="py-2 pr-3 text-right text-[#B66D50]">
                    {effectiveUnmitigatedSim.metrics.avgAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-[#3F6E4F]">
                    {effectivePostRecoverySim.metrics.avgAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 text-right text-[#3F6E4F]">
                    {resilienceGainPct >= 0 ? '+' : ''}
                    {resilienceGainPct.toFixed(1)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#292D25]">
                    Lowest Availability Floor
                  </td>
                  <td className="py-2 pr-3 text-right text-[#A83E3B]">
                    {effectiveUnmitigatedSim.metrics.minAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 text-right text-[#292D25]">
                    {effectivePostRecoverySim.metrics.minAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 text-right text-[#3F6E4F]">
                    +
                    {Math.max(
                      0,
                      effectivePostRecoverySim.metrics.minAvailability -
                        effectiveUnmitigatedSim.metrics.minAvailability
                    ).toFixed(1)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#292D25]">
                    Final Tick Availability
                  </td>
                  <td className="py-2 pr-3 text-right text-[#B66D50]">
                    {unmitigatedLast.essentialServiceAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-[#3F6E4F]">
                    {recoveredLast.essentialServiceAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2 text-right text-[#3F6E4F]">
                    +
                    {Math.max(
                      0,
                      recoveredLast.essentialServiceAvailability -
                        unmitigatedLast.essentialServiceAvailability
                    ).toFixed(1)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#292D25]">
                    Cumulative Service Loss
                  </td>
                  <td className="py-2 pr-3 text-right text-[#A83E3B]">
                    {effectiveUnmitigatedSim.metrics.totalServiceLoss.toFixed(1)}
                  </td>
                  <td className="py-2 pr-3 text-right text-[#292D25]">
                    {effectivePostRecoverySim.metrics.totalServiceLoss.toFixed(1)}
                  </td>
                  <td className="py-2 text-right text-[#3F6E4F]">
                    -{serviceLossPrevented.toFixed(1)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Infrastructure Services Restored
              </h2>
              <p className="text-xs text-[#77796E]">
                Assets lifted by scheduled repairs &amp; generators
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#3F6E4F] tabular-nums">
              {restoredAssets.length} restored
            </span>
          </div>

          {restoredAssets.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#77796E]">
              <CheckCircle2 className="h-4 w-4 text-[#3F6E4F]" />
              <span>All monitored assets remain at baseline service level.</span>
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-[#ECEAE0] text-xs">
              {restoredAssets.map(({ node, beforePct, afterPct, gainPct }) => (
                <div
                  key={node.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                      {node.code}
                    </span>
                    <span className="text-[#292D25]">{node.name}</span>
                  </div>
                  <div className="shrink-0 font-mono tabular-nums text-[11px]">
                    <span className="text-[#77796E]">
                      {beforePct}% → {afterPct}%
                    </span>
                    <span className="ml-2 font-semibold text-[#3F6E4F]">
                      +{gainPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Collapsible Controls & Advanced Engineering Analysis */}
      <DisclosureSection
        title="Resource Constraints & Active Faults"
        summary={`${constraints.crewCount} crews · ${constraints.sparePartsBudget} spares · ${constraints.portableGenerators} gen · ₹${constraints.maxRepairBudget}L cap`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#77796E]">
              Adjust available repair crews, spare parts, portable generators,
              and budget cap to re-solve the optimal schedule immediately.
            </p>
            <label className="flex items-center gap-2 text-xs text-[#77796E] cursor-pointer">
              <input
                type="checkbox"
                checked={constraints.enforceRoadAccess}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    enforceRoadAccess: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-[#777B59]"
              />
              Enforce damaged road detour penalty (+2 ticks)
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <label className="space-y-1.5">
              <div className="flex justify-between text-[#77796E]">
                <span>Repair Crews</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
                  {constraints.crewCount}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={constraints.crewCount}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    crewCount: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-[#77796E]">
                <span>Spare Parts</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
                  {constraints.sparePartsBudget} units
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={16}
                value={constraints.sparePartsBudget}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    sparePartsBudget: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-[#77796E]">
                <span>Portable Generators</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
                  {constraints.portableGenerators}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                value={constraints.portableGenerators}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    portableGenerators: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-[#77796E]">
                <span>Repair Budget Cap</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
                  ₹{constraints.maxRepairBudget}L
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={140}
                step={5}
                value={constraints.maxRepairBudget}
                onChange={(e) =>
                  onChangeConstraints({
                    ...constraints,
                    maxRepairBudget: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE0] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {faults.length === 0 ? (
                <span className="text-xs text-[#77796E]">
                  No active faults in schedule.
                </span>
              ) : (
                faults.map((f) => {
                  const node = nodes.find((n) => n.id === f.nodeId);
                  return (
                    <button
                      key={f.nodeId}
                      type="button"
                      onClick={() => onRemoveFault(f.nodeId)}
                      title="Remove fault"
                      className="inline-flex items-center gap-1.5 rounded border border-[#E4BEBC] bg-[#F9ECEB] px-2 py-0.5 text-[11px] font-mono text-[#A83E3B] hover:bg-[#F3DDDB]"
                    >
                      <span>
                        {node?.code ?? f.nodeId} ({Math.round(f.severity * 100)}
                        %)
                      </span>
                      <Trash2 className="h-3 w-3" />
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={challengeNodeId}
                onChange={(e) => setChallengeNodeId(e.target.value)}
                className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1 text-xs text-[#292D25]"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onAddChallengeFault(challengeNodeId, 0.9)}
                className="inline-flex items-center gap-1 rounded border border-[#B66D50] bg-[#F8EFEA] px-2.5 py-1 text-xs font-medium text-[#9D5B40] hover:bg-[#F2E2D9] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Fault
              </button>
            </div>
          </div>
        </div>
      </DisclosureSection>

      <DisclosureSection
        title="Decision Rationale — Why CASCADE Selected This Sequence"
        summary={
          explanations.length > 0
            ? `${explanations.length} dispatch decisions`
            : 'No active decisions'
        }
      >
        {!activeExplanation ? (
          <div className="text-xs text-[#77796E]">
            Trigger at least one fault to inspect deterministic decision deltas.
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-1">
              {explanations.map((exp, idx) => (
                <button
                  key={exp.stepIndex}
                  type="button"
                  onClick={() => setSelectedStepIdx(idx)}
                  className={`rounded border px-2 py-1 font-mono text-[11px] ${
                    selectedStepIdx === idx
                      ? 'border-[#777B59] bg-[#ECEEE4] text-[#292D25] font-medium'
                      : 'border-[#DCD9CE] bg-[#FFFEFA] text-[#77796E] hover:text-[#292D25]'
                  }`}
                >
                  #{exp.stepIndex} {exp.selectedNodeCode}
                </button>
              ))}
            </div>

            <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#292D25]">
                  Repair {activeExplanation.selectedNodeCode} —{' '}
                  {activeExplanation.selectedNodeName}
                </span>
                <span className="font-mono font-semibold text-[#3F6E4F] tabular-nums">
                  +{activeExplanation.calculatedServiceBenefit.toFixed(2)}% ESA
                </span>
              </div>
              <div className="font-mono text-[11px] text-[#77796E]">
                Dispatch T+{activeExplanation.decisionTick} · Duration{' '}
                {activeExplanation.repairDuration}t ·{' '}
                {activeExplanation.resourceConsumption}
              </div>
              <ul className="space-y-1 text-[#292D25] list-disc pl-4">
                {activeExplanation.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <div className="border-t border-[#DCD9CE] pt-2 text-[#77796E]">
                <span className="font-medium text-[#292D25]">Trade-off: </span>
                {activeExplanation.tradeOffs}
              </div>
            </div>

            {activeExplanation.alternativesConsidered.length > 0 && (
              <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE]">
                {activeExplanation.alternativesConsidered.map((alt) => (
                  <div
                    key={alt.nodeId}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div>
                      <span className="font-mono font-medium text-[#292D25] mr-1.5">
                        {alt.nodeCode}
                      </span>
                      <span className="text-[#77796E]">
                        {alt.reasonNotSelected}
                      </span>
                    </div>
                    <span className="font-mono text-[#77796E] tabular-nums shrink-0">
                      +{alt.projectedAvailabilityGain.toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </DisclosureSection>

      <DisclosureSection
        title="Counterfactual Analysis — Alternative Resilience Investments"
        summary={`${counterfactuals.length} scenarios`}
      >
        {counterfactuals.length === 0 ? (
          <div className="text-xs text-[#77796E]">
            No active faults to evaluate counterfactual investments.
          </div>
        ) : (
          <div className="divide-y divide-[#ECEAE0]">
            {counterfactuals.map((cf) => (
              <div
                key={cf.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-medium text-[#292D25]">{cf.title}</div>
                  <p className="text-[#77796E]">{cf.description}</p>
                </div>
                <div className="flex items-center gap-5 font-mono text-[11px] tabular-nums shrink-0">
                  <span className="font-semibold text-[#3F6E4F]">
                    -{cf.serviceLossAvoidedPct.toFixed(1)}% loss
                  </span>
                  <span className="text-[#292D25]">
                    Floor {cf.baselineMinAvailability.toFixed(0)}% →{' '}
                    {cf.counterfactualMinAvailability.toFixed(0)}%
                  </span>
                  <span className="text-[#777B59]">
                    {cf.recoveryTicksSaved}t saved
                  </span>
                  <span className="text-[#77796E]">
                    ₹{cf.estimatedInvestmentCost}L
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </DisclosureSection>

      {/* Consolidated Monte Carlo Uncertainty Bounds (retained unique capability from Resilience Lab) */}
      <DisclosureSection
        title="Monte Carlo Uncertainty Bounds"
        summary={
          mcSummary
            ? `P50 ${mcSummary.medianAvailability.toFixed(1)}% · P5 ${mcSummary.worstCaseAvailability.toFixed(1)}%`
            : 'Seeded stochastic risk check'
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[#77796E]">
              Runs 40 seeded stochastic trials varying fault severity (±20%),
              repair duration (±35%), capacity (±15%), backup reliability (85%),
              and crew mobilization delay.
            </p>
            <button
              type="button"
              onClick={handleRunMonteCarlo}
              disabled={faults.length === 0}
              className="rounded border border-[#777B59] bg-[#ECEEE4] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:bg-[#E2E5D6] disabled:opacity-40 whitespace-nowrap"
            >
              Run Monte Carlo Check
            </button>
          </div>

          {mcSummary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEAE0] rounded border border-[#DCD9CE] bg-[#F8F6EF] font-mono tabular-nums">
                <div className="p-3">
                  <div className="font-sans text-[11px] text-[#77796E]">
                    P95 Best Case
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#3F6E4F]">
                    {mcSummary.bestCaseAvailability.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3">
                  <div className="font-sans text-[11px] text-[#77796E]">
                    P50 Median
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#292D25]">
                    {mcSummary.medianAvailability.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3">
                  <div className="font-sans text-[11px] text-[#77796E]">
                    P5 Worst Case
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#A83E3B]">
                    {mcSummary.worstCaseAvailability.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3">
                  <div className="font-sans text-[11px] text-[#77796E]">
                    Expected Recovery
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#777B59]">
                    {mcSummary.expectedRecoveryTime.toFixed(1)}t (P95{' '}
                    {mcSummary.p95RecoveryTime.toFixed(0)}t)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="font-medium text-[#292D25]">
                    Top Risk Drivers (Correlation with Loss)
                  </div>
                  <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE]">
                    {mcSummary.sensitivityRankings.slice(0, 4).map((s) => (
                      <div
                        key={s.parameter}
                        className="flex items-center justify-between px-3 py-1.5"
                      >
                        <span className="text-[#292D25]">{s.parameter}</span>
                        <span className="font-mono text-[#777B59] tabular-nums">
                          r = {s.correlationWithLoss.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-medium text-[#292D25]">
                    Most Frequently Impacted Assets
                  </div>
                  <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE]">
                    {mcSummary.vulnerableComponentFrequency
                      .slice(0, 4)
                      .map((v) => (
                        <div
                          key={v.nodeId}
                          className="flex items-center justify-between px-3 py-1.5"
                        >
                          <span className="truncate text-[#292D25]">
                            <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                              {v.nodeCode}
                            </span>
                            {v.nodeName}
                          </span>
                          <span className="font-mono text-[#B66D50] tabular-nums shrink-0">
                            {v.failureFrequencyPct.toFixed(0)}% trials
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </DisclosureSection>
    </div>
  );
};
