import type {
  GeneratorPlacement,
  RepairActionSchedule,
} from './simulator.ts';
import type {
  DependencyType,
  FaultInjection,
  InfraCategory,
  InfraEdge,
  InfraNode,
  NodeStatus,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  SimulationResult,
} from './types.ts';

export type StoryPhase =
  | 'INITIAL_INCIDENT'
  | 'DIRECT_IMPACT'
  | 'SECONDARY_CASCADE'
  | 'INTERVENTION'
  | 'RECOVERY';

export interface InitialIncidentItem {
  nodeId: string;
  code: string;
  name: string;
  category: InfraCategory;
  sectorLabel: string;
  initialState: string;
  cause: string;
  severityPct: number;
  startTick: number;
  worstServicePct: number;
  plainExplanation: string;
}

export interface DirectImpactItem {
  nodeId: string;
  code: string;
  name: string;
  category: InfraCategory;
  sectorLabel: string;
  sourceNodeId: string;
  sourceCode: string;
  sourceName: string;
  dependencyType: DependencyType;
  dependencyPlain: string;
  edgeDescription: string;
  edgeState: 'FAILED' | 'STRESSED';
  firstAffectedTick: number;
  worstStatus: NodeStatus;
  worstServicePct: number;
  plainExplanation: string;
}

export interface IndirectCascadeItem {
  nodeId: string;
  code: string;
  name: string;
  category: InfraCategory;
  sectorLabel: string;
  chainCodes: string[];
  chainNames: string[];
  firstAffectedTick: number;
  worstStatus: NodeStatus;
  worstServicePct: number;
  plainExplanation: string;
}

export interface BottleneckFinding {
  nodeId: string;
  code: string;
  name: string;
  sectorLabel: string;
  downstreamAffectedCount: number;
  plainExplanation: string;
}

export interface AlternativePressureItem {
  edgeId: string;
  sourceCode: string;
  sourceName: string;
  targetCode: string;
  targetName: string;
  dependencyPlain: string;
  peakLoadRatio: number;
  plainExplanation: string;
}

export interface RepairInterventionItem {
  nodeId: string;
  code: string;
  name: string;
  sectorLabel: string;
  startTick: number;
  endTick: number;
  duration: number;
  crewLabel: string;
  requiredSkill: string;
  repairCost: number;
  sparePartsUsed: number;
  plainExplanation: string;
}

export interface BackupActivationItem {
  nodeId: string;
  code: string;
  name: string;
  backupCapacityPct: number;
  exhausted: boolean;
  plainExplanation: string;
}

export interface GeneratorActionItem {
  nodeId: string;
  code: string;
  name: string;
  startTick: number;
  boostPct: number;
  plainExplanation: string;
}

export interface UnresolvedIssueItem {
  nodeId: string;
  code: string;
  name: string;
  sectorLabel: string;
  finalStatus: NodeStatus;
  finalServicePct: number;
  reason: string;
}

export interface CityStoryEvent {
  id: string;
  tick: number;
  phase: StoryPhase;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  sectorLabel: string;
  title: string;
  plainExplanation: string;
  servicePct: number;
  triggeredBy: {
    nodeId: string;
    code: string;
    name: string;
    dependencyPlain: string;
  } | null;
  downstreamConsequences: Array<{
    nodeId: string;
    code: string;
    name: string;
    dependencyPlain: string;
    worstServicePct: number;
  }>;
}

export interface CityStateSnapshotSummary {
  label: string;
  operationalCount: number;
  disruptedCount: number;
  failedCount: number;
  availabilityPct: number;
  minAvailabilityPct: number;
  unmetDemandPct: number;
  totalServiceLoss: number;
}

export interface CityImpactAnalysis {
  hasIncident: boolean;
  scenarioName: string;
  headline: string;
  whatChanged: {
    incidents: InitialIncidentItem[];
    summary: string;
  };
  whatHappenedNext: {
    directImpacts: DirectImpactItem[];
    affectedSectors: string[];
    severedLinksCount: number;
    summary: string;
  };
  whatElseChanged: {
    indirectImpacts: IndirectCascadeItem[];
    bottlenecks: BottleneckFinding[];
    alternativePressure: AlternativePressureItem[];
    emergencyAndConnectivityNotes: string[];
    summary: string;
  };
  whatWasDone: {
    interventionMode: 'EXECUTED' | 'RECOMMENDED_PLAN';
    modeLabel: string;
    repairActions: RepairInterventionItem[];
    backupSystemsActivated: BackupActivationItem[];
    portableGeneratorsUsed: GeneratorActionItem[];
    recoveredNodeCodes: string[];
    unresolvedIssues: UnresolvedIssueItem[];
    summary: string;
  };
  beforeAfterComparison: {
    original: CityStateSnapshotSummary;
    afterIncident: CityStateSnapshotSummary;
    afterRecovery: CityStateSnapshotSummary;
    availabilityGainPct: number;
    finalAvailabilityGainPct: number;
    affectedNodesTotal: number;
    nodesRecoveredCount: number;
    recoveryTimeTicks: number;
    serviceLossAvoided: number;
    unmetDemandReducedPct: number;
    summary: string;
  };
  chronologicalTimeline: CityStoryEvent[];
}

const SECTOR_LABELS: Record<InfraCategory, string> = {
  electricity: 'Electricity',
  water: 'Water Supply',
  healthcare: 'Healthcare',
  transport: 'Transport & Access',
  communication: 'Communications',
  emergency: 'Emergency Response',
};

const DEPENDENCY_PLAIN: Record<DependencyType, string> = {
  power: 'electrical power',
  water: 'water supply',
  cooling: 'cooling water',
  comms: 'communications connectivity',
  access: 'road access',
  dispatch: 'emergency dispatch coordination',
};

const SKILL_PLAIN: Record<string, string> = {
  electrical: 'Electrical repair crew',
  hydraulic: 'Water & hydraulic crew',
  civil: 'Civil & transport crew',
  telecom: 'Telecom restoration crew',
  multi: 'Multi-utility crew',
};

function formatStatusPlain(status: NodeStatus): string {
  switch (status) {
    case 'FAILED':
      return 'stopped working';
    case 'CRITICAL':
      return 'dropped to critical levels';
    case 'DEGRADED':
      return 'became degraded';
    case 'RECOVERING':
      return 'began recovering';
    default:
      return 'operated normally';
  }
}

interface NodeSimStats {
  firstAffectedTick: number | null;
  worstTick: number;
  worstServiceLevel: number;
  worstStatus: NodeStatus;
  finalStatus: NodeStatus;
  finalServiceLevel: number;
  backupActivated: boolean;
  backupExhausted: boolean;
}

function summarizeNodeAcrossSimulation(
  node: InfraNode,
  sim: SimulationResult
): NodeSimStats {
  let firstAffectedTick: number | null = null;
  let worstTick = 0;
  let worstServiceLevel = 1;
  let worstStatus: NodeStatus = 'OPERATIONAL';
  let backupActivated = false;
  let backupExhausted = false;

  const severityRank: Record<NodeStatus, number> = {
    OPERATIONAL: 0,
    RECOVERING: 1,
    DEGRADED: 2,
    CRITICAL: 3,
    FAILED: 4,
  };

  for (const snap of sim.ticks) {
    const st = snap.nodeStates[node.id];
    if (!st) continue;
    if (
      firstAffectedTick === null &&
      (st.status !== 'OPERATIONAL' || st.serviceLevel < node.degradedThreshold)
    ) {
      firstAffectedTick = snap.tick;
    }
    if (
      st.serviceLevel < worstServiceLevel ||
      (st.serviceLevel === worstServiceLevel &&
        severityRank[st.status] > severityRank[worstStatus])
    ) {
      worstServiceLevel = st.serviceLevel;
      worstStatus = st.status;
      worstTick = snap.tick;
    }
    if (
      node.backupDurationTicks > 0 &&
      st.backupRemaining < node.backupDurationTicks - 0.01
    ) {
      backupActivated = true;
      if (st.backupRemaining <= 0.01) {
        backupExhausted = true;
      }
    }
  }

  const lastSnap = sim.ticks[sim.ticks.length - 1];
  const lastState = lastSnap?.nodeStates[node.id];

  return {
    firstAffectedTick,
    worstTick,
    worstServiceLevel,
    worstStatus,
    finalStatus: lastState?.status ?? 'OPERATIONAL',
    finalServiceLevel: lastState?.serviceLevel ?? 1,
    backupActivated,
    backupExhausted,
  };
}

export interface BuildCityImpactInput {
  nodes: InfraNode[];
  edges: InfraEdge[];
  faults: FaultInjection[];
  unmitigatedSim: SimulationResult;
  liveSim: SimulationResult;
  manualRepairs: RepairActionSchedule[];
  portableGenerators: GeneratorPlacement[];
  optimization: OptimizationComparisonResult;
  activeStrategy: RecoveryStrategyId;
  scenarioName: string;
}

/**
 * Deterministically translates real simulation runs, graph dependencies, and recovery actions
 * into a plain-language City Impact & Changes narrative with strict separation between
 * direct (1-hop) impacts, indirect (2+ hop) cascading consequences, and observed interventions.
 */
export function buildCityImpactAnalysis({
  nodes,
  edges,
  faults,
  unmitigatedSim,
  liveSim,
  manualRepairs,
  portableGenerators,
  optimization,
  activeStrategy,
  scenarioName,
}: BuildCityImpactInput): CityImpactAnalysis {
  const nodeMap = new Map<string, InfraNode>(nodes.map((n) => [n.id, n]));
  const outgoingMap = new Map<string, InfraEdge[]>();
  const incomingMap = new Map<string, InfraEdge[]>();
  for (const n of nodes) {
    outgoingMap.set(n.id, []);
    incomingMap.set(n.id, []);
  }
  for (const e of edges) {
    outgoingMap.get(e.sourceId)?.push(e);
    incomingMap.get(e.targetId)?.push(e);
  }

  const hasLiveInterventions =
    manualRepairs.length > 0 || portableGenerators.length > 0;
  const strategyEval = optimization.strategies[activeStrategy];
  const recoverySim = hasLiveInterventions ? liveSim : strategyEval.simulation;
  const interventionMode: 'EXECUTED' | 'RECOMMENDED_PLAN' = hasLiveInterventions
    ? 'EXECUTED'
    : 'RECOMMENDED_PLAN';
  const modeLabel = hasLiveInterventions
    ? 'Executed on Live Simulation'
    : `Projected ${strategyEval.strategyName} Plan (Ready to Execute)`;

  const originalSummary: CityStateSnapshotSummary = {
    label: 'Original City State',
    operationalCount: nodes.length,
    disruptedCount: 0,
    failedCount: 0,
    availabilityPct: 100,
    minAvailabilityPct: 100,
    unmetDemandPct: 0,
    totalServiceLoss: 0,
  };

  if (faults.length === 0) {
    return {
      hasIncident: false,
      scenarioName,
      headline:
        'Navapur is operating normally with no active infrastructure faults or cascading disruptions.',
      whatChanged: {
        incidents: [],
        summary: 'No infrastructure incidents have been triggered in the current scenario.',
      },
      whatHappenedNext: {
        directImpacts: [],
        affectedSectors: [],
        severedLinksCount: 0,
        summary: 'All dependency links are delivering full service.',
      },
      whatElseChanged: {
        indirectImpacts: [],
        bottlenecks: [],
        alternativePressure: [],
        emergencyAndConnectivityNotes: [],
        summary: 'No secondary cascades or indirect bottlenecks occurred.',
      },
      whatWasDone: {
        interventionMode,
        modeLabel,
        repairActions: [],
        backupSystemsActivated: [],
        portableGeneratorsUsed: [],
        recoveredNodeCodes: [],
        unresolvedIssues: [],
        summary: 'No repair crews or backup interventions are required.',
      },
      beforeAfterComparison: {
        original: originalSummary,
        afterIncident: { ...originalSummary, label: 'After Incident' },
        afterRecovery: { ...originalSummary, label: 'After Recovery' },
        availabilityGainPct: 0,
        finalAvailabilityGainPct: 0,
        affectedNodesTotal: 0,
        nodesRecoveredCount: 0,
        recoveryTimeTicks: 0,
        serviceLossAvoided: 0,
        unmetDemandReducedPct: 0,
        summary: 'City services remain at 100.0% baseline availability.',
      },
      chronologicalTimeline: [],
    };
  }

  // Compute per-node stats across unmitigated and recovery simulations
  const unmitStats = new Map<string, NodeSimStats>();
  const recStats = new Map<string, NodeSimStats>();
  for (const n of nodes) {
    unmitStats.set(n.id, summarizeNodeAcrossSimulation(n, unmitigatedSim));
    recStats.set(n.id, summarizeNodeAcrossSimulation(n, recoverySim));
  }

  const originFaultIds = new Set<string>(faults.map((f) => f.nodeId));
  const affectedInUnmitigated = new Set<string>(
    nodes
      .filter((n) => {
        const st = unmitStats.get(n.id);
        return st && (st.firstAffectedTick !== null || st.worstStatus !== 'OPERATIONAL');
      })
      .map((n) => n.id)
  );

  // Peak unmitigated tick snapshot (lowest availability)
  const peakUnmitSnap = unmitigatedSim.ticks.reduce(
    (worst, snap) =>
      snap.essentialServiceAvailability < worst.essentialServiceAvailability
        ? snap
        : worst,
    unmitigatedSim.ticks[0]
  );
  const lastUnmitSnap = unmitigatedSim.ticks[unmitigatedSim.ticks.length - 1];
  const lastRecSnap = recoverySim.ticks[recoverySim.ticks.length - 1];

  // A. WHAT CHANGED? (Initial Incident Events)
  const incidents: InitialIncidentItem[] = faults
    .slice()
    .sort((a, b) => a.startTick - b.startTick)
    .map((f) => {
      const node = nodeMap.get(f.nodeId);
      const st = unmitStats.get(f.nodeId);
      const severityPct = Math.round(f.severity * 100);
      const worstServicePct = Math.round((st?.worstServiceLevel ?? 0) * 100);
      const cause = f.label?.trim()
        ? f.label.trim()
        : `Infrastructure fault (${severityPct}% severity)`;
      const name = node?.name ?? f.nodeId;
      const code = node?.code ?? f.nodeId;
      const category: InfraCategory = node?.category ?? 'electricity';
      const sectorLabel = SECTOR_LABELS[category];
      const actionVerb =
        worstServicePct <= 15
          ? 'stopped working'
          : worstServicePct < 50
          ? 'suffered a severe drop in output'
          : 'became partially degraded';

      return {
        nodeId: f.nodeId,
        code,
        name,
        category,
        sectorLabel,
        initialState: '100% operational before the incident',
        cause,
        severityPct,
        startTick: f.startTick,
        worstServicePct,
        plainExplanation: `${name} (${code}) ${actionVerb} at T+${f.startTick} because of "${cause}" (${severityPct}% severity), dropping from 100% normal service to ${worstServicePct}% output.`,
      };
    });

  const whatChangedSummary =
    incidents.length === 1
      ? incidents[0].plainExplanation
      : `${incidents.length} initial infrastructure faults occurred (${incidents
          .map((i) => `${i.name} at T+${i.startTick}`)
          .join('; ')}), starting from 100% normal city operations.`;

  // B. WHAT HAPPENED NEXT? (Direct 1-Hop Consequences strictly from origin faults)
  const directImpactMap = new Map<string, DirectImpactItem>();
  let severedLinksCount = 0;

  for (const edge of edges) {
    if (!originFaultIds.has(edge.sourceId)) continue;
    const peakEdgeState = peakUnmitSnap?.edgeStates[edge.id]?.operationalState;
    const lastEdgeState = lastUnmitSnap?.edgeStates[edge.id]?.operationalState;
    const edgeFailedOrStressed: 'FAILED' | 'STRESSED' | null =
      peakEdgeState === 'FAILED' || lastEdgeState === 'FAILED'
        ? 'FAILED'
        : peakEdgeState === 'STRESSED' || lastEdgeState === 'STRESSED'
        ? 'STRESSED'
        : null;

    if (edgeFailedOrStressed === 'FAILED') {
      severedLinksCount++;
    }

    if (originFaultIds.has(edge.targetId)) continue;
    if (!affectedInUnmitigated.has(edge.targetId)) continue;

    const srcNode = nodeMap.get(edge.sourceId);
    const dstNode = nodeMap.get(edge.targetId);
    const dstStats = unmitStats.get(edge.targetId);
    if (!srcNode || !dstNode || !dstStats) continue;

    // Prefer the strongest/most critical direct link if multiple origin faults feed the same target
    const existing = directImpactMap.get(edge.targetId);
    if (existing && existing.edgeState === 'FAILED' && edgeFailedOrStressed !== 'FAILED') {
      continue;
    }

    const depPlain = DEPENDENCY_PLAIN[edge.dependencyType];
    const worstPct = Math.round(dstStats.worstServiceLevel * 100);
    const tick = dstStats.firstAffectedTick ?? dstStats.worstTick;

    directImpactMap.set(edge.targetId, {
      nodeId: dstNode.id,
      code: dstNode.code,
      name: dstNode.name,
      category: dstNode.category,
      sectorLabel: SECTOR_LABELS[dstNode.category],
      sourceNodeId: srcNode.id,
      sourceCode: srcNode.code,
      sourceName: srcNode.name,
      dependencyType: edge.dependencyType,
      dependencyPlain: depPlain,
      edgeDescription: edge.description,
      edgeState: edgeFailedOrStressed ?? 'STRESSED',
      firstAffectedTick: tick,
      worstStatus: dstStats.worstStatus,
      worstServicePct: worstPct,
      plainExplanation: `${dstNode.name} (${dstNode.code}) depended directly on ${srcNode.name} (${srcNode.code}) for ${depPlain}, so it ${formatStatusPlain(
        dstStats.worstStatus
      )} (dropping to ${worstPct}% service starting at T+${tick}).`,
    });
  }

  const directImpacts = Array.from(directImpactMap.values()).sort(
    (a, b) => a.firstAffectedTick - b.firstAffectedTick || a.worstServicePct - b.worstServicePct
  );
  const directAffectedIds = new Set<string>(directImpacts.map((d) => d.nodeId));

  const directSectors = Array.from(
    new Set([
      ...incidents.map((i) => i.sectorLabel),
      ...directImpacts.map((d) => d.sectorLabel),
    ])
  );

  const whatHappenedNextSummary =
    directImpacts.length === 0
      ? 'No directly connected downstream facilities lost service because backup capacity or alternate supply routes absorbed the immediate shock.'
      : `${directImpacts.length} directly connected ${
          directImpacts.length === 1 ? 'facility' : 'facilities'
        } across ${directSectors.join(', ')} immediately lost ${
          severedLinksCount > 0 ? `${severedLinksCount} critical dependency link(s)` : 'upstream supply'
        }.`;

  // C. WHAT ELSE CHANGED BECAUSE OF IT? (Indirect 2+ hop cascades, bottlenecks, alternative load, emergency/access)
  // BFS from origin faults strictly through affected nodes & directed edges to construct real causal chains
  const parentTrace = new Map<string, { prevId: string; edge: InfraEdge }>();
  const bfsQueue: string[] = Array.from(originFaultIds);
  const visited = new Set<string>(originFaultIds);

  while (bfsQueue.length > 0) {
    const cur = bfsQueue.shift()!;
    for (const e of outgoingMap.get(cur) ?? []) {
      if (!visited.has(e.targetId) && affectedInUnmitigated.has(e.targetId)) {
        visited.add(e.targetId);
        parentTrace.set(e.targetId, { prevId: cur, edge: e });
        bfsQueue.push(e.targetId);
      }
    }
  }

  const buildChain = (targetId: string): { codes: string[]; names: string[] } => {
    const ids: string[] = [targetId];
    let cur = targetId;
    let guard = 0;
    while (parentTrace.has(cur) && guard < 12) {
      const prev = parentTrace.get(cur)!.prevId;
      ids.unshift(prev);
      cur = prev;
      guard++;
    }
    return {
      codes: ids.map((id) => nodeMap.get(id)?.code ?? id),
      names: ids.map((id) => nodeMap.get(id)?.name ?? id),
    };
  };

  const indirectImpacts: IndirectCascadeItem[] = [];
  for (const nodeId of affectedInUnmitigated) {
    if (originFaultIds.has(nodeId) || directAffectedIds.has(nodeId)) continue;
    const node = nodeMap.get(nodeId);
    const st = unmitStats.get(nodeId);
    if (!node || !st) continue;
    const chain = buildChain(nodeId);
    const worstPct = Math.round(st.worstServiceLevel * 100);
    const tick = st.firstAffectedTick ?? st.worstTick;
    const parentInfo = parentTrace.get(nodeId);
    const immediateUpstream = parentInfo
      ? nodeMap.get(parentInfo.prevId)
      : undefined;
    const depPlain = parentInfo
      ? DEPENDENCY_PLAIN[parentInfo.edge.dependencyType]
      : 'upstream services';

    const plainExplanation = immediateUpstream
      ? `${node.name} (${node.code}) was affected indirectly because ${immediateUpstream.name} (${immediateUpstream.code}) could no longer supply full ${depPlain}—service fell to ${worstPct}% (path: ${chain.codes.join(
          ' → '
        )}).`
      : `${node.name} (${node.code}) experienced secondary service degradation to ${worstPct}% by T+${tick} due to combined upstream disruption.`;

    indirectImpacts.push({
      nodeId: node.id,
      code: node.code,
      name: node.name,
      category: node.category,
      sectorLabel: SECTOR_LABELS[node.category],
      chainCodes: chain.codes,
      chainNames: chain.names,
      firstAffectedTick: tick,
      worstStatus: st.worstStatus,
      worstServicePct: worstPct,
      plainExplanation,
    });
  }

  indirectImpacts.sort(
    (a, b) => a.firstAffectedTick - b.firstAffectedTick || a.worstServicePct - b.worstServicePct
  );

  // Bottlenecks: affected non-origin nodes whose disruption cascaded to >= 2 downstream affected nodes
  const bottlenecks: BottleneckFinding[] = [];
  for (const nodeId of affectedInUnmitigated) {
    if (originFaultIds.has(nodeId)) continue;
    const node = nodeMap.get(nodeId);
    if (!node) continue;
    const affectedChildren = (outgoingMap.get(nodeId) ?? [])
      .map((e) => e.targetId)
      .filter((tid) => !originFaultIds.has(tid) && affectedInUnmitigated.has(tid));
    const uniqueChildren = Array.from(new Set(affectedChildren));
    if (uniqueChildren.length >= 2) {
      const childNames = uniqueChildren
        .slice(0, 3)
        .map((id) => nodeMap.get(id)?.code ?? id)
        .join(', ');
      bottlenecks.push({
        nodeId: node.id,
        code: node.code,
        name: node.name,
        sectorLabel: SECTOR_LABELS[node.category],
        downstreamAffectedCount: uniqueChildren.length,
        plainExplanation: `${node.name} (${node.code}) acted as a cascade bottleneck: once it degraded, ${uniqueChildren.length} downstream assets (${childNames}${
          uniqueChildren.length > 3 ? '…' : ''
        }) also lost service.`,
      });
    }
  }
  bottlenecks.sort((a, b) => b.downstreamAffectedCount - a.downstreamAffectedCount);

  // Alternative/shared infrastructure pressure: non-origin edges that hit STRESSED or loadRatio > 1.0
  const alternativePressure: AlternativePressureItem[] = [];
  for (const edge of edges) {
    if (originFaultIds.has(edge.sourceId)) continue;
    let peakLoadRatio = 0;
    let sawStressed = false;
    for (const snap of unmitigatedSim.ticks) {
      const es = snap.edgeStates[edge.id];
      if (!es) continue;
      if (es.loadRatio > peakLoadRatio) peakLoadRatio = es.loadRatio;
      if (es.operationalState === 'STRESSED') sawStressed = true;
    }
    if (sawStressed && peakLoadRatio >= 1.0) {
      const src = nodeMap.get(edge.sourceId);
      const dst = nodeMap.get(edge.targetId);
      if (!src || !dst) continue;
      const depPlain = DEPENDENCY_PLAIN[edge.dependencyType];
      alternativePressure.push({
        edgeId: edge.id,
        sourceCode: src.code,
        sourceName: src.name,
        targetCode: dst.code,
        targetName: dst.name,
        dependencyPlain: depPlain,
        peakLoadRatio: Number(peakLoadRatio.toFixed(2)),
        plainExplanation: `${src.name} (${src.code}) carried elevated load (${Math.round(
          peakLoadRatio * 100
        )}% capacity ratio) while supplying ${depPlain} to ${dst.name} (${dst.code}).`,
      });
    }
  }
  alternativePressure.sort((a, b) => b.peakLoadRatio - a.peakLoadRatio);

  // Emergency access, healthcare, and connectivity notes (strictly from observed affected nodes)
  const emergencyAndConnectivityNotes: string[] = [];
  const checkSectorImpact = (
    cat: InfraCategory,
    label: string,
    template: (names: string[], minPct: number) => string
  ) => {
    const affectedCat = nodes
      .filter((n) => n.category === cat && affectedInUnmitigated.has(n.id))
      .map((n) => ({
        node: n,
        worstPct: Math.round((unmitStats.get(n.id)?.worstServiceLevel ?? 1) * 100),
      }))
      .sort((a, b) => a.worstPct - b.worstPct);
    if (affectedCat.length > 0) {
      emergencyAndConnectivityNotes.push(
        template(
          affectedCat.map((x) => `${x.node.name} (${x.node.code})`),
          affectedCat[0].worstPct
        )
      );
    } else if (label === 'emergency') {
      // Only mention unaffected if useful; keep notes focused on real changes
    }
  };

  checkSectorImpact('healthcare', 'healthcare', (names, minPct) =>
    `Healthcare risk: ${names.join(', ')} dropped as low as ${minPct}% effective capacity due to upstream utility disruptions.`
  );
  checkSectorImpact('emergency', 'emergency', (names, minPct) =>
    `Emergency response impact: ${names.join(', ')} dropped to ${minPct}% readiness during the outage.`
  );
  checkSectorImpact('transport', 'transport', (names, minPct) =>
    `Road access & mobility impact: ${names.join(', ')} degraded to ${minPct}%, slowing access to connected zones.`
  );
  checkSectorImpact('communication', 'communication', (names, minPct) =>
    `Communications & connectivity impact: ${names.join(', ')} fell to ${minPct}%, reducing dispatch and public telecom reliability.`
  );

  const whatElseChangedSummary =
    indirectImpacts.length === 0 && bottlenecks.length === 0
      ? 'The disruption stayed contained to the initial fault and its immediate neighbors without triggering deeper multi-hop cascades.'
      : `The initial disruption rippled into ${indirectImpacts.length} additional indirect ${
          indirectImpacts.length === 1 ? 'facility' : 'facilities'
        }${
          bottlenecks.length > 0
            ? `, amplified by ${bottlenecks.length} intermediate bottleneck${
                bottlenecks.length === 1 ? '' : 's'
              } (${bottlenecks.map((b) => b.code).join(', ')})`
            : ''
        }.`;

  // D. WHAT WAS DONE TO FIX IT?
  const repairActions: RepairInterventionItem[] = hasLiveInterventions
    ? manualRepairs
        .slice()
        .sort((a, b) => a.startTick - b.startTick)
        .map((r, idx) => {
          const node = nodeMap.get(r.nodeId);
          const code = node?.code ?? r.nodeId;
          const name = node?.name ?? r.nodeId;
          const cat: InfraCategory = node?.category ?? 'electricity';
          const skill = node?.requiredCrewSkill ?? 'multi';
          const duration = Math.max(1, r.endTick - r.startTick);
          return {
            nodeId: r.nodeId,
            code,
            name,
            sectorLabel: SECTOR_LABELS[cat],
            startTick: r.startTick,
            endTick: r.endTick,
            duration,
            crewLabel: `${SKILL_PLAIN[skill] ?? 'Repair crew'} #${idx + 1}`,
            requiredSkill: skill,
            repairCost: node?.repairCost ?? 0,
            sparePartsUsed: node?.sparePartsRequired ?? 1,
            plainExplanation: `A ${
              (SKILL_PLAIN[skill] ?? 'repair crew').toLowerCase()
            } repaired ${name} (${code}) from T+${r.startTick} to T+${r.endTick} (${duration} ticks).`,
          };
        })
    : strategyEval.tasks.map((t) => ({
        nodeId: t.nodeId,
        code: t.nodeCode,
        name: t.nodeName,
        sectorLabel: SECTOR_LABELS[t.category],
        startTick: t.startTick,
        endTick: t.endTick,
        duration: t.duration,
        crewLabel: `${SKILL_PLAIN[t.requiredSkill] ?? 'Crew'} #${t.crewIndex}`,
        requiredSkill: t.requiredSkill,
        repairCost: t.repairCost,
        sparePartsUsed: t.sparePartsUsed,
        plainExplanation: `${strategyEval.strategyName} schedules ${
          (SKILL_PLAIN[t.requiredSkill] ?? 'a repair crew').toLowerCase()
        } #${t.crewIndex} to restore ${t.nodeName} (${t.nodeCode}) from T+${t.startTick} to T+${t.endTick}.`,
      }));

  // Local backup systems that actually activated in the simulation
  const backupSystemsActivated: BackupActivationItem[] = nodes
    .filter((n) => {
      const u = unmitStats.get(n.id);
      const r = recStats.get(n.id);
      return Boolean(u?.backupActivated || r?.backupActivated);
    })
    .map((n) => {
      const u = unmitStats.get(n.id);
      const r = recStats.get(n.id);
      const capPct = Math.round(n.backupCapacity * 100);
      const exhausted = Boolean(r?.backupExhausted ?? u?.backupExhausted);
      return {
        nodeId: n.id,
        code: n.code,
        name: n.name,
        backupCapacityPct: capPct,
        exhausted,
        plainExplanation: `${n.name} (${n.code}) activated its on-site backup (${capPct}% capacity)${
          exhausted
            ? ', which eventually ran out before full grid power returned.'
            : ', cushioning service while upstream repairs took place.'
        }`,
      };
    });

  // Portable generators used (live or recommended)
  const portableGeneratorsUsed: GeneratorActionItem[] = hasLiveInterventions
    ? portableGenerators.map((g) => {
        const node = nodeMap.get(g.nodeId);
        const boostPct = Math.round(g.capacityBoost * 100);
        return {
          nodeId: g.nodeId,
          code: node?.code ?? g.nodeId,
          name: node?.name ?? g.nodeId,
          startTick: g.startTick,
          boostPct,
          plainExplanation: `A portable generator was deployed to ${
            node?.name ?? g.nodeId
          } (${node?.code ?? g.nodeId}) at T+${g.startTick}, providing up to +${boostPct}% emergency power.`,
        };
      })
    : strategyEval.generatorAssignments.map((g) => {
        const boostPct = Math.round(g.capacityBoost * 100);
        const nodeName = nodeMap.get(g.nodeId)?.name ?? g.nodeCode;
        return {
          nodeId: g.nodeId,
          code: g.nodeCode,
          name: nodeName,
          startTick: g.tick,
          boostPct,
          plainExplanation: `${strategyEval.strategyName} deploys a portable generator to ${nodeName} (${g.nodeCode}) at T+${g.tick} (+${boostPct}% emergency power).`,
        };
      });

  // Recovered nodes vs Unresolved issues
  const recoveredNodeCodes: string[] = [];
  const unresolvedIssues: UnresolvedIssueItem[] = [];

  for (const node of nodes) {
    const uEnd = lastUnmitSnap?.nodeStates[node.id];
    const rEnd = lastRecSnap?.nodeStates[node.id];
    const wasAffected = affectedInUnmitigated.has(node.id);
    const uFinalPct = Math.round((uEnd?.serviceLevel ?? 1) * 100);
    const rFinalPct = Math.round((rEnd?.serviceLevel ?? 1) * 100);

    if (wasAffected && rFinalPct - uFinalPct >= 10) {
      recoveredNodeCodes.push(node.code);
    }

    if (rEnd && rEnd.status !== 'OPERATIONAL') {
      const unsched = !hasLiveInterventions
        ? strategyEval.unscheduledTasks.find((u) => u.nodeId === node.id)
        : undefined;
      unresolvedIssues.push({
        nodeId: node.id,
        code: node.code,
        name: node.name,
        sectorLabel: SECTOR_LABELS[node.category],
        finalStatus: rEnd.status,
        finalServicePct: rFinalPct,
        reason: unsched
          ? unsched.explanation || unsched.reason
          : originFaultIds.has(node.id)
          ? 'Still awaiting repair completion within the current horizon or resource cap.'
          : 'Still recovering or limited by an unrepaired upstream dependency.',
      });
    }
  }

  const whatWasDoneSummary =
    repairActions.length === 0 && portableGeneratorsUsed.length === 0
      ? 'No repair crews or portable generators have been applied yet; backup systems alone buffered the impact.'
      : `${
          hasLiveInterventions
            ? `Executed ${repairActions.length} repair task(s)`
            : `Planned ${repairActions.length} repair task(s) under ${strategyEval.strategyName}`
        }${
          portableGeneratorsUsed.length > 0
            ? ` and ${portableGeneratorsUsed.length} portable generator deployment(s)`
            : ''
        }${
          backupSystemsActivated.length > 0
            ? `, alongside ${backupSystemsActivated.length} on-site backup system(s)`
            : ''
        }. ${recoveredNodeCodes.length} affected asset(s) recovered${
          unresolvedIssues.length > 0
            ? `; ${unresolvedIssues.length} issue(s) remain unresolved.`
            : ' with full restoration achieved.'
        }`;

  // E. BEFORE-AND-AFTER CITY COMPARISON
  const afterIncidentSummary: CityStateSnapshotSummary = {
    label: 'After Incident (Unmitigated)',
    operationalCount: lastUnmitSnap?.counts.OPERATIONAL ?? 0,
    disruptedCount:
      (lastUnmitSnap?.counts.FAILED ?? 0) +
      (lastUnmitSnap?.counts.CRITICAL ?? 0) +
      (lastUnmitSnap?.counts.DEGRADED ?? 0),
    failedCount: lastUnmitSnap?.counts.FAILED ?? 0,
    availabilityPct: Number(unmitigatedSim.metrics.finalAvailability.toFixed(1)),
    minAvailabilityPct: Number(unmitigatedSim.metrics.minAvailability.toFixed(1)),
    unmetDemandPct: Number((lastUnmitSnap?.unmetDemandRatio ?? 0).toFixed(1)),
    totalServiceLoss: Number(unmitigatedSim.metrics.totalServiceLoss.toFixed(1)),
  };

  const afterRecoverySummary: CityStateSnapshotSummary = {
    label: hasLiveInterventions
      ? 'After Executed Recovery'
      : `After ${strategyEval.strategyName} Recovery Plan`,
    operationalCount: lastRecSnap?.counts.OPERATIONAL ?? 0,
    disruptedCount:
      (lastRecSnap?.counts.FAILED ?? 0) +
      (lastRecSnap?.counts.CRITICAL ?? 0) +
      (lastRecSnap?.counts.DEGRADED ?? 0),
    failedCount: lastRecSnap?.counts.FAILED ?? 0,
    availabilityPct: Number(recoverySim.metrics.finalAvailability.toFixed(1)),
    minAvailabilityPct: Number(recoverySim.metrics.minAvailability.toFixed(1)),
    unmetDemandPct: Number((lastRecSnap?.unmetDemandRatio ?? 0).toFixed(1)),
    totalServiceLoss: Number(recoverySim.metrics.totalServiceLoss.toFixed(1)),
  };

  const availabilityGainPct = Number(
    (
      recoverySim.metrics.avgAvailability -
      unmitigatedSim.metrics.avgAvailability
    ).toFixed(1)
  );
  const finalAvailabilityGainPct = Number(
    (
      recoverySim.metrics.finalAvailability -
      unmitigatedSim.metrics.finalAvailability
    ).toFixed(1)
  );
  const serviceLossAvoided = Number(
    Math.max(
      0,
      unmitigatedSim.metrics.totalServiceLoss -
        recoverySim.metrics.totalServiceLoss
    ).toFixed(1)
  );
  const unmetDemandReducedPct = Number(
    Math.max(
      0,
      afterIncidentSummary.unmetDemandPct - afterRecoverySummary.unmetDemandPct
    ).toFixed(1)
  );
  const recoveryTimeTicks = hasLiveInterventions
    ? manualRepairs.reduce((mx, r) => Math.max(mx, r.endTick), 0)
    : strategyEval.totalRecoveryTime;

  const improvementSummary =
    availabilityGainPct > 0 || finalAvailabilityGainPct > 0
      ? `Recovery actions raised final city service availability from ${afterIncidentSummary.availabilityPct.toFixed(
          1
        )}% to ${afterRecoverySummary.availabilityPct.toFixed(
          1
        )}% (+${availabilityGainPct.toFixed(
          1
        )}% average availability) and avoided ${serviceLossAvoided.toFixed(
          1
        )} points of cumulative disruption.`
      : 'Apply a recovery plan in Recovery Optimisation or dispatch crews in the Digital Twin to measure restoration improvements.';

  // F. CHRONOLOGICAL EVENT TIMELINE (Real events across all 5 phases)
  const storyEvents: CityStoryEvent[] = [];

  const getDownstreamConsequencesForNode = (sourceId: string) => {
    const results: CityStoryEvent['downstreamConsequences'] = [];
    const seen = new Set<string>();
    for (const edge of outgoingMap.get(sourceId) ?? []) {
      if (seen.has(edge.targetId)) continue;
      if (!affectedInUnmitigated.has(edge.targetId)) continue;
      if (originFaultIds.has(edge.targetId)) continue;
      const dst = nodeMap.get(edge.targetId);
      const st = unmitStats.get(edge.targetId);
      if (!dst || !st) continue;
      seen.add(edge.targetId);
      results.push({
        nodeId: dst.id,
        code: dst.code,
        name: dst.name,
        dependencyPlain: DEPENDENCY_PLAIN[edge.dependencyType],
        worstServicePct: Math.round(st.worstServiceLevel * 100),
      });
    }
    return results;
  };

  // 1. Initial Incident events
  for (const inc of incidents) {
    storyEvents.push({
      id: `STORY-INIT-${inc.nodeId}-${inc.startTick}`,
      tick: inc.startTick,
      phase: 'INITIAL_INCIDENT',
      nodeId: inc.nodeId,
      nodeCode: inc.code,
      nodeName: inc.name,
      sectorLabel: inc.sectorLabel,
      title: `${inc.name} (${inc.code}) disrupted`,
      plainExplanation: inc.plainExplanation,
      servicePct: inc.worstServicePct,
      triggeredBy: null,
      downstreamConsequences: getDownstreamConsequencesForNode(inc.nodeId),
    });
  }

  // 2. Direct Impact events (1-hop from origin faults)
  for (const dir of directImpacts) {
    storyEvents.push({
      id: `STORY-DIR-${dir.nodeId}-${dir.firstAffectedTick}`,
      tick: dir.firstAffectedTick,
      phase: 'DIRECT_IMPACT',
      nodeId: dir.nodeId,
      nodeCode: dir.code,
      nodeName: dir.name,
      sectorLabel: dir.sectorLabel,
      title: `${dir.name} (${dir.code}) lost ${dir.dependencyPlain}`,
      plainExplanation: dir.plainExplanation,
      servicePct: dir.worstServicePct,
      triggeredBy: {
        nodeId: dir.sourceNodeId,
        code: dir.sourceCode,
        name: dir.sourceName,
        dependencyPlain: dir.dependencyPlain,
      },
      downstreamConsequences: getDownstreamConsequencesForNode(dir.nodeId),
    });
  }

  // 3. Secondary Cascade events (2+ hop indirect impacts)
  for (const ind of indirectImpacts) {
    const parentInfo = parentTrace.get(ind.nodeId);
    const parentNode = parentInfo ? nodeMap.get(parentInfo.prevId) : undefined;
    storyEvents.push({
      id: `STORY-SEC-${ind.nodeId}-${ind.firstAffectedTick}`,
      tick: ind.firstAffectedTick,
      phase: 'SECONDARY_CASCADE',
      nodeId: ind.nodeId,
      nodeCode: ind.code,
      nodeName: ind.name,
      sectorLabel: ind.sectorLabel,
      title: `${ind.name} (${ind.code}) degraded indirectly`,
      plainExplanation: ind.plainExplanation,
      servicePct: ind.worstServicePct,
      triggeredBy:
        parentNode && parentInfo
          ? {
              nodeId: parentNode.id,
              code: parentNode.code,
              name: parentNode.name,
              dependencyPlain: DEPENDENCY_PLAIN[parentInfo.edge.dependencyType],
            }
          : null,
      downstreamConsequences: getDownstreamConsequencesForNode(ind.nodeId),
    });
  }

  // 4. Interventions (repairs dispatched + portable generators deployed)
  for (const rep of repairActions) {
    storyEvents.push({
      id: `STORY-INT-REP-${rep.nodeId}-${rep.startTick}`,
      tick: rep.startTick,
      phase: 'INTERVENTION',
      nodeId: rep.nodeId,
      nodeCode: rep.code,
      nodeName: rep.name,
      sectorLabel: rep.sectorLabel,
      title: `Crew dispatched to ${rep.name} (${rep.code})`,
      plainExplanation: rep.plainExplanation,
      servicePct: Math.round(
        (recoverySim.ticks[Math.min(rep.startTick, recoverySim.ticks.length - 1)]
          ?.nodeStates[rep.nodeId]?.serviceLevel ?? 0) * 100
      ),
      triggeredBy: null,
      downstreamConsequences: getDownstreamConsequencesForNode(rep.nodeId),
    });
  }

  for (const gen of portableGeneratorsUsed) {
    const node = nodeMap.get(gen.nodeId);
    storyEvents.push({
      id: `STORY-INT-GEN-${gen.nodeId}-${gen.startTick}`,
      tick: gen.startTick,
      phase: 'INTERVENTION',
      nodeId: gen.nodeId,
      nodeCode: gen.code,
      nodeName: gen.name,
      sectorLabel: SECTOR_LABELS[node?.category ?? 'electricity'],
      title: `Portable generator deployed at ${gen.name} (${gen.code})`,
      plainExplanation: gen.plainExplanation,
      servicePct: Math.round(
        (recoverySim.ticks[Math.min(gen.startTick, recoverySim.ticks.length - 1)]
          ?.nodeStates[gen.nodeId]?.serviceLevel ?? 0) * 100
      ),
      triggeredBy: null,
      downstreamConsequences: getDownstreamConsequencesForNode(gen.nodeId),
    });
  }

  // 5. Recovery completions from real recoverySim timeline
  const seenRecovered = new Set<string>();
  for (const ev of recoverySim.timeline) {
    if (ev.newStatus === 'OPERATIONAL' && !seenRecovered.has(ev.nodeId)) {
      seenRecovered.add(ev.nodeId);
      const node = nodeMap.get(ev.nodeId);
      const snap =
        recoverySim.ticks[Math.min(ev.tick, recoverySim.ticks.length - 1)];
      const svcPct = Math.round(
        (snap?.nodeStates[ev.nodeId]?.serviceLevel ?? 1) * 100
      );
      storyEvents.push({
        id: `STORY-REC-${ev.nodeId}-${ev.tick}`,
        tick: ev.tick,
        phase: 'RECOVERY',
        nodeId: ev.nodeId,
        nodeCode: ev.nodeCode,
        nodeName: ev.nodeName,
        sectorLabel: SECTOR_LABELS[node?.category ?? ev.category],
        title: `${ev.nodeName} (${ev.nodeCode}) returned to normal operation`,
        plainExplanation: `${ev.nodeName} (${ev.nodeCode}) recovered to ${svcPct}% service at T+${ev.tick} once upstream infrastructure and repairs completed.`,
        servicePct: svcPct,
        triggeredBy: null,
        downstreamConsequences: getDownstreamConsequencesForNode(ev.nodeId),
      });
    }
  }

  const phaseOrder: Record<StoryPhase, number> = {
    INITIAL_INCIDENT: 0,
    DIRECT_IMPACT: 1,
    SECONDARY_CASCADE: 2,
    INTERVENTION: 3,
    RECOVERY: 4,
  };

  storyEvents.sort(
    (a, b) => a.tick - b.tick || phaseOrder[a.phase] - phaseOrder[b.phase]
  );

  // Headline
  const firstInc = incidents[0];
  const headline = `${firstInc.name} (${firstInc.code}) triggered disruptions across ${affectedInUnmitigated.size} of ${nodes.length} city assets (dropping availability to ${afterIncidentSummary.minAvailabilityPct.toFixed(
    1
  )}%); ${
    hasLiveInterventions ? 'executed recovery' : `${strategyEval.strategyName} recovery`
  } restores city availability to ${afterRecoverySummary.availabilityPct.toFixed(
    1
  )}%.`;

  return {
    hasIncident: true,
    scenarioName,
    headline,
    whatChanged: {
      incidents,
      summary: whatChangedSummary,
    },
    whatHappenedNext: {
      directImpacts,
      affectedSectors: directSectors,
      severedLinksCount,
      summary: whatHappenedNextSummary,
    },
    whatElseChanged: {
      indirectImpacts,
      bottlenecks,
      alternativePressure: alternativePressure.slice(0, 6),
      emergencyAndConnectivityNotes,
      summary: whatElseChangedSummary,
    },
    whatWasDone: {
      interventionMode,
      modeLabel,
      repairActions,
      backupSystemsActivated,
      portableGeneratorsUsed,
      recoveredNodeCodes,
      unresolvedIssues,
      summary: whatWasDoneSummary,
    },
    beforeAfterComparison: {
      original: originalSummary,
      afterIncident: afterIncidentSummary,
      afterRecovery: afterRecoverySummary,
      availabilityGainPct,
      finalAvailabilityGainPct,
      affectedNodesTotal: affectedInUnmitigated.size,
      nodesRecoveredCount: recoveredNodeCodes.length,
      recoveryTimeTicks,
      serviceLossAvoided,
      unmetDemandReducedPct,
      summary: improvementSummary,
    },
    chronologicalTimeline: storyEvents,
  };
}
