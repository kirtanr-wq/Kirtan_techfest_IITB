import React, { useMemo, useState } from 'react';
import { Eye, Layers, Play, Search, ShieldAlert, Zap } from 'lucide-react';
import type {
  FaultInjection,
  InfraCategory,
  InfraNode,
  SimulationResult,
  VulnerabilityDiscoveryResult,
} from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface FailureIntelModuleProps {
  nodes: InfraNode[];
  unmitigatedSim: SimulationResult;
  mitigatedSim: SimulationResult;
  vulnerability: VulnerabilityDiscoveryResult;
  faults: FaultInjection[];
  onInjectVulnerability: (nodeIds: string[]) => void;
  onInspectNodeInTwin?: (nodeId: string) => void;
  onProceedToFaultInjection?: () => void;
  onJumpToTick: (tick: number) => void;
  horizonTicks: number;
  onChangeHorizon: (h: number) => void;
}

export const FailureIntelModule: React.FC<FailureIntelModuleProps> = ({
  nodes,
  unmitigatedSim,
  mitigatedSim,
  vulnerability,
  onInjectVulnerability,
  onInspectNodeInTwin,
  onProceedToFaultInjection,
  onJumpToTick,
  horizonTicks,
  onChangeHorizon,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [vulnTab, setVulnTab] = useState<'nodes' | 'pairs' | 'spof'>('nodes');

  const recommendedFault = vulnerability.topNodes[0];

  const clusterSummaries = useMemo(() => {
    const categories: Array<{ id: InfraCategory; label: string }> = [
      { id: 'electricity', label: 'Electricity Grid' },
      { id: 'water', label: 'Water Supply' },
      { id: 'healthcare', label: 'Healthcare' },
      { id: 'communication', label: 'Communication' },
      { id: 'transport', label: 'Transport Corridors' },
      { id: 'emergency', label: 'Emergency Response' },
    ];
    return categories
      .map((cat) => {
        const items = vulnerability.topNodes.filter((v) => v.category === cat.id);
        const top = items[0];
        const avgCrit =
          items.length > 0
            ? items.reduce((s, i) => s + i.criticalityScore, 0) / items.length
            : 0;
        const spofCount = items.filter((i) => i.singlePointOfFailure).length;
        return {
          ...cat,
          top,
          avgCrit,
          spofCount,
          nodeCount: items.length,
        };
      })
      .sort((a, b) => b.avgCrit - a.avgCrit);
  }, [vulnerability.topNodes]);

  const lowBackupNodes = useMemo(() => {
    return nodes
      .filter((n) => n.backupCapacity <= 0.25 || n.backupDurationTicks <= 1)
      .map((n) => {
        const vuln = vulnerability.topNodes.find((v) => v.nodeId === n.id);
        return {
          node: n,
          criticality: vuln?.criticalityScore ?? n.criticalityScore,
          downstreamCount: vuln?.downstreamAffectedCount ?? 0,
        };
      })
      .sort((a, b) => b.criticality - a.criticality)
      .slice(0, 6);
  }, [nodes, vulnerability.topNodes]);

  // Build SVG polyline points for Availability Comparison Chart
  const chartWidth = 680;
  const chartHeight = 200;
  const padX = 36;
  const padY = 20;
  const innerW = chartWidth - padX * 2;
  const innerH = chartHeight - padY * 2;

  const toPoints = (sim: SimulationResult) =>
    sim.ticks
      .map((snap, i) => {
        const x = padX + (i / Math.max(1, sim.ticks.length - 1)) * innerW;
        const y =
          padY + ((100 - snap.essentialServiceAvailability) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const selectedEvent =
    unmitigatedSim.timeline.find((e) => e.id === selectedEventId) ??
    unmitigatedSim.timeline[0];

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="STAGE 04 · FAILURE ANALYSIS"
        title="Failure Intelligence & Vulnerability Analysis"
        whatItDoes="Analyses structural domino chains, single points of failure, vulnerable sector clusters, and assets with insufficient backup reserves."
        whyNeeded="Pinpoints which assets cause maximum city-wide disruption before you inject faults or allocate limited recovery crews."
        whatToDo="Review vulnerable clusters and low-backup nodes below, then inspect the recommended critical node inside the Digital Twin."
        nextStepLabel={
          recommendedFault
            ? `Inspect Recommended Fault (${recommendedFault.code})`
            : 'Continue to Fault Injection'
        }
        onNextStep={() => {
          if (recommendedFault && onInspectNodeInTwin) {
            onInspectNodeInTwin(recommendedFault.nodeId);
          } else if (onProceedToFaultInjection) {
            onProceedToFaultInjection();
          }
        }}
        secondaryActionLabel="Continue to Fault Injection"
        onSecondaryAction={onProceedToFaultInjection}
      />

      {/* Section 0: Vulnerable Infrastructure Clusters & Insufficient Backup Capacity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <Layers className="h-4 w-4 text-cyan-400" />
                Vulnerable Infrastructure Clusters
              </h2>
              <p className="text-xs text-slate-400">
                Sector exposure ranked by average criticality and single-point bottlenecks
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {clusterSummaries.map((cluster) => (
              <div
                key={cluster.id}
                className="rounded-md border border-slate-800 bg-[#0B111B] p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">
                    {cluster.label}
                  </span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    Avg {cluster.avgCrit.toFixed(0)}
                  </span>
                </div>
                {cluster.top && (
                  <div className="text-[11px] text-slate-400 truncate">
                    Peak risk:{' '}
                    <span className="font-mono text-cyan-400">
                      {cluster.top.code}
                    </span>{' '}
                    ({cluster.top.downstreamAffectedCount} downstream)
                  </div>
                )}
                <div className="flex items-center justify-between pt-1 text-[10px] font-mono text-slate-500">
                  <span>{cluster.spofCount} SPOF node(s)</span>
                  {cluster.top && onInspectNodeInTwin && (
                    <button
                      type="button"
                      onClick={() => onInspectNodeInTwin(cluster.top.nodeId)}
                      className="text-cyan-400 hover:text-cyan-300"
                    >
                      Inspect {cluster.top.code} →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Nodes with Insufficient Backup Capacity
            </h2>
            <p className="text-xs text-slate-400">
              High-criticality assets with &le;25% backup coverage or &le;1 tick reserve duration
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 pr-3 font-medium">Asset</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Backup</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Reserve</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Cascade</th>
                  <th className="py-1.5 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {lowBackupNodes.map(({ node, downstreamCount }) => (
                  <tr key={node.id} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3">
                      <span className="font-mono font-semibold text-cyan-400 mr-1.5">
                        {node.code}
                      </span>
                      <span className="text-slate-200">{node.name}</span>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-rose-400 tabular-nums">
                      {Math.round(node.backupCapacity * 100)}%
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-amber-400 tabular-nums">
                      {node.backupDurationTicks}t
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                      {downstreamCount} nodes
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectNodeInTwin
                            ? onInspectNodeInTwin(node.id)
                            : onInjectVulnerability([node.id])
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0B111B] px-2 py-0.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/50"
                      >
                        <Eye className="h-3 w-3" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section 1: Cascading Failure Curve + Domino Effect Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Cascading Curve */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Cascading Service Availability Trajectory
              </h2>
              <p className="text-xs text-slate-400">
                Unmitigated failure propagation vs. CASCADE scheduled restoration
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Horizon</span>
              <select
                value={horizonTicks}
                onChange={(e) => onChangeHorizon(Number(e.target.value))}
                className="rounded border border-slate-700 bg-[#0B111B] px-2 py-1 font-mono text-slate-200"
              >
                <option value={16}>16 ticks</option>
                <option value={24}>24 ticks</option>
                <option value={32}>32 ticks</option>
              </select>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-auto rounded border border-slate-800/80 bg-[#080D15]"
          >
            {[0, 25, 50, 75, 100].map((val) => {
              const y = padY + ((100 - val) / 100) * innerH;
              return (
                <g key={val}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartWidth - padX}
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

            <polyline
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.2"
              points={toPoints(unmitigatedSim)}
            />
            <polyline
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.2"
              points={toPoints(mitigatedSim)}
            />
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="inline-block h-0.5 w-4 bg-rose-500" />
                Unmitigated Cascade (Min {unmitigatedSim.metrics.minAvailability.toFixed(1)}%)
              </span>
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="inline-block h-0.5 w-4 bg-cyan-400" />
                With Recovery (Avg {mitigatedSim.metrics.avgAvailability.toFixed(1)}%)
              </span>
            </div>
            <span className="font-mono text-slate-400 tabular-nums">
              Loss: {unmitigatedSim.metrics.totalServiceLoss.toFixed(1)} vs {mitigatedSim.metrics.totalServiceLoss.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Right: Domino Effect Timeline */}
        <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#111827] p-5 flex flex-col">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Domino Effect Propagation Timeline
              </h2>
              <p className="text-xs text-slate-400">
                Exact simulated state transitions across dependency chains ({unmitigatedSim.timeline.length} events)
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-64 overflow-y-auto divide-y divide-slate-800/70 pr-1">
            {unmitigatedSim.timeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No cascading transitions recorded. Trigger a node fault in Digital Twin or select a demo scenario.
              </div>
            ) : (
              unmitigatedSim.timeline.map((ev) => {
                const active = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setSelectedEventId(ev.id);
                      onJumpToTick(ev.tick);
                    }}
                    className={`flex w-full items-start justify-between gap-3 px-2.5 py-2.5 text-left text-xs transition-colors ${
                      active ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-semibold text-cyan-400 tabular-nums">
                          T+{ev.tick}
                        </span>
                        <span className="font-semibold text-slate-100">
                          {ev.nodeCode}
                        </span>
                        <span className="text-slate-400 truncate">
                          {ev.nodeName}
                        </span>
                      </div>
                      <p className="text-slate-300">{ev.cause}</p>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <div className="text-[11px] text-amber-400">
                        {ev.prevStatus} → {ev.newStatus}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        -{ev.serviceImpactPct.toFixed(1)}% pop
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {selectedEvent && (
            <div className="mt-3 rounded border border-slate-800 bg-[#0B111B] p-3 text-xs text-slate-300">
              <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                <span>
                  Selected Event: T+{selectedEvent.tick} · {selectedEvent.nodeCode}
                </span>
                {selectedEvent.triggeringNodeCode && (
                  <span>
                    Root Dependency: {selectedEvent.triggeringNodeCode} ({selectedEvent.triggeringDependency})
                  </span>
                )}
              </div>
              <div className="mt-1 text-slate-200">{selectedEvent.cause}</div>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Hidden Vulnerability Discovery Engine */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <Search className="h-4 w-4 text-cyan-400" />
              Hidden Vulnerability Discovery
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {vulnerability.formulaSummary}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#0B111B] p-1">
            <button
              type="button"
              onClick={() => setVulnTab('nodes')}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                vulnTab === 'nodes'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Critical Components ({vulnerability.topNodes.length})
            </button>
            <button
              type="button"
              onClick={() => setVulnTab('pairs')}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                vulnTab === 'pairs'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Dangerous Pairs ({vulnerability.dangerousPairs.length})
            </button>
            <button
              type="button"
              onClick={() => setVulnTab('spof')}
              className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                vulnTab === 'spof'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Single Points of Failure ({vulnerability.singlePointsOfFailure.length})
            </button>
          </div>
        </div>

        {vulnTab === 'nodes' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Asset</th>
                  <th className="py-2 pr-4 text-right font-medium">Criticality</th>
                  <th className="py-2 pr-4 text-right font-medium">Affected</th>
                  <th className="py-2 pr-4 text-right font-medium">Peak Disrupt</th>
                  <th className="py-2 pr-4 text-right font-medium">Centrality</th>
                  <th className="py-2 pr-4 text-right font-medium">Redundancy</th>
                  <th className="py-2 pr-4 font-medium">Critical Cascade Path</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {vulnerability.topNodes.slice(0, 10).map((item) => (
                  <tr key={item.nodeId} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-100">
                        <span className="font-mono text-cyan-400 mr-1.5">
                          {item.code}
                        </span>
                        {item.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {item.singlePointOfFailure ? 'SPOF · ' : ''}
                        {item.isBottleneck ? 'Bottleneck · ' : ''}
                        {item.criticalFacilitiesAffected} critical facilities impacted
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-amber-400 tabular-nums">
                      {item.criticalityScore.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-200 tabular-nums">
                      {item.downstreamAffectedCount} nodes
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-rose-400 tabular-nums">
                      {item.populationImpactedPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {item.dependencyCentrality.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {(item.redundancyIndex * 100).toFixed(0)}%
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-300">
                      {item.criticalPath.join(' → ')}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onInspectNodeInTwin && (
                          <button
                            type="button"
                            onClick={() => onInspectNodeInTwin(item.nodeId)}
                            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0B111B] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" />
                            Inspect Node
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInjectVulnerability([item.nodeId])}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/50 hover:bg-slate-700 whitespace-nowrap"
                        >
                          <Play className="h-3 w-3" />
                          Simulate Fault
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {vulnTab === 'pairs' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {vulnerability.dangerousPairs.map((pair) => (
              <div
                key={`${pair.nodeAId}-${pair.nodeBId}`}
                className="flex flex-col justify-between gap-3 rounded-md border border-slate-800 bg-[#0B111B] p-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-rose-400">
                      {pair.nodeACode} + {pair.nodeBCode}
                    </span>
                    <span className="font-mono text-amber-400 tabular-nums">
                      Synergy {pair.synergyAmplification.toFixed(2)}x · Floor {pair.minAvailabilityPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-100">
                    {pair.nodeAName} &amp; {pair.nodeBName}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{pair.explanation}</p>
                </div>
                <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs">
                  <span className="font-mono text-slate-300 tabular-nums">
                    Combined Loss: {pair.combinedServiceLoss.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInjectVulnerability([pair.nodeAId, pair.nodeBId])}
                    className="inline-flex items-center gap-1 rounded bg-rose-600/85 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                  >
                    <Zap className="h-3 w-3" />
                    Test Pair Failure
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {vulnTab === 'spof' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {vulnerability.singlePointsOfFailure.map((spof) => (
              <div
                key={spof.nodeId}
                className="rounded-md border border-slate-800 bg-[#0B111B] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-mono font-semibold text-amber-400">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {spof.code} · {spof.category}
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    Score {spof.criticalityScore.toFixed(1)}
                  </span>
                </div>
                <div className="text-sm font-medium text-slate-100">{spof.name}</div>
                <p className="text-xs leading-relaxed text-slate-400">
                  {spof.explanation}
                </p>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="font-mono text-slate-400">
                    Path: {spof.criticalPath.join(' → ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInjectVulnerability([spof.nodeId])}
                    className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap"
                  >
                    Inject Fault →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
