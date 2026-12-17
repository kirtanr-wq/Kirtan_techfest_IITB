import React, { useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  GitCompare,
  Play,
  Plus,
  Sliders,
  Trash2,
} from 'lucide-react';
import type {
  CounterfactualScenarioResult,
  FaultInjection,
  InfraNode,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  ResourceConstraints,
} from '../engine/types.ts';
import {
  ModuleContextBanner,
  type ConfirmActionConfig,
} from './WorkflowChrome.tsx';

interface RecoveryOptModuleProps {
  nodes: InfraNode[];
  faults: FaultInjection[];
  constraints: ResourceConstraints;
  onChangeConstraints: (next: ResourceConstraints) => void;
  optimization: OptimizationComparisonResult;
  counterfactuals: CounterfactualScenarioResult[];
  activeStrategy: RecoveryStrategyId;
  onSelectStrategy: (id: RecoveryStrategyId) => void;
  onAddChallengeFault: (nodeId: string, severity: number) => void;
  onRemoveFault: (nodeId: string) => void;
  onExecuteRecoveryPlan?: () => void;
  onOpenResults?: () => void;
  appliedRepairsCount?: number;
  requestConfirm?: (cfg: ConfirmActionConfig) => void;
}

export const RecoveryOptModule: React.FC<RecoveryOptModuleProps> = ({
  nodes,
  faults,
  constraints,
  onChangeConstraints,
  optimization,
  counterfactuals,
  activeStrategy,
  onSelectStrategy,
  onAddChallengeFault,
  onRemoveFault,
  onExecuteRecoveryPlan,
  onOpenResults,
  appliedRepairsCount = 0,
  requestConfirm,
}) => {
  const [challengeNodeId, setChallengeNodeId] = useState<string>('W-01');
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const [planCalculatedAt, setPlanCalculatedAt] = useState<string | null>(null);

  const strategiesList: RecoveryStrategyId[] = ['FCFS', 'HDF', 'CASCADE'];
  const activeEval = optimization.strategies[activeStrategy];
  const cascadeEval = optimization.strategies.CASCADE;
  const maxTaskTick = Math.max(
    10,
    ...strategiesList.flatMap((id) =>
      optimization.strategies[id].tasks.map((t) => t.endTick)
    )
  );

  // Overlaid SVG comparison chart
  const chartW = 640;
  const chartH = 190;
  const padX = 36;
  const padY = 18;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const buildPolyline = (id: RecoveryStrategyId) =>
    optimization.strategies[id].simulation.ticks
      .map((snap, idx, arr) => {
        const x = padX + (idx / Math.max(1, arr.length - 1)) * innerW;
        const y =
          padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const explanations = cascadeEval.explanations;
  const activeExplanation =
    explanations[Math.min(selectedStepIdx, Math.max(0, explanations.length - 1))];

  const handleCalculateBestPlan = () => {
    onSelectStrategy(optimization.bestStrategy);
    setPlanCalculatedAt(
      `Best strategy: ${optimization.strategies[optimization.bestStrategy].strategyName} — ${optimization.strategies[optimization.bestStrategy].essentialServiceAvailability.toFixed(1)}% avg availability (+${optimization.cascadeAdvantageVsFcfs.toFixed(1)}% vs FCFS), ${optimization.strategies[optimization.bestStrategy].tasks.length} crew dispatch tasks.`
    );
  };

  const handleExecuteSelectedPlan = () => {
    if (!onExecuteRecoveryPlan || faults.length === 0) return;
    const execute = () => {
      onExecuteRecoveryPlan();
    };
    if (requestConfirm) {
      requestConfirm({
        title: `Execute ${activeEval.strategyName} Recovery Plan?`,
        description: `Deploy ${activeEval.tasks.length} scheduled repair task(s) across ${constraints.crewCount} repair crew(s) onto the live City Digital Twin simulation.`,
        consequence: `Estimated cost ₹${activeEval.totalRepairCost.toFixed(1)}L; restores ${activeEval.nodesRestoredCount} critical node(s) over ${activeEval.totalRecoveryTime} ticks.`,
        confirmLabel: 'Execute Selected Recovery Plan',
        tone: 'primary',
        onConfirm: execute,
      });
    } else {
      execute();
    }
  };

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="STAGE 07 · RECOVERY OPTIMISATION"
        title="Resource-Constrained Recovery Planning"
        whatItDoes="Compares First-Come-First-Served (FCFS), Highest-Damage-First (HDF), and CASCADE dependency-aware crew scheduling under spare, budget, and road-access constraints."
        whyNeeded="Prevents crews from repairing downstream facilities whose upstream power, water, or telecom feeds are still offline."
        whatToDo="1. Adjust resource limits · 2. Calculate best recovery plan · 3. Review schedule rationale · 4. Execute selected plan onto the live simulation."
        nextStepLabel="View Simulation Results (Stage 08)"
        onNextStep={onOpenResults}
      />

      {/* Explicit 6-Step Recovery Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#111827] px-4 py-3">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-100">
            Recovery Decision Controls ({faults.length} active fault{faults.length === 1 ? '' : 's'})
          </div>
          <div className="text-[11px] text-slate-400">
            {planCalculatedAt ??
              (appliedRepairsCount > 0
                ? `${appliedRepairsCount} recovery task(s) currently active on live Digital Twin.`
                : `Selected strategy: ${activeEval.strategyName} · Est. recovery ${activeEval.totalRecoveryTime} ticks · Budget ₹${activeEval.totalRepairCost.toFixed(1)}L`)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCalculateBestPlan}
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-950/70 whitespace-nowrap"
          >
            <Calculator className="h-3.5 w-3.5" />
            Calculate Best Recovery Plan
          </button>

          {onExecuteRecoveryPlan && (
            <button
              type="button"
              disabled={
                faults.length === 0 ||
                (activeEval.tasks.length === 0 &&
                  activeEval.generatorAssignments.length === 0)
              }
              onClick={handleExecuteSelectedPlan}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Execute Selected Recovery Plan
            </button>
          )}

          {onOpenResults && (
            <button
              type="button"
              onClick={onOpenResults}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Open Simulation Results
            </button>
          )}
        </div>
      </div>

      {/* Row 1: Resource Constraints + Challenge Fault Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <Sliders className="h-4 w-4 text-cyan-400" />
              Resource Constraints
            </h2>
            <span className="font-mono text-xs text-slate-400">
              Greedy 1-Step Marginal-Gain Heuristic
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>Repair Crews</span>
                <span className="font-mono font-semibold text-cyan-400 tabular-nums">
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
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>Spare Parts</span>
                <span className="font-mono font-semibold text-cyan-400 tabular-nums">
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
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>Portable Generators</span>
                <span className="font-mono font-semibold text-cyan-400 tabular-nums">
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
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-slate-300">
                <span>Repair Budget Cap</span>
                <span className="font-mono font-semibold text-cyan-400 tabular-nums">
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
                className="w-full accent-cyan-500"
              />
            </label>
          </div>

          <label className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-300 cursor-pointer">
            <span>Enforce damaged road/bridge detour penalty (+2 ticks)</span>
            <input
              type="checkbox"
              checked={constraints.enforceRoadAccess}
              onChange={(e) =>
                onChangeConstraints({
                  ...constraints,
                  enforceRoadAccess: e.target.checked,
                })
              }
              className="h-4 w-4 accent-cyan-500"
            />
          </label>

          {/* Active Faults & Challenge Schedule */}
          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">
              Active Faults in Schedule ({faults.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {faults.map((f) => {
                const node = nodes.find((n) => n.id === f.nodeId);
                return (
                  <button
                    key={f.nodeId}
                    type="button"
                    onClick={() => onRemoveFault(f.nodeId)}
                    title="Click to remove this fault"
                    className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-950/30 px-2 py-1 text-[11px] font-mono text-rose-200 hover:bg-rose-900/40"
                  >
                    <span>
                      {node?.code ?? f.nodeId} ({Math.round(f.severity * 100)}%)
                    </span>
                    <Trash2 className="h-3 w-3 text-rose-400" />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <select
                value={challengeNodeId}
                onChange={(e) => setChallengeNodeId(e.target.value)}
                className="flex-1 rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 text-xs text-slate-200"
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
                className="inline-flex items-center gap-1 rounded bg-amber-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Challenge Schedule
              </button>
            </div>
          </div>
        </div>

        {/* Right: Three-Strategy Comparison Table & Curve */}
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Three-Strategy Comparison
              </h2>
              <p className="text-xs text-slate-400">
                Identical faults &amp; constraints · CASCADE gains +{optimization.cascadeAdvantageVsFcfs.toFixed(1)}% vs FCFS and +{optimization.cascadeAdvantageVsHdf.toFixed(1)}% vs HDF
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-[#0B111B] p-1">
              {strategiesList.map((sid) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onSelectStrategy(sid)}
                  className={`rounded px-2.5 py-1 text-xs font-mono font-semibold whitespace-nowrap ${
                    activeStrategy === sid
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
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
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="py-2 pr-3 text-right font-medium">Avg Avail</th>
                  <th className="py-2 pr-3 text-right font-medium">Recovery</th>
                  <th className="py-2 pr-3 text-right font-medium">Unmet Demand</th>
                  <th className="py-2 pr-3 text-right font-medium">Disruption</th>
                  <th className="py-2 pr-3 text-right font-medium">Cost</th>
                  <th className="py-2 pr-3 text-right font-medium">Restored</th>
                  <th className="py-2 text-right font-medium">Total Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {strategiesList.map((sid) => {
                  const st = optimization.strategies[sid];
                  const isBest = optimization.bestStrategy === sid;
                  const isSelected = activeStrategy === sid;
                  return (
                    <tr
                      key={sid}
                      onClick={() => onSelectStrategy(sid)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-800/70' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold text-slate-100">
                          {st.strategyName}
                        </span>
                        {isBest && (
                          <span className="ml-2 font-mono text-[10px] text-cyan-400">
                            BEST
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                        {st.essentialServiceAvailability.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {st.totalRecoveryTime}t
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {st.unmetDemandPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-amber-400 tabular-nums">
                        {st.populationWeightedDisruption.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        ₹{st.totalRepairCost.toFixed(1)}L
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {st.nodesRestoredCount}/{st.tasks.length}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-slate-100 tabular-nums">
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
            className="w-full h-auto rounded border border-slate-800/80 bg-[#080D15]"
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
                    stroke="rgba(148,163,184,0.12)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {v}%
                  </text>
                </g>
              );
            })}
            <polyline
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.6"
              strokeDasharray="4 3"
              points={buildPolyline('FCFS')}
            />
            <polyline
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.8"
              points={buildPolyline('HDF')}
            />
            <polyline
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.4"
              points={buildPolyline('CASCADE')}
            />
          </svg>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-cyan-400" /> CASCADE Optimised
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-amber-400" /> Highest-Damage-First
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-slate-400" /> First-Come-First-Served
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Gantt Repair Schedule + Decision Explainer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Repair Schedule Gantt */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Optimised Crew Dispatch Schedule ({activeEval.strategyName})
              </h3>
              <p className="text-xs text-slate-400">
                {activeEval.generatorAssignments.length > 0
                  ? `Portable Generator deployed to ${activeEval.generatorAssignments.map((g) => `${g.nodeCode} (T+${g.tick})`).join(', ')}`
                  : 'No portable generator assigned in this strategy'}
              </p>
            </div>
          </div>

          {activeEval.tasks.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              {activeEval.unscheduledTasks.length > 0
                ? 'No repair tasks could be scheduled under current crew skill, spare-parts, or budget constraints.'
                : 'No active faults require crew dispatch.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeEval.tasks.map((task) => {
                const leftPct = (task.startTick / maxTaskTick) * 100;
                const widthPct = Math.max(8, (task.duration / maxTaskTick) * 100);
                return (
                  <div
                    key={`${task.nodeId}-${task.startTick}`}
                    className="space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">
                        <span className="font-mono text-cyan-400 mr-1.5">
                          Crew {task.crewIndex}
                        </span>
                        {task.nodeCode} · {task.nodeName}
                        {task.roadPenaltyApplied ? ' (+2t detour)' : ''}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        T+{task.startTick} → T+{task.endTick} ({task.duration}t)
                      </span>
                    </div>
                    <div className="relative h-5 w-full rounded bg-[#080D15] border border-slate-800/70">
                      <div
                        className="absolute top-0.5 bottom-0.5 rounded bg-cyan-600/80 flex items-center px-2 text-[10px] font-mono text-white truncate"
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.min(100 - leftPct, widthPct)}%`,
                        }}
                      >
                        Unlocks: {task.unlockedDependencies.slice(0, 3).join(', ') || 'Direct'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeEval.unscheduledTasks.length > 0 && (
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-400">
                Unscheduled Faults ({activeEval.unscheduledTasks.length})
              </div>
              <div className="space-y-1.5">
                {activeEval.unscheduledTasks.map((u) => (
                  <div
                    key={u.nodeId}
                    className="rounded border border-amber-500/30 bg-amber-950/20 px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between font-mono text-amber-200">
                      <span>
                        {u.nodeCode} · {u.nodeName}
                      </span>
                      <span>
                        {u.reason} ({u.requiredSkill})
                      </span>
                    </div>
                    <div className="mt-0.5 text-slate-300">{u.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Decision Explainer: WHY DID CASCADE CHOOSE THIS? */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <AlertCircle className="h-4 w-4 text-cyan-400" />
                Why Did CASCADE Choose This?
              </h3>
              <p className="text-xs text-slate-400">
                Deterministic mathematical justification from simulation deltas (zero LLM)
              </p>
            </div>
            {explanations.length > 0 && (
              <div className="flex items-center gap-1 rounded bg-[#0B111B] p-1">
                {explanations.map((exp, idx) => (
                  <button
                    key={exp.stepIndex}
                    type="button"
                    onClick={() => setSelectedStepIdx(idx)}
                    className={`rounded px-2 py-1 text-xs font-mono ${
                      selectedStepIdx === idx
                        ? 'bg-slate-800 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    #{exp.stepIndex} {exp.selectedNodeCode}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!activeExplanation ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Trigger at least one fault to inspect CASCADE&apos;s mathematical decision rationale.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded border border-slate-800 bg-[#0B111B] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    Step {activeExplanation.stepIndex}: Repair {activeExplanation.selectedNodeCode} — {activeExplanation.selectedNodeName}
                  </span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    +{activeExplanation.calculatedServiceBenefit.toFixed(2)}% ESA
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Dispatch T+{activeExplanation.decisionTick} · Duration {activeExplanation.repairDuration} ticks · {activeExplanation.resourceConsumption}
                </div>
                <ul className="mt-2 space-y-1 text-slate-300 list-disc pl-4">
                  {activeExplanation.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
                <div className="border-t border-slate-800/80 pt-2 text-slate-400">
                  <span className="font-medium text-slate-300">Trade-off:</span>{' '}
                  {activeExplanation.tradeOffs}
                </div>
              </div>

              {activeExplanation.alternativesConsidered.length > 0 && (
                <div>
                  <div className="mb-1.5 font-medium text-slate-300">
                    Alternatives Evaluated at T+{activeExplanation.decisionTick}
                  </div>
                  <div className="space-y-1.5">
                    {activeExplanation.alternativesConsidered.map((alt) => (
                      <div
                        key={alt.nodeId}
                        className="flex items-center justify-between rounded border border-slate-800/80 bg-[#080D15] px-3 py-2"
                      >
                        <div>
                          <span className="font-mono text-slate-200 mr-1.5">
                            {alt.nodeCode}
                          </span>
                          <span className="text-slate-400">{alt.reasonNotSelected}</span>
                        </div>
                        <span className="font-mono text-slate-300 tabular-nums shrink-0 ml-2">
                          +{alt.projectedAvailabilityGain.toFixed(2)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Counterfactual Intelligence ("What If We Had Acted Differently?") */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <GitCompare className="h-4 w-4 text-cyan-400" />
            Counterfactual Intelligence — What If We Had Acted Differently?
          </h3>
          <p className="text-xs text-slate-400">
            Full simulator re-runs comparing the current scenario against 5 alternative resilience investments
          </p>
        </div>

        {counterfactuals.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No active faults to evaluate counterfactual investments.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {counterfactuals.map((cf) => (
              <div
                key={cf.id}
                className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#0B111B] p-4 space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-100">{cf.title}</span>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      -{cf.serviceLossAvoidedPct.toFixed(1)}% loss
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{cf.description}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] font-mono">
                  <div>
                    <div className="text-slate-500">Min Floor</div>
                    <div className="text-slate-200 tabular-nums">
                      {cf.baselineMinAvailability.toFixed(0)}% → {cf.counterfactualMinAvailability.toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Time Saved</div>
                    <div className="text-cyan-400 tabular-nums">
                      {cf.recoveryTicksSaved} ticks
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Est. Capex</div>
                    <div className="text-slate-300 tabular-nums">
                      ₹{cf.estimatedInvestmentCost}L
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
