import React, { useMemo, useState } from 'react';
import { Eye, Play, ShieldAlert, Zap } from 'lucide-react';
import type {
  FaultInjection,
  InfraCategory,
  InfraNode,
  SimulationResult,
  VulnerabilityDiscoveryResult,
} from '../engine/types.ts';
import { PageHeader } from './WorkflowChrome.tsx';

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

  // SVG polyline geometry
  const chartWidth = 680;
  const chartHeight = 196;
  const padX = 36;
  const padY = 18;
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
      <PageHeader
        title="Failure Intelligence"
        description="Cascading service loss, domino propagation chains, and structural vulnerability rankings."
        actions={
          <>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[#77796E]">Horizon</span>
              <select
                value={horizonTicks}
                onChange={(e) => onChangeHorizon(Number(e.target.value))}
                className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-1 font-mono text-xs text-[#292D25] focus:border-[#777B59] focus:outline-none"
              >
                <option value={16}>16 ticks</option>
                <option value={24}>24 ticks</option>
                <option value={32}>32 ticks</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                if (recommendedFault && onInspectNodeInTwin) {
                  onInspectNodeInTwin(recommendedFault.nodeId);
                } else if (onProceedToFaultInjection) {
                  onProceedToFaultInjection();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5" />
              {recommendedFault
                ? `Inspect Recommended Fault (${recommendedFault.code})`
                : 'Inspect Recommended Fault'}
            </button>
          </>
        }
      />

      {/* Primary Row: Cascading Availability Curve + Domino Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Cascading Service Availability
            </h2>
            <p className="text-xs text-[#77796E]">
              Unmitigated propagation vs. scheduled recovery across {horizonTicks} ticks
            </p>
          </div>

          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-auto rounded border border-[#DCD9CE] bg-[#F8F6EF]"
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
                    stroke="#DCD9CE"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#77796E"
                    fontSize="9.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            <polyline
              fill="none"
              stroke="#B54743"
              strokeWidth="2.2"
              points={toPoints(unmitigatedSim)}
            />
            <polyline
              fill="none"
              stroke="#777B59"
              strokeWidth="2.2"
              points={toPoints(mitigatedSim)}
            />
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5 text-[#292D25]">
                <span className="inline-block h-0.5 w-4 bg-[#B54743]" />
                Unmitigated (Min {unmitigatedSim.metrics.minAvailability.toFixed(1)}%)
              </span>
              <span className="flex items-center gap-1.5 text-[#292D25]">
                <span className="inline-block h-0.5 w-4 bg-[#777B59]" />
                With Recovery (Avg {mitigatedSim.metrics.avgAvailability.toFixed(1)}%)
              </span>
            </div>
            <span className="font-mono text-[#77796E] tabular-nums">
              Loss: {unmitigatedSim.metrics.totalServiceLoss.toFixed(1)} →{' '}
              {mitigatedSim.metrics.totalServiceLoss.toFixed(1)}
            </span>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Domino Propagation Timeline
              </h2>
              <p className="text-xs text-[#77796E]">
                Simulated state transitions across dependency chains
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#77796E] tabular-nums">
              {unmitigatedSim.timeline.length} events
            </span>
          </div>

          <div className="mt-3 max-h-56 overflow-y-auto divide-y divide-[#ECEAE0] border-t border-[#ECEAE0]">
            {unmitigatedSim.timeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#77796E]">
                No cascading transitions recorded in the current baseline.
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
                    className={`flex w-full items-start justify-between gap-3 px-2 py-2 text-left text-xs transition-colors ${
                      active ? 'bg-[#ECEEE4]' : 'hover:bg-[#F8F6EF]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-semibold text-[#777B59] tabular-nums">
                          T+{ev.tick}
                        </span>
                        <span className="font-semibold text-[#292D25]">
                          {ev.nodeCode}
                        </span>
                        <span className="text-[#77796E] truncate">
                          {ev.nodeName}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#77796E]">{ev.cause}</p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-[11px] font-medium text-[#B66D50]">
                        {ev.prevStatus} → {ev.newStatus}
                      </div>
                      <div className="text-[10px] text-[#929489]">
                        -{ev.serviceImpactPct.toFixed(1)}% pop
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {selectedEvent && (
            <div className="mt-3 rounded border border-[#DCD9CE] bg-[#F8F6EF] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#77796E]">
                <span>
                  T+{selectedEvent.tick} · {selectedEvent.nodeCode}
                </span>
                {selectedEvent.triggeringNodeCode && (
                  <span>
                    Root: {selectedEvent.triggeringNodeCode} (
                    {selectedEvent.triggeringDependency})
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[#292D25]">{selectedEvent.cause}</div>
            </div>
          )}
        </section>
      </div>

      {/* Structural Vulnerability Discovery */}
      <section className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Hidden Vulnerability Discovery
            </h2>
            <p className="text-xs text-[#77796E]">
              Single-node stress tests, synergistic failure pairs, and single points of failure
            </p>
          </div>

          <div className="flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#F5F3EB] p-0.5">
            {(
              [
                { id: 'nodes', label: `Critical Components (${vulnerability.topNodes.length})` },
                { id: 'pairs', label: `Dangerous Pairs (${vulnerability.dangerousPairs.length})` },
                { id: 'spof', label: `Single Points of Failure (${vulnerability.singlePointsOfFailure.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVulnTab(tab.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  vulnTab === tab.id
                    ? 'bg-[#FFFEFA] text-[#292D25] shadow-xs'
                    : 'text-[#77796E] hover:text-[#292D25]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {vulnTab === 'nodes' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-2 pr-4 font-medium">Asset</th>
                  <th className="py-2 pr-4 text-right font-medium">Criticality</th>
                  <th className="py-2 pr-4 text-right font-medium">Affected</th>
                  <th className="py-2 pr-4 text-right font-medium">Peak Disrupt</th>
                  <th className="py-2 pr-4 text-right font-medium">Redundancy</th>
                  <th className="py-2 pr-4 font-medium">Critical Path</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {vulnerability.topNodes.slice(0, 10).map((item) => (
                  <tr key={item.nodeId} className="hover:bg-[#F8F6EF]">
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-[#292D25]">
                        <span className="font-mono text-[#777B59] mr-1.5">
                          {item.code}
                        </span>
                        {item.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#77796E]">
                        {item.singlePointOfFailure ? 'SPOF · ' : ''}
                        {item.isBottleneck ? 'Bottleneck · ' : ''}
                        {item.criticalFacilitiesAffected} critical facilities
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-[#B66D50] tabular-nums">
                      {item.criticalityScore.toFixed(1)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#292D25] tabular-nums">
                      {item.downstreamAffectedCount}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#A83E3B] tabular-nums">
                      {item.populationImpactedPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#77796E] tabular-nums">
                      {(item.redundancyIndex * 100).toFixed(0)}%
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-[#77796E]">
                      {item.criticalPath.join(' → ')}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onInspectNodeInTwin && (
                          <button
                            type="button"
                            onClick={() => onInspectNodeInTwin(item.nodeId)}
                            className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-1 text-[11px] font-medium text-[#292D25] hover:border-[#BDB9AA] whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3 text-[#77796E]" />
                            Inspect
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInjectVulnerability([item.nodeId])}
                          className="inline-flex items-center gap-1 rounded border border-[#777B59] bg-[#ECEEE4] px-2 py-1 text-[11px] font-medium text-[#292D25] hover:bg-[#E2E5D6] whitespace-nowrap"
                        >
                          <Play className="h-3 w-3 text-[#777B59]" />
                          Simulate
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
          <div className="divide-y divide-[#ECEAE0] border-t border-[#ECEAE0]">
            {vulnerability.dangerousPairs.map((pair) => (
              <div
                key={`${pair.nodeAId}-${pair.nodeBId}`}
                className="flex flex-wrap items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#A83E3B]">
                      {pair.nodeACode} + {pair.nodeBCode}
                    </span>
                    <span className="font-medium text-[#292D25]">
                      {pair.nodeAName} &amp; {pair.nodeBName}
                    </span>
                    <span className="font-mono text-[11px] text-[#B66D50] tabular-nums">
                      {pair.synergyAmplification.toFixed(2)}x synergy · Floor{' '}
                      {pair.minAvailabilityPct.toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-xs text-[#77796E]">{pair.explanation}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-[#77796E] tabular-nums">
                    Loss {pair.combinedServiceLoss.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onInjectVulnerability([pair.nodeAId, pair.nodeBId])
                    }
                    className="inline-flex items-center gap-1 rounded bg-[#B66D50] px-2.5 py-1 text-[11px] font-medium text-[#FFFEFA] hover:bg-[#9D5B40] whitespace-nowrap"
                  >
                    <Zap className="h-3 w-3" />
                    Test Pair
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {vulnTab === 'spof' && (
          <div className="divide-y divide-[#ECEAE0] border-t border-[#ECEAE0]">
            {vulnerability.singlePointsOfFailure.map((spof) => (
              <div
                key={spof.nodeId}
                className="flex flex-wrap items-start justify-between gap-4 py-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <ShieldAlert className="h-3.5 w-3.5 text-[#B66D50]" />
                    <span className="font-mono font-semibold text-[#292D25]">
                      {spof.code}
                    </span>
                    <span className="font-medium text-[#292D25]">
                      {spof.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#77796E]">
                      {spof.category} · Score {spof.criticalityScore.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-[#77796E]">{spof.explanation}</p>
                  <div className="font-mono text-[11px] text-[#929489]">
                    Path: {spof.criticalPath.join(' → ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInjectVulnerability([spof.nodeId])}
                  className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-[11px] font-medium text-[#292D25] hover:border-[#777B59] whitespace-nowrap"
                >
                  Inject Fault →
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Secondary Row: Vulnerable Clusters & Low Backup Nodes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Vulnerable Infrastructure Clusters
            </h2>
            <p className="text-xs text-[#77796E]">
              Sector exposure by average criticality and single-point bottlenecks
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-1.5 pr-3 font-medium">Sector</th>
                  <th className="py-1.5 pr-3 font-medium">Peak Risk</th>
                  <th className="py-1.5 pr-3 text-right font-medium">SPOFs</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Avg Crit</th>
                  <th className="py-1.5 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {clusterSummaries.map((cluster) => (
                  <tr key={cluster.id} className="hover:bg-[#F8F6EF]">
                    <td className="py-2 pr-3 font-medium text-[#292D25]">
                      {cluster.label}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-[#77796E]">
                      {cluster.top ? (
                        <>
                          <span className="font-semibold text-[#292D25]">
                            {cluster.top.code}
                          </span>{' '}
                          ({cluster.top.downstreamAffectedCount} down)
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#77796E] tabular-nums">
                      {cluster.spofCount}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-medium text-[#B66D50] tabular-nums">
                      {cluster.avgCrit.toFixed(0)}
                    </td>
                    <td className="py-2 text-right">
                      {cluster.top && onInspectNodeInTwin && (
                        <button
                          type="button"
                          onClick={() => onInspectNodeInTwin(cluster.top.nodeId)}
                          className="font-mono text-[11px] text-[#777B59] hover:text-[#292D25]"
                        >
                          {cluster.top.code} →
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Nodes with Insufficient Backup Capacity
            </h2>
            <p className="text-xs text-[#77796E]">
              Assets with &le;25% backup coverage or &le;1 tick reserve
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-1.5 pr-3 font-medium">Asset</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Backup</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Reserve</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Cascade</th>
                  <th className="py-1.5 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {lowBackupNodes.map(({ node, downstreamCount }) => (
                  <tr key={node.id} className="hover:bg-[#F8F6EF]">
                    <td className="py-2 pr-3">
                      <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                        {node.code}
                      </span>
                      <span className="text-[#292D25]">{node.name}</span>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#A83E3B] tabular-nums">
                      {Math.round(node.backupCapacity * 100)}%
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#B66D50] tabular-nums">
                      {node.backupDurationTicks}t
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#77796E] tabular-nums">
                      {downstreamCount}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectNodeInTwin
                            ? onInspectNodeInTwin(node.id)
                            : onInjectVulnerability([node.id])
                        }
                        className="font-mono text-[11px] text-[#777B59] hover:text-[#292D25]"
                      >
                        Inspect →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
