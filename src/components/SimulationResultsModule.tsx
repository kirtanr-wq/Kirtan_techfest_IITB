import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  History,
  Save,
  TrendingUp,
} from 'lucide-react';
import type { RepairActionSchedule } from '../engine/simulator.ts';
import type {
  FaultInjection,
  InfraNode,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  ResourceConstraints,
  SimulationResult,
} from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface SimulationResultsModuleProps {
  nodes: InfraNode[];
  scenarioLabel: string;
  faults: FaultInjection[];
  constraints: ResourceConstraints;
  unmitigatedSim: SimulationResult;
  liveSim: SimulationResult;
  manualRepairs: RepairActionSchedule[];
  optimization: OptimizationComparisonResult;
  activeStrategy: RecoveryStrategyId;
  onSaveRun: () => void;
  savingRun: boolean;
  onOpenHistory: () => void;
  onOpenRecoveryOpt: () => void;
  onOpenDigitalTwin: () => void;
}

export const SimulationResultsModule: React.FC<SimulationResultsModuleProps> = ({
  nodes,
  scenarioLabel,
  faults,
  constraints,
  unmitigatedSim,
  liveSim,
  manualRepairs,
  optimization,
  activeStrategy,
  onSaveRun,
  savingRun,
  onOpenHistory,
  onOpenRecoveryOpt,
  onOpenDigitalTwin,
}) => {
  const strategyEval = optimization.strategies[activeStrategy];
  // If user executed repairs onto liveSim, show liveSim; otherwise show selected strategy outcome cleanly labeled
  const hasLiveRepairs = manualRepairs.length > 0;
  const recoverySim = hasLiveRepairs ? liveSim : strategyEval.simulation;
  const recoverySourceLabel = hasLiveRepairs
    ? 'Live Executed Repairs'
    : `Projected ${strategyEval.strategyName} Plan`;

  const initialAvail = 100;
  const postFailureAvg = unmitigatedSim.metrics.avgAvailability;
  const postFailureMin = unmitigatedSim.metrics.minAvailability;
  const recoveryAvg = recoverySim.metrics.avgAvailability;
  const recoveryFinal = recoverySim.metrics.finalAvailability;

  const resilienceImprovementPct = Number((recoveryAvg - postFailureAvg).toFixed(1));
  const serviceRestorationPct = Number(
    Math.max(0, recoveryFinal - postFailureMin).toFixed(1)
  );
  const recoveryTimeTicks = hasLiveRepairs
    ? manualRepairs.reduce((mx, r) => Math.max(mx, r.endTick), 0)
    : strategyEval.totalRecoveryTime;

  const lastUnmitigatedSnap = unmitigatedSim.ticks[unmitigatedSim.ticks.length - 1];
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

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="STAGE 08 · SIMULATION RESULTS"
        title="Post-Simulation Outcomes & Recovery Comparison"
        whatItDoes="Compares Normal City Operations against Post-Failure Degradation and Recovery Outcomes across resilience, unmet demand, cost, and restored assets."
        whyNeeded="Verifies how much service loss your recovery plan prevented before saving the run to Simulation History."
        whatToDo="Review the recovery comparison metrics below and click Save Current Simulation to preserve this run for later reopening."
        nextStepLabel="Save Current Simulation"
        onNextStep={onSaveRun}
        secondaryActionLabel="Open Simulation History"
        onSecondaryAction={onOpenHistory}
      />

      {/* Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3">
        <div>
          <div className="text-sm font-semibold text-slate-100">
            Scenario: {scenarioLabel}
          </div>
          <div className="text-xs text-slate-400">
            {faults.length} fault(s) · Outcome Basis:{' '}
            <span className="font-mono text-cyan-400">{recoverySourceLabel}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveRun}
            disabled={savingRun}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {savingRun ? 'Saving Simulation...' : 'Save Current Simulation'}
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
          >
            <History className="h-3.5 w-3.5 text-cyan-400" />
            Open Simulation History
          </button>
          <button
            type="button"
            onClick={onOpenRecoveryOpt}
            className="rounded-md border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
          >
            Refine Recovery Plan
          </button>
          <button
            type="button"
            onClick={onOpenDigitalTwin}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
          >
            Digital Twin
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Headline Impact Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Resilience Gain</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {resilienceImprovementPct >= 0 ? '+' : ''}
            {resilienceImprovementPct.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            vs unmitigated avg
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Service Restoration</div>
          <div className="mt-1 font-mono text-2xl font-bold text-cyan-400 tabular-nums">
            {recoveryFinal.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            +{serviceRestorationPct.toFixed(1)}% above min floor
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Recovery Time</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {recoveryTimeTicks} ticks
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            {restoredList.length} node(s) scheduled
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Unmet Demand</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-400 tabular-nums">
            {unmetDemandBefore.toFixed(1)}% → {unmetDemandAfter.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            Before vs after recovery
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Resources Used</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {constraints.crewCount}c · {totalSparesUsed}sp
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            Budget cap {constraints.sparePartsBudget}sp / {constraints.portableGenerators} gen
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4">
          <div className="text-[11px] text-slate-400">Total Repair Cost</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            ₹{totalCost.toFixed(1)}L
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            Cap ₹{constraints.maxRepairBudget}L
          </div>
        </div>
      </div>

      {/* Three-Phase Comparison Table + Restored Infrastructure Assets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            Before-and-After Operational Comparison
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Simulation Phase</th>
                  <th className="py-2 pr-3 text-right font-medium">Avg Avail</th>
                  <th className="py-2 pr-3 text-right font-medium">Min Floor</th>
                  <th className="py-2 pr-3 text-right font-medium">Final Avail</th>
                  <th className="py-2 text-right font-medium">Total Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 pr-3 font-sans font-medium text-slate-200">
                    1. Initial Normal Operation
                  </td>
                  <td className="py-2.5 pr-3 text-right text-emerald-400">
                    {initialAvail.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3 text-right text-emerald-400">
                    100.0%
                  </td>
                  <td className="py-2.5 pr-3 text-right text-emerald-400">
                    100.0%
                  </td>
                  <td className="py-2.5 text-right text-slate-400">0.0</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans font-medium text-rose-300">
                    2. Post-Failure Unmitigated Cascade
                  </td>
                  <td className="py-2.5 pr-3 text-right text-rose-400">
                    {postFailureAvg.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3 text-right text-rose-400">
                    {postFailureMin.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3 text-right text-rose-400">
                    {unmitigatedSim.metrics.finalAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2.5 text-right text-rose-300">
                    {unmitigatedSim.metrics.totalServiceLoss.toFixed(1)}
                  </td>
                </tr>
                <tr className="bg-cyan-950/20">
                  <td className="py-2.5 pr-3 font-sans font-semibold text-cyan-200">
                    3. {recoverySourceLabel}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-emerald-400">
                    {recoveryAvg.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3 text-right text-amber-400">
                    {recoverySim.metrics.minAvailability.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold text-emerald-400">
                    {recoveryFinal.toFixed(1)}%
                  </td>
                  <td className="py-2.5 text-right text-cyan-300">
                    {recoverySim.metrics.totalServiceLoss.toFixed(1)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Restored Infrastructure Assets ({restoredList.length})
          </h2>

          {restoredList.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No faults require restoration in the current scenario.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {restoredList.map((item) => (
                <div
                  key={`${item.nodeId}-${item.startTick}`}
                  className="flex items-center justify-between rounded border border-slate-800 bg-[#0B111B] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      <span className="font-mono text-cyan-400 mr-1.5">
                        {item.code}
                      </span>
                      {item.name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      Window T+{item.startTick} → T+{item.endTick} · {item.spares} spares
                    </div>
                  </div>
                  <span className="font-mono text-emerald-400 shrink-0 ml-2">
                    ₹{item.cost.toFixed(1)}L
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
