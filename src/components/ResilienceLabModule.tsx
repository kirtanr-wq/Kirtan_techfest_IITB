import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FlaskConical, Play, Save, Trash2 } from 'lucide-react';
import type { SavedExperimentRecord } from '../../server/store.ts';
import {
  DEFAULT_UNCERTAINTY_CONFIG,
  evaluateResilienceExperiment,
  runMonteCarloUncertainty,
} from '../engine/montecarlo.ts';
import type {
  FaultInjection,
  InfraEdge,
  InfraNode,
  ResilienceExperimentConfig,
  ResourceConstraints,
  UncertaintyConfig,
} from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface ResilienceLabModuleProps {
  nodes: InfraNode[];
  edges: InfraEdge[];
  faults: FaultInjection[];
  constraints: ResourceConstraints;
  horizonTicks: number;
  onOpenRecoveryOpt?: () => void;
}

export const ResilienceLabModule: React.FC<ResilienceLabModuleProps> = ({
  nodes,
  edges,
  faults,
  constraints,
  horizonTicks,
  onOpenRecoveryOpt,
}) => {
  const [mcConfig, setMcConfig] = useState<UncertaintyConfig>({
    ...DEFAULT_UNCERTAINTY_CONFIG,
    horizonTicks,
  });
  const [mcTriggerVersion, setMcTriggerVersion] = useState(0);

  const mcSummary = useMemo(
    () =>
      runMonteCarloUncertainty(nodes, edges, faults, constraints, {
        ...mcConfig,
        horizonTicks,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes, edges, faults, constraints, horizonTicks, mcTriggerVersion]
  );

  // Resilience Experiment State
  const [expName, setExpName] = useState('Hospital Microgrid + Dual Pump Feed');
  const [extraBackupHospital, setExtraBackupHospital] = useState(true);
  const [dualPowerPump, setDualPowerPump] = useState(true);
  const [reservoirBoost, setReservoirBoost] = useState(1.4);
  const [expCrews, setExpCrews] = useState(constraints.crewCount);
  const [expPortGen, setExpPortGen] = useState(constraints.portableGenerators);
  const [savedExperiments, setSavedExperiments] = useState<SavedExperimentRecord[]>([]);
  const [savingExp, setSavingExp] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/experiments');
        if (res.ok) {
          const json = (await res.json()) as { experiments: SavedExperimentRecord[] };
          setSavedExperiments(json.experiments);
        }
      } catch {
        // Ignore silent fetch issue on mount
      }
    })();
  }, []);

  const currentExperimentConfig: ResilienceExperimentConfig = useMemo(
    () => ({
      id: `EXP-${Date.now().toString(36).toUpperCase()}`,
      name: expName.trim() || 'Custom Resilience Experiment',
      description: `${extraBackupHospital ? 'H-01/H-02 Backup · ' : ''}${dualPowerPump ? 'W-02 Dual Power · ' : ''}Reservoir ${reservoirBoost}x · ${expCrews} crews`,
      extraBackupNodeIds: extraBackupHospital ? ['H-01', 'H-02'] : [],
      dualPowerNodeIds: dualPowerPump ? ['W-02'] : [],
      reservoirBoostFactor: reservoirBoost,
      crewCount: expCrews,
      sparePartsBudget: constraints.sparePartsBudget,
      portableGenerators: expPortGen,
    }),
    [
      expName,
      extraBackupHospital,
      dualPowerPump,
      reservoirBoost,
      expCrews,
      expPortGen,
      constraints.sparePartsBudget,
    ]
  );

  const currentOutcome = useMemo(
    () =>
      evaluateResilienceExperiment(
        nodes,
        edges,
        faults,
        constraints,
        currentExperimentConfig,
        horizonTicks
      ),
    [nodes, edges, faults, constraints, currentExperimentConfig, horizonTicks]
  );

  const handleSaveExperiment = async () => {
    setSavingExp(true);
    try {
      const res = await fetch('/api/experiments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: currentExperimentConfig,
          outcome: currentOutcome,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { experiments: SavedExperimentRecord[] };
        setSavedExperiments(json.experiments);
      }
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExperiment = async (id: string) => {
    const res = await fetch(`/api/experiments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const json = (await res.json()) as { experiments: SavedExperimentRecord[] };
      setSavedExperiments(json.experiments);
    }
  };

  const maxHistCount = Math.max(
    1,
    ...mcSummary.serviceLossHistogram.map((b) => b.count)
  );

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="ANALYSIS · RESILIENCE LAB"
        title="Monte Carlo Uncertainty & Design Experiments"
        whatItDoes="Runs seeded stochastic simulations across severity, repair duration, capacity, and crew-delay uncertainties while testing architectural upgrades."
        whyNeeded="Quantifies worst-case (P5) resilience risk and validates which backup or redundancy upgrades cut service loss before investing capital."
        whatToDo="Adjust uncertainty spreads, run Monte Carlo trials, and test or save infrastructure upgrade experiments."
        nextStepLabel={onOpenRecoveryOpt ? 'Proceed to Recovery Optimisation' : undefined}
        onNextStep={onOpenRecoveryOpt}
      />

      {/* Row 1: Monte Carlo Uncertainty Engine */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="lg:col-span-4 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <FlaskConical className="h-4 w-4 text-cyan-400" />
              Monte Carlo Uncertainty
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              Seed {mcConfig.seed}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Trials</span>
                <span className="font-mono text-cyan-400 tabular-nums">
                  {mcConfig.trials}
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={300}
                step={25}
                value={mcConfig.trials}
                onChange={(e) =>
                  setMcConfig({ ...mcConfig, trials: Number(e.target.value) })
                }
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Failure Severity Spread</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  ±{Math.round(mcConfig.failureSeveritySpread * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.45}
                step={0.05}
                value={mcConfig.failureSeveritySpread}
                onChange={(e) =>
                  setMcConfig({
                    ...mcConfig,
                    failureSeveritySpread: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Repair Duration Spread</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  ±{Math.round(mcConfig.repairDurationSpread * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.6}
                step={0.05}
                value={mcConfig.repairDurationSpread}
                onChange={(e) =>
                  setMcConfig({
                    ...mcConfig,
                    repairDurationSpread: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Backup Reliability</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.round(mcConfig.backupReliability * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1.0}
                step={0.05}
                value={mcConfig.backupReliability}
                onChange={(e) =>
                  setMcConfig({
                    ...mcConfig,
                    backupReliability: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Max Crew Arrival Delay</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {mcConfig.maxResourceArrivalDelay} ticks
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={1}
                value={mcConfig.maxResourceArrivalDelay}
                onChange={(e) =>
                  setMcConfig({
                    ...mcConfig,
                    maxResourceArrivalDelay: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-500"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setMcTriggerVersion((v) => v + 1)}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
          >
            <Play className="h-3.5 w-3.5" />
            Run {mcConfig.trials} Monte Carlo Trials
          </button>
        </div>

        {/* Distribution & Sensitivity Output */}
        <div className="lg:col-span-8 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-b border-slate-800 pb-4 text-xs">
            <div>
              <div className="text-slate-400">Best-Case Avail (P95)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                {mcSummary.bestCaseAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Median Avail (P50)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {mcSummary.medianAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Worst-Case Avail (P5)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-rose-400 tabular-nums">
                {mcSummary.worstCaseAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Expected / P95 Recovery</div>
              <div className="mt-1 font-mono text-lg font-semibold text-cyan-400 tabular-nums">
                {mcSummary.expectedRecoveryTime.toFixed(1)}t / {mcSummary.p95RecoveryTime.toFixed(0)}t
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Service Loss Histogram */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Service Loss Distribution ({mcSummary.config.trials} trials)
              </div>
              <div className="flex h-32 items-end gap-1.5 rounded border border-slate-800 bg-[#080D15] p-3">
                {mcSummary.serviceLossHistogram.map((bin, idx) => {
                  const heightPct = Math.max(6, (bin.count / maxHistCount) * 100);
                  return (
                    <div
                      key={idx}
                      className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                    >
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {bin.count}
                      </span>
                      <div
                        className="w-full rounded-t bg-cyan-500/80"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="font-mono text-[9px] text-slate-500 truncate max-w-full">
                        {bin.binLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sensitivity Rankings */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Parameter Sensitivity (|Pearson r| vs Service Loss)
              </div>
              <div className="space-y-2 rounded border border-slate-800 bg-[#080D15] p-3">
                {mcSummary.sensitivityRankings.map((item) => (
                  <div key={item.parameter} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-200">{item.parameter}</span>
                      <span className="font-mono text-cyan-400 tabular-nums">
                        r = {item.correlationWithLoss.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-slate-800">
                      <div
                        className="h-1.5 rounded bg-amber-400"
                        style={{
                          width: `${Math.min(100, item.correlationWithLoss * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            {mcSummary.assumptionsNote}
          </p>
        </div>
      </div>

      {/* Row 2: Resilience Experiments & Saved Comparison */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Resilience Design Experiments
            </h3>
            <p className="text-xs text-slate-400">
              Test alternative investments against the current fault baseline and save configurations
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveExperiment()}
            disabled={savingExp}
            className="inline-flex items-center gap-1.5 rounded bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingExp ? 'Saving...' : 'Save Experiment'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-5 text-xs">
          <label className="md:col-span-2 space-y-1">
            <span className="text-slate-400">Experiment Name</span>
            <input
              type="text"
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              className="w-full rounded border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Reservoir W-03 Scale</span>
            <select
              value={reservoirBoost}
              onChange={(e) => setReservoirBoost(Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 font-mono text-slate-100"
            >
              <option value={1}>1.0x (Baseline)</option>
              <option value={1.4}>1.4x (+40%)</option>
              <option value={1.8}>1.8x (+80%)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Repair Crews</span>
            <select
              value={expCrews}
              onChange={(e) => setExpCrews(Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 font-mono text-slate-100"
            >
              {[1, 2, 3, 4, 5].map((c) => (
                <option key={c} value={c}>
                  {c} crews
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Portable Generators</span>
            <select
              value={expPortGen}
              onChange={(e) => setExpPortGen(Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 font-mono text-slate-100"
            >
              {[0, 1, 2, 3].map((g) => (
                <option key={g} value={g}>
                  {g} units
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={extraBackupHospital}
              onChange={(e) => setExtraBackupHospital(e.target.checked)}
              className="accent-cyan-500"
            />
            Extra Backup Generator at Hospitals (H-01, H-02)
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={dualPowerPump}
              onChange={(e) => setDualPowerPump(e.target.checked)}
              className="accent-cyan-500"
            />
            Dual Independent Power Feed to Pump P-04 (W-02)
          </label>
        </div>

        {/* Live Experiment Result Strip */}
        <div className="grid grid-cols-2 gap-3 rounded border border-slate-800 bg-[#0B111B] p-4 sm:grid-cols-6 text-xs">
          <div>
            <div className="text-slate-400">Availability</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-400 tabular-nums">
              {currentOutcome.essentialServiceAvailability.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-slate-400">Recovery Time</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {currentOutcome.recoveryTime} ticks
            </div>
          </div>
          <div>
            <div className="text-slate-400">Unmet Demand</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {currentOutcome.unmetDemandPct.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-slate-400">Service Loss</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {currentOutcome.totalServiceLoss.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Repair Cost</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              ₹{currentOutcome.recoveryCost.toFixed(1)}L
            </div>
          </div>
          <div>
            <div className="text-slate-400">vs Baseline</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-cyan-400 tabular-nums">
              {currentOutcome.improvementOverBaselinePct >= 0 ? '+' : ''}
              {currentOutcome.improvementOverBaselinePct.toFixed(1)}% loss cut
            </div>
          </div>
        </div>

        {savedExperiments.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Saved Experiment</th>
                  <th className="py-2 pr-3 font-medium">Design Parameters</th>
                  <th className="py-2 pr-3 text-right font-medium">Avail</th>
                  <th className="py-2 pr-3 text-right font-medium">Recovery</th>
                  <th className="py-2 pr-3 text-right font-medium">Loss Cut</th>
                  <th className="py-2 text-right font-medium">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {savedExperiments.map((item) => (
                  <tr key={item.config.id} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-medium text-slate-100">
                      {item.config.name}
                    </td>
                    <td className="py-2 pr-3 text-slate-400">{item.config.description}</td>
                    <td className="py-2 pr-3 text-right font-mono text-emerald-400 tabular-nums">
                      {item.outcome.essentialServiceAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-slate-200 tabular-nums">
                      {item.outcome.recoveryTime}t
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-cyan-400 tabular-nums">
                      +{item.outcome.improvementOverBaselinePct.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteExperiment(item.config.id)}
                        className="text-slate-400 hover:text-rose-400"
                        title="Delete saved experiment"
                      >
                        <Trash2 className="h-3.5 w-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row 3: Scientific Methodology & Limitations */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
          <BookOpen className="h-4 w-4 text-cyan-400" />
          Mathematical Methodology &amp; Scientific Limitations
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs leading-relaxed text-slate-300">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-100">
              1. Cascading Graph Equations
            </div>
            <p className="text-slate-400">
              Directed weighted graph G=(V,E) across 24 synthetic Navapur nodes. For each dependency type d, supply S_d(v)=min(1, Σ w_uv·A(u,t-1)) + backup(v). Node target availability combines physical health with multiplicative dependency penalties and buffer inertia lag.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-100">
              2. Vulnerability &amp; Recovery Optimisation
            </div>
            <p className="text-slate-400">
              Criticality combines single-node cascade loss (35%), peak population disruption (25%), critical facilities impacted (20%), Brandes betweenness centrality (10%), and lack of path redundancy (10%). CASCADE optimises repair sequence &amp; generator placement via rolling-horizon marginal ESA maximization under crew, spare, budget, and road-detour constraints.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-100">
              3. Param 2 Scope &amp; Synthetic Limitations
            </div>
            <p className="text-slate-400">
              All network capacities, population weights, and scenarios are synthetic approximations—not real city telemetry. BharatGen Param 2 Embedding is restricted strictly to multilingual semantic retrieval (EN/HI/GU) with mandatory human confirmation; zero LLMs or external AI services are used for simulation or decisions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
