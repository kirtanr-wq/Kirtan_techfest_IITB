import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Save } from 'lucide-react';
import type { SimulationHistoryEntry } from '../../server/store.ts';
import type {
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
import { DisclosureSection, PageHeader } from './WorkflowChrome.tsx';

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

export const SimulationHistoryModule: React.FC<
  SimulationHistoryModuleProps
> = ({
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
  const [compareBId, setCompareBId] = useState<string>(
    history[1]?.id ?? history[0]?.id ?? ''
  );

  const runA = useMemo(
    () => history.find((h) => h.id === compareAId) ?? history[0],
    [history, compareAId]
  );
  const runB = useMemo(
    () => history.find((h) => h.id === compareBId) ?? history[1] ?? history[0],
    [history, compareBId]
  );

  const strategyEval = optimization.strategies[activeStrategy];

  // Independent, honest 4-step walkthrough strictly reflecting real persisted history
  const demoBeats: PageDemoBeat[] = useMemo(() => {
    return [
      {
        id: 'hist-archive',
        title: 'Persisted Simulation Archive',
        description:
          history.length > 0
            ? 'Simulation History stores real saved runs on the backend with their exact scenario faults, availability floor, total service loss, and winning recovery strategy.'
            : 'Simulation History stores real executed runs on the backend so you can audit and restore them later—no synthetic placeholder runs are fabricated.',
        readout: `${history.length} saved run${history.length === 1 ? '' : 's'} on disk`,
        highlightTarget: 'archive',
        placement: 'bottom',
      },
      {
        id: 'hist-save',
        title: 'Save or Start a New Run',
        description:
          'Click Save Current Simulation to capture the active scenario, fault list, crew repairs, and current tick, or start a fresh Scenario Simulation.',
        readout: `Current run: ${liveSimulation.metrics.avgAvailability.toFixed(1)}% avg avail`,
        highlightTarget: 'actions',
        placement: 'bottom',
      },
      {
        id: 'hist-compare',
        title: 'Side-by-Side Run Comparison',
        description:
          'Expand Saved Run Comparison to select any two archived simulations and compare availability floors, service loss, fault counts, and generator status.',
        readout:
          history.length > 1
            ? '2+ runs ready to compare'
            : 'Save 2 runs to compare side-by-side',
        highlightTarget: 'compare',
        placement: 'top',
      },
      {
        id: 'hist-log',
        title: 'Audit Trail & Decision Traceability',
        description:
          'The Active Fault & Recovery Decision Log records why each repair step was prioritized—ensuring every CASCADE recommendation is transparent and reproducible.',
        readout: `${strategyEval.explanations.length} decisions · ${liveSimulation.timeline.length} events`,
        highlightTarget: 'log',
        placement: 'top',
      },
    ];
  }, [
    history.length,
    liveSimulation.metrics.avgAvailability,
    liveSimulation.timeline.length,
    strategyEval.explanations.length,
  ]);

  const demo = usePageDemo({
    pageId: 'history',
    beats: demoBeats,
  });

  return (
    <div className="space-y-6">
      <div
        data-demo-target="actions"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('actions')
        )}`}
      >
        <PageHeader
          title="Simulation History"
          description="Persistent simulation snapshots stored on the backend — reopen any record to restore its exact faults, repairs, and tick state."
          onReplayDemo={demo.replayDemo}
          demoActive={demo.isActive}
          actions={
            <>
              <button
                type="button"
                onClick={onSaveCurrentRun}
                disabled={savingRun}
                className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRun ? 'Saving...' : 'Save Current Simulation'}
              </button>
              <button
                type="button"
                onClick={onStartNewSimulation}
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-[#77796E]" />
                New Scenario
              </button>
            </>
          }
        />
      </div>

      <PageDemoBar
        pageTitle="Simulation History"
        purpose="Access, reopen, and compare real simulations persisted to the backend store."
        demo={demo}
        beats={demoBeats}
      />

      {/* Primary Table: Saved Simulation Runs */}
      <section
        data-demo-target="archive"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-3 ${demoHighlightClass(
          demo.isHighlighted('archive')
        )}`}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#292D25]">
            Saved Simulation Runs
          </h2>
          <span className="font-mono text-[11px] text-[#77796E] tabular-nums">
            {history.length} saved
          </span>
        </div>

        {history.length === 0 ? (
          <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] py-10 text-center text-xs text-[#77796E]">
            No simulation runs saved yet. Click{' '}
            <strong className="text-[#292D25]">Save Current Simulation</strong>{' '}
            to store a restorable snapshot.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-2 pr-3 font-medium">Run ID</th>
                  <th className="py-2 pr-3 font-medium">Scenario</th>
                  <th className="py-2 pr-3 font-medium">Faults</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Avg Avail
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Min Floor
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">Loss</th>
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="py-2 pr-3 font-medium">Saved At</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F8F6EF]">
                    <td className="py-2.5 pr-3 font-mono font-medium text-[#777B59]">
                      {entry.id}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#292D25]">
                      {entry.scenarioName}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#77796E]">
                      {entry.faultNodes.join(', ') || 'None'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-medium text-[#3F6E4F] tabular-nums">
                      {entry.avgAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[#B66D50] tabular-nums">
                      {entry.minAvailability.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[#292D25] tabular-nums">
                      {entry.totalServiceLoss.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#292D25]">
                      <div>
                        {entry.bestStrategy} (+
                        {entry.cascadeAdvantagePct.toFixed(1)}%)
                      </div>
                      {entry.generatorStatusSummary &&
                      entry.generatorStatusSummary.length > 0 ? (
                        <div className="text-[10px] text-[#77796E]">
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
                        <div className="text-[10px] text-[#77796E]">
                          Gen:{' '}
                          {entry.portableGenerators
                            .map((g) => g.nodeId)
                            .join(', ')}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#77796E] tabular-nums">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onReopenSimulation(entry)}
                        className="inline-flex items-center gap-1 rounded border border-[#777B59] bg-[#ECEEE4] px-2.5 py-1 text-[11px] font-medium text-[#292D25] hover:bg-[#E2E5D6] transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3 text-[#777B59]" />
                        Reopen Saved Simulation
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Saved Run Comparison */}
      <div
        data-demo-target="compare"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('compare')
        )}`}
      >
        <DisclosureSection
          title="Saved Run Comparison"
          summary={
            history.length > 1
              ? 'Compare 2 saved runs'
              : `${history.length} saved`
          }
          defaultOpen={history.length > 1}
        >
          {history.length === 0 ? (
            <div className="text-xs text-[#77796E]">
              Save at least one simulation run to compare metrics side-by-side.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={runA?.id ?? ''}
                  onChange={(e) => setCompareAId(e.target.value)}
                  aria-label="Compare Run A"
                  className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 text-[#292D25]"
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
                  className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 text-[#292D25]"
                >
                  {history.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id} · {h.scenarioName}
                    </option>
                  ))}
                </select>
              </div>

              {runA && runB && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[runA, runB].map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-4 space-y-1.5 font-mono"
                    >
                      <div className="font-sans font-medium text-[#292D25] truncate">
                        {item.scenarioName}
                      </div>
                      <div className="flex justify-between text-[#77796E]">
                        <span>Avg Avail</span>
                        <span className="font-semibold text-[#3F6E4F]">
                          {item.avgAvailability.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex justify-between text-[#77796E]">
                        <span>Min Floor</span>
                        <span className="text-[#B66D50]">
                          {item.minAvailability.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex justify-between text-[#77796E]">
                        <span>Service Loss</span>
                        <span className="text-[#292D25]">
                          {item.totalServiceLoss.toFixed(1)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#77796E]">
                        <span>Faults</span>
                        <span className="text-[#292D25]">
                          {item.faultCount}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#77796E]">
                        <span>Generators</span>
                        <span className="text-right text-[#292D25]">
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
                            ? item.portableGenerators
                                .map((g) => g.nodeId)
                                .join(', ')
                            : 'None'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DisclosureSection>
      </div>

      <div
        data-demo-target="log"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('log')
        )}`}
      >
        <DisclosureSection
          title="Active Fault & Recovery Decision Log"
          summary={`${strategyEval.explanations.length} decisions · ${liveSimulation.timeline.length} events`}
        >
        <div className="divide-y divide-[#ECEAE0] max-h-72 overflow-y-auto text-xs">
          {strategyEval.explanations.map((exp) => (
            <div key={exp.stepIndex} className="py-2.5 first:pt-0 space-y-0.5">
              <div className="flex items-center justify-between font-mono">
                <span className="font-semibold text-[#777B59]">
                  Decision #{exp.stepIndex} · T+{exp.decisionTick} ·{' '}
                  {exp.selectedNodeCode}
                </span>
                <span className="font-medium text-[#3F6E4F] tabular-nums">
                  +{exp.calculatedServiceBenefit.toFixed(2)}% ESA
                </span>
              </div>
              <div className="text-[#77796E]">{exp.reasons[0]}</div>
            </div>
          ))}

          {liveSimulation.timeline.slice(0, 10).map((ev) => (
            <div
              key={ev.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="truncate text-[#292D25]">
                <span className="font-mono font-medium text-[#777B59] mr-1.5">
                  T+{ev.tick}
                </span>
                <span className="font-mono font-semibold mr-1.5">
                  {ev.nodeCode}
                </span>
                <span className="text-[#77796E]">{ev.cause}</span>
              </span>
              <span className="font-mono text-[11px] text-[#B66D50] shrink-0">
                {ev.prevStatus} → {ev.newStatus}
              </span>
            </div>
          ))}
        </div>
        </DisclosureSection>
      </div>
    </div>
  );
};
