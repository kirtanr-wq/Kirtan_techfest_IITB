import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  History,
  Save,
} from 'lucide-react';
import { createInitialCityEdges } from '../engine/cityNetwork.ts';
import { buildCityImpactAnalysis } from '../engine/cityImpact.ts';
import type {
  GeneratorPlacement,
  RepairActionSchedule,
} from '../engine/simulator.ts';
import type {
  FaultInjection,
  InfraEdge,
  InfraNode,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  ResourceConstraints,
  SimulationResult,
} from '../engine/types.ts';
import { CityImpactSection } from './CityImpactSection.tsx';
import {
  demoHighlightClass,
  PageDemoBar,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import { DisclosureSection, PageHeader } from './WorkflowChrome.tsx';

interface SimulationResultsModuleProps {
  nodes: InfraNode[];
  edges?: InfraEdge[];
  scenarioLabel: string;
  faults: FaultInjection[];
  constraints: ResourceConstraints;
  unmitigatedSim: SimulationResult;
  liveSim: SimulationResult;
  manualRepairs: RepairActionSchedule[];
  portableGenerators?: GeneratorPlacement[];
  optimization: OptimizationComparisonResult;
  activeStrategy: RecoveryStrategyId;
  onSaveRun: () => void;
  savingRun: boolean;
  onOpenHistory: () => void;
  onOpenRecoveryOpt: () => void;
  onOpenDigitalTwin: (nodeId?: string) => void;
  onOpenScenarios?: () => void;
}

export const SimulationResultsModule: React.FC<
  SimulationResultsModuleProps
> = ({
  nodes,
  edges,
  scenarioLabel,
  faults,
  constraints,
  unmitigatedSim,
  liveSim,
  manualRepairs,
  portableGenerators = [],
  optimization,
  activeStrategy,
  onSaveRun,
  savingRun,
  onOpenHistory,
  onOpenRecoveryOpt,
  onOpenDigitalTwin,
  onOpenScenarios,
}) => {
  const effectiveEdges = useMemo(
    () => (edges && edges.length > 0 ? edges : createInitialCityEdges()),
    [edges]
  );

  const strategyEval = optimization.strategies[activeStrategy];
  const hasLiveRepairs =
    manualRepairs.length > 0 || portableGenerators.length > 0;
  const recoverySim = hasLiveRepairs ? liveSim : strategyEval.simulation;
  const recoverySourceLabel = hasLiveRepairs
    ? 'Live Executed Repairs'
    : `Projected ${strategyEval.strategyName} Plan`;

  const cityImpact = useMemo(
    () =>
      buildCityImpactAnalysis({
        nodes,
        edges: effectiveEdges,
        faults,
        unmitigatedSim,
        liveSim,
        manualRepairs,
        portableGenerators,
        optimization,
        activeStrategy,
        scenarioName: scenarioLabel,
      }),
    [
      nodes,
      effectiveEdges,
      faults,
      unmitigatedSim,
      liveSim,
      manualRepairs,
      portableGenerators,
      optimization,
      activeStrategy,
      scenarioLabel,
    ]
  );

  const initialAvail = 100;
  const postFailureAvg = unmitigatedSim.metrics.avgAvailability;
  const postFailureMin = unmitigatedSim.metrics.minAvailability;
  const recoveryAvg = recoverySim.metrics.avgAvailability;
  const recoveryFinal = recoverySim.metrics.finalAvailability;

  const resilienceImprovementPct = Number(
    (recoveryAvg - postFailureAvg).toFixed(1)
  );
  const serviceRestorationPct = Number(
    Math.max(0, recoveryFinal - postFailureMin).toFixed(1)
  );
  const recoveryTimeTicks = hasLiveRepairs
    ? manualRepairs.reduce((mx, r) => Math.max(mx, r.endTick), 0)
    : strategyEval.totalRecoveryTime;

  const lastUnmitigatedSnap =
    unmitigatedSim.ticks[unmitigatedSim.ticks.length - 1];
  const lastRecoverySnap = recoverySim.ticks[recoverySim.ticks.length - 1];
  const unmetDemandBefore = Number(
    (lastUnmitigatedSnap?.unmetDemandRatio ?? 0).toFixed(1)
  );
  const unmetDemandAfter = Number(
    (lastRecoverySnap?.unmetDemandRatio ?? 0).toFixed(1)
  );

  const restoredList = hasLiveRepairs
    ? manualRepairs.map((r) => {
        const node = nodes.find((n) => n.id === r.nodeId);
        return {
          nodeId: r.nodeId,
          code: node?.code ?? r.nodeId,
          name: node?.name ?? r.nodeId,
          startTick: r.startTick,
          endTick: r.endTick,
          cost: node?.repairCost ?? 0,
          spares: node?.sparePartsRequired ?? 1,
        };
      })
    : strategyEval.tasks.map((t) => ({
        nodeId: t.nodeId,
        code: t.nodeCode,
        name: t.nodeName,
        startTick: t.startTick,
        endTick: t.endTick,
        cost: t.repairCost,
        spares: t.sparePartsUsed,
      }));

  const totalCost = restoredList.reduce((s, r) => s + r.cost, 0);
  const totalSparesUsed = restoredList.reduce((s, r) => s + r.spares, 0);

  const demoBeats: PageDemoBeat[] = useMemo(
    () => [
      {
        id: 'res-purpose',
        title: 'Simulation Results & City Impact',
        description:
          'This page translates the deterministic cascade simulation into clear outcomes and a plain-language story of what changed across Navapur.',
        readout: `${scenarioLabel} · ${faults.length} fault(s)`,
        highlightTarget: 'results-kpis',
        placement: 'bottom',
      },
      {
        id: 'res-comparison',
        title: 'Before-and-After City Comparison',
        description:
          'Compare Navapur across three real states: original baseline operations, post-incident unmitigated cascade, and city condition after recovery actions.',
        readout: `${cityImpact.beforeAfterComparison.afterIncident.availabilityPct.toFixed(
          1
        )}% → ${cityImpact.beforeAfterComparison.afterRecovery.availabilityPct.toFixed(1)}% final avail`,
        highlightTarget: cityImpact.hasIncident ? 'impact-comparison' : 'impact-story',
        placement: 'bottom',
      },
      {
        id: 'res-story',
        title: 'Plain-Language Cause & Consequence',
        description:
          'Read exactly what failed first, which connected utilities lost supply directly, what secondary ripples followed, and which crews or backups responded.',
        readout: `${cityImpact.whatHappenedNext.directImpacts.length} direct · ${cityImpact.whatElseChanged.indirectImpacts.length} indirect`,
        highlightTarget: 'impact-story',
        placement: 'top',
      },
      {
        id: 'res-timeline',
        title: 'Interactive Chronological Timeline',
        description:
          'Filter by phase or click any event on the timeline to inspect which upstream link triggered it and which downstream assets changed as a result.',
        readout: `${cityImpact.chronologicalTimeline.length} recorded event(s)`,
        highlightTarget: cityImpact.hasIncident ? 'impact-timeline' : 'results-kpis',
        placement: 'top',
      },
      {
        id: 'res-save',
        title: 'Save & Archive Your Run',
        description:
          'Click Save Current Simulation in the header to persist this exact scenario, recovery plan, and outcome into Simulation History for later comparison.',
        readout: `Basis: ${recoverySourceLabel}`,
        highlightTarget: 'results-actions',
        placement: 'bottom',
      },
    ],
    [
      scenarioLabel,
      faults.length,
      cityImpact,
      recoverySourceLabel,
    ]
  );

  const demo = usePageDemo({
    pageId: 'results',
    beats: demoBeats,
  });

  return (
    <div className="space-y-7">
      <div
        data-demo-target="results-actions"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('results-actions')
        )}`}
      >
        <PageHeader
          title="Simulation Results"
          description={`${scenarioLabel} · ${faults.length} fault(s) · Basis: ${recoverySourceLabel}`}
          onReplayDemo={demo.replayDemo}
          demoActive={demo.isActive}
          actions={
            <>
              <button
                type="button"
                onClick={onSaveRun}
                disabled={savingRun}
                className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRun ? 'Saving...' : 'Save Current Simulation'}
              </button>
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
              >
                <History className="h-3.5 w-3.5 text-[#77796E]" />
                History
              </button>
              <button
                type="button"
                onClick={onOpenRecoveryOpt}
                className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] transition-colors whitespace-nowrap"
              >
                Recovery Plan
              </button>
              <button
                type="button"
                onClick={() => onOpenDigitalTwin()}
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] transition-colors whitespace-nowrap"
              >
                Digital Twin
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </>
          }
        />
      </div>

      <PageDemoBar
        pageTitle="Simulation Results"
        purpose="Plain-language explanation of what changed in the city, how cascades spread, and how recovery improved outcomes."
        demo={demo}
        beats={demoBeats}
      />

      {/* Consolidated 4-Metric KPI Strip */}
      <section
        data-demo-target="results-kpis"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] ${demoHighlightClass(
          demo.isHighlighted('results-kpis')
        )}`}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#ECEAE0]">
          <div className="p-4">
            <div className="text-[11px] font-medium text-[#77796E]">
              Resilience Gain
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#3F6E4F] tabular-nums">
              {resilienceImprovementPct >= 0 ? '+' : ''}
              {resilienceImprovementPct.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#77796E]">
              vs unmitigated avg
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-[#77796E]">
              Final Availability
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#292D25] tabular-nums">
              {recoveryFinal.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#77796E]">
              +{serviceRestorationPct.toFixed(1)}% above min floor
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-[#77796E]">
              Recovery Time
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#292D25] tabular-nums">
              {recoveryTimeTicks} ticks
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#77796E]">
              {restoredList.length} asset(s) scheduled
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-[#77796E]">
              Unmet Demand
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#B66D50] tabular-nums">
              {unmetDemandBefore.toFixed(1)}% → {unmetDemandAfter.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#77796E]">
              before vs after recovery
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEAE0] bg-[#F8F6EF] px-4 py-2 font-mono text-[11px] text-[#77796E] tabular-nums">
          <span>
            Resources: {constraints.crewCount} crews · {totalSparesUsed}/
            {constraints.sparePartsBudget} spares ·{' '}
            {constraints.portableGenerators} gen
          </span>
          <span>
            Total Repair Cost:{' '}
            <strong className="font-semibold text-[#292D25]">
              ₹{totalCost.toFixed(1)}L
            </strong>{' '}
            / Cap ₹{constraints.maxRepairBudget}L
          </span>
        </div>
      </section>

      {/* Dedicated Flagship Section: City Impact & Changes */}
      <CityImpactSection
        analysis={cityImpact}
        onInspectNodeInTwin={(nid) => onOpenDigitalTwin(nid)}
        onOpenScenarios={onOpenScenarios}
        onOpenRecoveryOpt={onOpenRecoveryOpt}
        highlightStory={demo.isHighlighted('impact-story')}
        highlightComparison={demo.isHighlighted('impact-comparison')}
        highlightTimeline={demo.isHighlighted('impact-timeline')}
      />

      {/* Detailed Operational Metrics & Restored Assets Breakdown */}
      <DisclosureSection
        title="Detailed Operational Comparison & Restored Infrastructure Assets"
        summary={`${restoredList.length} asset${restoredList.length === 1 ? '' : 's'} · ₹${totalCost.toFixed(1)}L`}
        defaultOpen
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <h3 className="text-sm font-medium text-[#292D25]">
                Before-and-After Operational Comparison
              </h3>
              <p className="text-xs text-[#77796E]">
                Baseline operations, unmitigated cascade, and recovery outcome
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                    <th className="py-2 pr-3 font-medium">Simulation Phase</th>
                    <th className="py-2 pr-3 text-right font-medium">Avg Avail</th>
                    <th className="py-2 pr-3 text-right font-medium">Min Floor</th>
                    <th className="py-2 pr-3 text-right font-medium">Final Avail</th>
                    <th className="py-2 text-right font-medium">Total Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE0] font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium text-[#292D25]">
                      Initial Normal Operation
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#3F6E4F]">
                      {initialAvail.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#3F6E4F]">
                      100.0%
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#3F6E4F]">
                      100.0%
                    </td>
                    <td className="py-2.5 text-right text-[#77796E]">0.0</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-medium text-[#A83E3B]">
                      Post-Failure Unmitigated Cascade
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#A83E3B]">
                      {postFailureAvg.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#A83E3B]">
                      {postFailureMin.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#A83E3B]">
                      {unmitigatedSim.metrics.finalAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right text-[#A83E3B]">
                      {unmitigatedSim.metrics.totalServiceLoss.toFixed(1)}
                    </td>
                  </tr>
                  <tr className="bg-[#ECEEE4]">
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#292D25]">
                      {recoverySourceLabel}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-[#3F6E4F]">
                      {recoveryAvg.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#B66D50]">
                      {recoverySim.metrics.minAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-[#3F6E4F]">
                      {recoveryFinal.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#292D25]">
                      {recoverySim.metrics.totalServiceLoss.toFixed(1)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#292D25]">
                Restored Infrastructure Assets
              </h3>
              <span className="font-mono text-[11px] text-[#77796E] tabular-nums">
                {restoredList.length} asset{restoredList.length === 1 ? '' : 's'}
              </span>
            </div>

            {restoredList.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#77796E]">
                No faults require restoration in the current scenario.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEAE0] border-t border-[#ECEAE0] max-h-64 overflow-y-auto">
                {restoredList.map((item) => (
                  <div
                    key={`${item.nodeId}-${item.startTick}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#292D25] truncate">
                        <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                          {item.code}
                        </span>
                        {item.name}
                      </div>
                      <div className="font-mono text-[10px] text-[#77796E]">
                        T+{item.startTick} → T+{item.endTick} · {item.spares}{' '}
                        spares
                      </div>
                    </div>
                    <span className="font-mono font-medium text-[#3F6E4F] shrink-0 tabular-nums">
                      ₹{item.cost.toFixed(1)}L
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DisclosureSection>
    </div>
  );
};
