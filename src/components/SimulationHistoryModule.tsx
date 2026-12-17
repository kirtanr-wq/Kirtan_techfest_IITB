import React, { useMemo, useState } from 'react';
import {
  Clock,
  GitCompare,
  History,
  RotateCcw,
  Save,
} from 'lucide-react';
import type { SimulationHistoryEntry } from '../../server/store.ts';
import type {
  OptimizationComparisonResult,
  RecoveryStrategyId,
  SimulationResult,
} from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface SimulationHistoryModuleProps {
  history: SimulationHistoryEntry[];
  liveSimulation: SimulationResult;
  optimization: OptimizationComparisonResult;
  activeStrategy: RecoveryStrategyId;
  onReopenSimulation: (entry: SimulationHistoryEntry) => void;
  onSaveCurrentRun: () => void;
  savingRun: boolean;
  onStartNewSimulation: () => void;
}

export const SimulationHistoryModule: React.FC<SimulationHistoryModuleProps> = ({
  history,
  liveSimulation,
  optimization,
  activeStrategy,
  onReopenSimulation,
  onSaveCurrentRun,
  savingRun,
  onStartNewSimulation,
}) => {
  const [compareAId, setCompareAId] = useState<string>(history[0]?.id ?? '');
  const [compareBId, setCompareBId] = useState<string>(history[1]?.id ?? history[0]?.id ?? '');

  const runA = useMemo(
    () => history.find((h) => h.id === compareAId) ?? history[0],
    [history, compareAId]
  );
  const runB = useMemo(
    () => history.find((h) => h.id === compareBId) ?? history[1] ?? history[0],
    [history, compareBId]
  );

  const strategyEval = optimization.strategies[activeStrategy];

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="RECORDS · SIMULATION HISTORY"
        title="Saved Simulation Records & Audit Logs"
        whatItDoes="Stores persistent simulation snapshots, enables exact reopening of earlier scenarios, compares runs side-by-side, and logs fault and recovery decisions."
        whyNeeded="Provides full traceability and reproducibility across planning sessions and multi-scenario evaluations."
        whatToDo="Click Reopen Saved Simulation on any record to restore its exact state, or save your active simulation now."
        nextStepLabel="Save Current Simulation"
        onNextStep={onSaveCurrentRun}
        secondaryActionLabel="Start New Simulation"
        onSecondaryAction={onStartNewSimulation}
      />

      {/* Saved Simulations Table */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <History className="h-4 w-4 text-cyan-400" />
              Saved Simulation Runs ({history.length})
            </h2>
            <p className="text-xs text-slate-400">
              Persisted on backend store — reopen any saved run to restore exact faults, repairs, and timeline tick
            </p>
          </div>
          <button
            type="button"
            onClick={onSaveCurrentRun}
            disabled={savingRun}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingRun ? 'Saving...' : 'Save Current Simulation'}
          </button>
        </div>

        {history.length === 0 ? (
          <div className="rounded border border-slate-800 bg-[#0B111B] py-10 text-center text-xs text-slate-400">
            No simulation runs saved yet. Click &ldquo;Save Current Simulation&rdquo; above or in Simulation Results to store this session.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Run ID</th>
                  <th className="py-2 pr-3 font-medium">Scenario</th>
                  <th className="py-2 pr-3 font-medium">Faults</th>
                  <th className="py-2 pr-3 text-right font-medium">Avg Avail</th>
                  <th className="py-2 pr-3 text-right font-medium">Min Floor</th>
                  <th className="py-2 pr-3 text-right font-medium">Total Loss</th>
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="py-2 pr-3 font-medium">Saved At</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-mono text-cyan-400">{entry.id}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-100">
                      {entry.scenarioName}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {entry.faultNodes.join(', ') || 'None'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-emerald-400 tabular-nums">
                      {entry.avgAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-amber-400 tabular-nums">
                      {entry.minAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                      {entry.totalServiceLoss.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">
                      <div>
                        {entry.bestStrategy} (+{entry.cascadeAdvantagePct.toFixed(1)}%)
                      </div>
                      {entry.generatorStatusSummary &&
                      entry.generatorStatusSummary.length > 0 ? (
                        <div className="text-[10px] text-slate-300">
                          Gen:{' '}
                          {entry.generatorStatusSummary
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
                        </div>
                      ) : entry.portableGenerators &&
                        entry.portableGenerators.length > 0 ? (
                        <div className="text-[10px] text-slate-300">
                          Gen: {entry.portableGenerators.map((g) => g.nodeId).join(', ')}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400 tabular-nums">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onReopenSimulation(entry)}
                        className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-950/60 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reopen Saved Simulation
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Scenario Comparison + Decision Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Saved Run Side-by-Side Comparison */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <GitCompare className="h-4 w-4 text-cyan-400" />
            Saved Run Comparison
          </h3>

          {history.length === 0 ? (
            <div className="py-6 text-xs text-slate-400">
              Save at least one simulation run to compare metrics side-by-side.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={runA?.id ?? ''}
                  onChange={(e) => setCompareAId(e.target.value)}
                  aria-label="Compare Run A"
                  className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 text-slate-200"
                >
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id} · {h.scenarioName}
                    </option>
                  ))}
                </select>
                <select
                  value={runB?.id ?? ''}
                  onChange={(e) => setCompareBId(e.target.value)}
                  aria-label="Compare Run B"
                  className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 text-slate-200"
                >
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id} · {h.scenarioName}
                    </option>
                  ))}
                </select>
              </div>

              {runA && runB && (
                <div className="grid grid-cols-2 gap-3">
                  {[runA, runB].map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className="rounded border border-slate-800 bg-[#0B111B] p-3 space-y-1.5 font-mono"
                    >
                      <div className="font-sans font-semibold text-cyan-300 truncate">
                        {item.scenarioName}
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Avg Avail:</span>
                        <span className="text-emerald-400">
                          {item.avgAvailability.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Min Floor:</span>
                        <span className="text-amber-400">
                          {item.minAvailability.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Service Loss:</span>
                        <span>{item.totalServiceLoss.toFixed(1)}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Faults:</span>
                        <span>{item.faultCount}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Generators:</span>
                        <span className="text-right text-cyan-300">
                          {item.generatorStatusSummary &&
                          item.generatorStatusSummary.length > 0
                            ? item.generatorStatusSummary
                                .map(
                                  (g) =>
                                    `${g.nodeCode} (${
                                      g.status === 'ACTIVE'
                                        ? 'Active'
                                        : g.status === 'NO_LONGER_REQUIRED'
                                        ? 'Standby'
                                        : 'Unavail'
                                    })`
                                )
                                .join(', ')
                            : item.portableGenerators &&
                              item.portableGenerators.length > 0
                            ? item.portableGenerators.map((g) => g.nodeId).join(', ')
                            : 'None'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fault Events & Recovery Decision Log */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <Clock className="h-4 w-4 text-cyan-400" />
            Active Fault &amp; Recovery Decision Log
          </h3>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
            {strategyEval.explanations.map((exp) => (
              <div
                key={exp.stepIndex}
                className="rounded border border-slate-800 bg-[#0B111B] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="text-cyan-400 font-semibold">
                    Decision #{exp.stepIndex} · T+{exp.decisionTick} · {exp.selectedNodeCode}
                  </span>
                  <span className="text-emerald-400">
                    +{exp.calculatedServiceBenefit.toFixed(2)}% ESA
                  </span>
                </div>
                <div className="text-slate-300">{exp.reasons[0]}</div>
              </div>
            ))}

            {liveSimulation.timeline.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded border border-slate-800/70 bg-[#080D15] px-2.5 py-2"
              >
                <span className="truncate text-slate-300">
                  <span className="font-mono text-cyan-400 mr-1.5">T+{ev.tick}</span>
                  <span className="font-mono font-semibold mr-1.5">{ev.nodeCode}</span>
                  {ev.cause}
                </span>
                <span className="font-mono text-[10px] text-amber-400 shrink-0 ml-2">
                  {ev.prevStatus} → {ev.newStatus}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
