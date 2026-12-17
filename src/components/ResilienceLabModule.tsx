import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Play, Save, Trash2 } from 'lucide-react';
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
import { PageHeader } from './WorkflowChrome.tsx';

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
  const [savedExperiments, setSavedExperiments] = useState<
    SavedExperimentRecord[]
  >([]);
  const [savingExp, setSavingExp] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/experiments');
        if (res.ok) {
          const json = (await res.json()) as {
            experiments: SavedExperimentRecord[];
          };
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
      description: `${extraBackupHospital ? 'H-01/H-02 Backup · ' : ''}${
        dualPowerPump ? 'W-02 Dual Power · ' : ''
      }Reservoir ${reservoirBoost}x · ${expCrews} crews`,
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
        const json = (await res.json()) as {
          experiments: SavedExperimentRecord[];
        };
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
      const json = (await res.json()) as {
        experiments: SavedExperimentRecord[];
      };
      setSavedExperiments(json.experiments);
    }
  };

  const maxHistCount = Math.max(
    1,
    ...mcSummary.serviceLossHistogram.map((b) => b.count)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resilience Lab"
        description="Seeded Monte Carlo uncertainty analysis and architectural resilience upgrade experiments."
        actions={
          onOpenRecoveryOpt ? (
            <button
              type="button"
              onClick={onOpenRecoveryOpt}
              className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
            >
              Recovery Plan
              <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
            </button>
          ) : undefined
        }
      />

      {/* Row 1: Monte Carlo Uncertainty Engine */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-4 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-[#292D25]">
              Monte Carlo Parameters
            </h2>
            <span className="font-mono text-[11px] text-[#77796E] tabular-nums">
              Seed {mcConfig.seed}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-[#77796E]">
                <span>Trials</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[#77796E]">
                <span>Failure Severity Spread</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[#77796E]">
                <span>Repair Duration Spread</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[#77796E]">
                <span>Backup Reliability</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[#77796E]">
                <span>Max Crew Arrival Delay</span>
                <span className="font-mono font-medium text-[#292D25] tabular-nums">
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
                className="w-full"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setMcTriggerVersion((v) => v + 1)}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#777B59] px-4 py-2 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            Run {mcConfig.trials} Monte Carlo Trials
          </button>
        </section>

        <section className="lg:col-span-8 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-b border-[#ECEAE0] pb-4 text-xs">
            <div>
              <div className="text-[#77796E]">Best-Case (P95)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#3F6E4F] tabular-nums">
                {mcSummary.bestCaseAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[#77796E]">Median (P50)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#292D25] tabular-nums">
                {mcSummary.medianAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[#77796E]">Worst-Case (P5)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#A83E3B] tabular-nums">
                {mcSummary.worstCaseAvailability.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[#77796E]">Expected / P95 Recovery</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#777B59] tabular-nums">
                {mcSummary.expectedRecoveryTime.toFixed(1)}t /{' '}
                {mcSummary.p95RecoveryTime.toFixed(0)}t
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Service Loss Histogram */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#292D25]">
                Service Loss Distribution ({mcSummary.config.trials} trials)
              </div>
              <div className="flex h-36 items-end gap-1.5 rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                {mcSummary.serviceLossHistogram.map((bin, idx) => {
                  const heightPct = Math.max(
                    6,
                    (bin.count / maxHistCount) * 100
                  );
                  return (
                    <div
                      key={idx}
                      className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                    >
                      <span className="font-mono text-[10px] text-[#77796E] tabular-nums">
                        {bin.count}
                      </span>
                      <div
                        className="w-full rounded-t-sm bg-[#777B59]"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="font-mono text-[9px] text-[#929489] truncate max-w-full">
                        {bin.binLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sensitivity Rankings */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#292D25]">
                Parameter Sensitivity (|Pearson r| vs Loss)
              </div>
              <div className="space-y-2.5 rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                {mcSummary.sensitivityRankings.map((item) => (
                  <div key={item.parameter} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#292D25]">{item.parameter}</span>
                      <span className="font-mono text-[#77796E] tabular-nums">
                        r = {item.correlationWithLoss.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#ECEAE0]">
                      <div
                        className="h-1.5 rounded-full bg-[#B66D50]"
                        style={{
                          width: `${Math.min(
                            100,
                            item.correlationWithLoss * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#77796E]">
            {mcSummary.assumptionsNote}
          </p>
        </section>
      </div>

      {/* Row 2: Resilience Design Experiments */}
      <section className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Resilience Design Experiments
            </h2>
            <p className="text-xs text-[#77796E]">
              Evaluate structural upgrades against the active fault baseline and save configurations
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveExperiment()}
            disabled={savingExp}
            className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {savingExp ? 'Saving...' : 'Save Experiment'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-5 text-xs">
          <label className="md:col-span-2 space-y-1">
            <span className="text-[#77796E]">Experiment Name</span>
            <input
              type="text"
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] px-3 py-1.5 text-[#292D25] focus:border-[#777B59] focus:bg-[#FFFEFA] focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[#77796E]">Reservoir W-03 Scale</span>
            <select
              value={reservoirBoost}
              onChange={(e) => setReservoirBoost(Number(e.target.value))}
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 font-mono text-[#292D25]"
            >
              <option value={1}>1.0x (Baseline)</option>
              <option value={1.4}>1.4x (+40%)</option>
              <option value={1.8}>1.8x (+80%)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#77796E]">Repair Crews</span>
            <select
              value={expCrews}
              onChange={(e) => setExpCrews(Number(e.target.value))}
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 font-mono text-[#292D25]"
            >
              {[1, 2, 3, 4, 5].map((c) => (
                <option key={c} value={c}>
                  {c} crews
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#77796E]">Portable Generators</span>
            <select
              value={expPortGen}
              onChange={(e) => setExpPortGen(Number(e.target.value))}
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 font-mono text-[#292D25]"
            >
              {[0, 1, 2, 3].map((g) => (
                <option key={g} value={g}>
                  {g} units
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#292D25]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={extraBackupHospital}
              onChange={(e) => setExtraBackupHospital(e.target.checked)}
              className="accent-[#777B59]"
            />
            Extra Backup Generator at Hospitals (H-01, H-02)
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={dualPowerPump}
              onChange={(e) => setDualPowerPump(e.target.checked)}
              className="accent-[#777B59]"
            />
            Dual Independent Power Feed to Pump P-04 (W-02)
          </label>
        </div>

        {/* Live Experiment Comparison Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEAE0] rounded border border-[#DCD9CE] bg-[#F8F6EF] text-xs">
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">Availability</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#3F6E4F] tabular-nums">
              {currentOutcome.essentialServiceAvailability.toFixed(1)}%
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">Recovery</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#292D25] tabular-nums">
              {currentOutcome.recoveryTime} ticks
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">Unmet Demand</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#292D25] tabular-nums">
              {currentOutcome.unmetDemandPct.toFixed(1)}%
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">Service Loss</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#292D25] tabular-nums">
              {currentOutcome.totalServiceLoss.toFixed(1)}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">Repair Cost</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#292D25] tabular-nums">
              ₹{currentOutcome.recoveryCost.toFixed(1)}L
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#77796E]">vs Baseline</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#777B59] tabular-nums">
              {currentOutcome.improvementOverBaselinePct >= 0 ? '+' : ''}
              {currentOutcome.improvementOverBaselinePct.toFixed(1)}% cut
            </div>
          </div>
        </div>

        {savedExperiments.length > 0 && (
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-2 pr-3 font-medium">Saved Experiment</th>
                  <th className="py-2 pr-3 font-medium">Parameters</th>
                  <th className="py-2 pr-3 text-right font-medium">Avail</th>
                  <th className="py-2 pr-3 text-right font-medium">Recovery</th>
                  <th className="py-2 pr-3 text-right font-medium">Loss Cut</th>
                  <th className="py-2 text-right font-medium">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {savedExperiments.map((item) => (
                  <tr key={item.config.id} className="hover:bg-[#F8F6EF]">
                    <td className="py-2 pr-3 font-medium text-[#292D25]">
                      {item.config.name}
                    </td>
                    <td className="py-2 pr-3 text-[#77796E]">
                      {item.config.description}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#3F6E4F] tabular-nums">
                      {item.outcome.essentialServiceAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#292D25] tabular-nums">
                      {item.outcome.recoveryTime}t
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#777B59] tabular-nums">
                      +{item.outcome.improvementOverBaselinePct.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleDeleteExperiment(item.config.id)
                        }
                        className="text-[#929489] hover:text-[#A83E3B]"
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
      </section>
    </div>
  );
};
