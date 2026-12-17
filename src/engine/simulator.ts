import type {
  DependencyType,
  EdgeOperationalState,
  EdgeTickState,
  FaultInjection,
  GeneratorTickState,
  InfraCategory,
  InfraEdge,
  InfraNode,
  NodeStatus,
  SimulationMetrics,
  SimulationResult,
  SimulationTickSnapshot,
  TimelineEvent,
} from './types.ts';

const DEPENDENCY_PENALTY: Record<DependencyType, number> = {
  power: 0.92,
  water: 0.84,
  cooling: 0.72,
  comms: 0.48,
  access: 0.44,
  dispatch: 0.4,
};

const ESSENTIAL_SECTOR_MULTIPLIER: Record<InfraCategory, number> = {
  healthcare: 1.0,
  water: 0.92,
  emergency: 0.9,
  electricity: 0.85,
  communication: 0.72,
  transport: 0.68,
};

export interface EdgeCriticalityMetrics {
  criticalityImpact: number;
  isCriticalPath: boolean;
}

/**
 * Graph dependency analysis for infrastructure routes:
 * Evaluates downstream essential-service impact (propagated through weighted directed paths),
 * route non-redundancy within each (target, dependencyType) group, and direct essential drop.
 * Independent of whether an edge is currently operational, stressed, or failed.
 */
export function computeEdgeCriticalityAnalysis(
  nodes: InfraNode[],
  edges: InfraEdge[]
): Record<string, EdgeCriticalityMetrics> {
  const nodeMap = new Map<string, InfraNode>(nodes.map((n) => [n.id, n]));
  const maxPopWeight = Math.max(1, ...nodes.map((n) => n.populationWeight));

  const outMap = new Map<string, InfraEdge[]>();
  const groupMap = new Map<string, InfraEdge[]>();
  for (const n of nodes) outMap.set(n.id, []);
  for (const e of edges) {
    outMap.get(e.sourceId)?.push(e);
    const groupKey = `${e.targetId}::${e.dependencyType}`;
    const list = groupMap.get(groupKey) ?? [];
    list.push(e);
    groupMap.set(groupKey, list);
  }

  const rawDownstreamImpact = new Map<string, number>();
  const lossOnSeverMap = new Map<string, number>();
  const directDropMap = new Map<string, number>();

  for (const e of edges) {
    const grp = groupMap.get(`${e.targetId}::${e.dependencyType}`) ?? [e];
    const totalW = grp.reduce((s, x) => s + x.weight, 0);
    const siblingW = totalW - e.weight;
    const remWithout = Math.max(0, 1 - totalW) + siblingW;
    const lossOnSever = Math.max(0, 1 - remWithout);
    lossOnSeverMap.set(e.id, lossOnSever);

    const startAtten =
      lossOnSever * Math.pow(DEPENDENCY_PENALTY[e.dependencyType], 0.65);

    const reach = new Map<string, number>([[e.targetId, startAtten]]);
    const queue: string[] = [e.targetId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curAtt = reach.get(cur) ?? 0;
      for (const out of outMap.get(cur) ?? []) {
        const nextAtt = curAtt * out.weight * DEPENDENCY_PENALTY[out.dependencyType];
        if (nextAtt > 0.04 && nextAtt > (reach.get(out.targetId) ?? 0)) {
          reach.set(out.targetId, nextAtt);
          queue.push(out.targetId);
        }
      }
    }

    let impact = 0;
    for (const [nid, att] of reach.entries()) {
      const n = nodeMap.get(nid);
      if (!n) continue;
      const essValue =
        ESSENTIAL_SECTOR_MULTIPLIER[n.category] *
        (0.4 + 0.6 * (n.populationWeight / maxPopWeight));
      impact += att * essValue;
    }
    rawDownstreamImpact.set(e.id, impact);

    const dst = nodeMap.get(e.targetId);
    const dstEss = dst
      ? ESSENTIAL_SECTOR_MULTIPLIER[dst.category] *
        (0.4 + 0.6 * (dst.populationWeight / maxPopWeight))
      : 0.5;
    directDropMap.set(
      e.id,
      lossOnSever * DEPENDENCY_PENALTY[e.dependencyType] * dstEss
    );
  }

  const maxRawImpact = Math.max(1e-6, ...rawDownstreamImpact.values());
  const result: Record<string, EdgeCriticalityMetrics> = {};

  for (const e of edges) {
    const lossOnSever = lossOnSeverMap.get(e.id) ?? 0;
    const normDown = (rawDownstreamImpact.get(e.id) ?? 0) / maxRawImpact;
    const directDrop = directDropMap.get(e.id) ?? 0;
    const score = Math.max(
      0,
      Math.min(1, 0.45 * normDown + 0.3 * lossOnSever + 0.25 * directDrop)
    );
    const isCriticalPath =
      (score >= 0.36 && lossOnSever >= 0.55) ||
      (normDown >= 0.32 && lossOnSever >= 0.55);

    result[e.id] = {
      criticalityImpact: Number(score.toFixed(4)),
      isCriticalPath,
    };
  }

  return result;
}

export interface RepairActionSchedule {
  nodeId: string;
  startTick: number;
  endTick: number;
}

export interface GeneratorPlacement {
  nodeId: string;
  startTick: number;
  capacityBoost: number; // e.g., 0.55
  durationTicks: number;
}

export interface SimulationOptions {
  scenarioId?: string;
  scenarioName?: string;
  horizonTicks?: number;
  faults: FaultInjection[];
  repairs?: RepairActionSchedule[];
  portableGenerators?: GeneratorPlacement[];
  capacityMultipliers?: Record<string, number>;
  backupOverrides?: Record<string, { capacity: number; durationTicks: number }>;
  extraEdges?: InfraEdge[];
}

export function deriveNodeStatus(
  serviceLevel: number,
  node: Pick<InfraNode, 'degradedThreshold' | 'criticalThreshold' | 'failureThreshold'>,
  isRepairing: boolean
): NodeStatus {
  if (isRepairing && serviceLevel < node.degradedThreshold) {
    return 'RECOVERING';
  }
  if (serviceLevel <= node.failureThreshold) return 'FAILED';
  if (serviceLevel <= node.criticalThreshold) return 'CRITICAL';
  if (serviceLevel < node.degradedThreshold) return 'DEGRADED';
  return 'OPERATIONAL';
}

export function cloneNodes(nodes: InfraNode[]): InfraNode[] {
  return nodes.map((n) => ({
    ...n,
    position: { ...n.position },
    multilingualAliases: {
      en: [...n.multilingualAliases.en],
      hi: [...n.multilingualAliases.hi],
      gu: [...n.multilingualAliases.gu],
    },
  }));
}

/**
 * Deterministic time-dependent cascading failure simulator.
 * Evaluates dependency satisfaction by dependency type, backup consumption,
 * physical inertia/buffer lag, and active repair/generator schedules.
 */
export function runCascadeSimulation(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  options: SimulationOptions
): SimulationResult {
  const horizonTicks = Math.max(4, options.horizonTicks ?? 24);
  const nodes = cloneNodes(baseNodes);
  const edges = options.extraEdges ? [...baseEdges, ...options.extraEdges] : [...baseEdges];
  const nodeMap = new Map<string, InfraNode>();

  for (const node of nodes) {
    if (options.capacityMultipliers?.[node.id]) {
      node.capacity = Math.round(node.capacity * options.capacityMultipliers[node.id]);
      node.bufferInertia = Math.min(0.85, node.bufferInertia * (1 + (options.capacityMultipliers[node.id] - 1) * 0.4));
    }
    if (options.backupOverrides?.[node.id]) {
      node.backupCapacity = options.backupOverrides[node.id].capacity;
      node.backupDurationTicks = options.backupOverrides[node.id].durationTicks;
      node.backupRemainingTicks = options.backupOverrides[node.id].durationTicks;
    }
    nodeMap.set(node.id, node);
  }

  // Group incoming edges by target -> dependencyType
  const incomingByTarget = new Map<string, Map<DependencyType, InfraEdge[]>>();
  for (const edge of edges) {
    if (!incomingByTarget.has(edge.targetId)) {
      incomingByTarget.set(edge.targetId, new Map());
    }
    const typeMap = incomingByTarget.get(edge.targetId)!;
    if (!typeMap.has(edge.dependencyType)) {
      typeMap.set(edge.dependencyType, []);
    }
    typeMap.get(edge.dependencyType)!.push(edge);
  }

  const totalPopWeight = nodes.reduce((sum, n) => sum + n.populationWeight, 0);
  const totalDemand = nodes.reduce((sum, n) => sum + n.currentDemand, 0);
  const edgeCriticality = computeEdgeCriticalityAnalysis(nodes, edges);

  const repairs = options.repairs ?? [];
  const portableGenerators = options.portableGenerators ?? [];

  const ticks: SimulationTickSnapshot[] = [];
  const timeline: TimelineEvent[] = [];
  let eventCounter = 0;

  for (let t = 0; t <= horizonTicks; t++) {
    // Track latest completed repair endTick and currently active repairs at tick t
    const latestRepairEnd = new Map<string, number>();
    const activeRepairs = new Map<string, RepairActionSchedule>();
    const repairingSet = new Set<string>();
    const repairedNodes = new Set<string>();

    for (const rep of repairs) {
      if (t >= rep.endTick) {
        repairedNodes.add(rep.nodeId);
        const prevEnd = latestRepairEnd.get(rep.nodeId) ?? -Infinity;
        if (rep.endTick > prevEnd) {
          latestRepairEnd.set(rep.nodeId, rep.endTick);
        }
      }
      if (t >= rep.startTick && t < rep.endTick) {
        activeRepairs.set(rep.nodeId, rep);
        repairingSet.add(rep.nodeId);
      }
    }

    // Step 1: Compute baseHealth for each node at tick t based on active faults & repairs
    const justHitDirectFault = new Set<string>();
    for (const node of nodes) {
      const completedEnd = latestRepairEnd.get(node.id) ?? -Infinity;
      let maxFaultSeverity = 0;

      for (const fault of options.faults) {
        if (fault.nodeId !== node.id) continue;
        // Ignore faults that started before the latest completed repair
        if (fault.startTick < completedEnd) continue;
        const active =
          t >= fault.startTick &&
          (fault.durationTicks <= 0 || t < fault.startTick + fault.durationTicks);
        if (active) {
          maxFaultSeverity = Math.max(
            maxFaultSeverity,
            Math.min(1, Math.max(0, fault.severity))
          );
          if (fault.startTick === t && !repairingSet.has(node.id)) {
            justHitDirectFault.add(node.id);
          }
        }
      }

      const activeRep = activeRepairs.get(node.id);
      if (activeRep) {
        // Compute pre-repair fault floor from any un-completed fault active up to t
        let repairFaultSeverity = maxFaultSeverity;
        if (repairFaultSeverity === 0) {
          for (const fault of options.faults) {
            if (fault.nodeId !== node.id) continue;
            if (fault.startTick < completedEnd) continue;
            if (fault.startTick <= t) {
              repairFaultSeverity = Math.max(
                repairFaultSeverity,
                Math.min(1, Math.max(0, fault.severity))
              );
            }
          }
        }
        const progress =
          (t - activeRep.startTick) /
          Math.max(1, activeRep.endTick - activeRep.startTick);
        const faultFloor = 1 - repairFaultSeverity;
        node.baseHealth =
          faultFloor + (1 - faultFloor) * (0.25 + 0.55 * progress);
      } else {
        node.baseHealth = 1 - maxFaultSeverity;
      }
    }

    // Snapshot previous tick service levels & statuses for temporal inertia and timeline diffing
    const prevTickServiceLevel = new Map<string, number>();
    const prevStatusMap = new Map<string, NodeStatus>();
    for (const node of nodes) {
      prevTickServiceLevel.set(node.id, node.serviceLevel);
      prevStatusMap.set(node.id, node.status);
    }

    // Multi-pass same-tick dependency relaxation so upstream outages propagate
    // through directed chains immediately on the tick they occur without double-draining backups.
    const workingLevel = new Map<string, number>();
    for (const node of nodes) {
      workingLevel.set(
        node.id,
        justHitDirectFault.has(node.id) ? node.baseHealth : node.serviceLevel
      );
    }

    const powerSatMap = new Map<string, number>();
    const waterSatMap = new Map<string, number>();
    const finalUsedBackup = new Map<string, boolean>();
    const finalBackupDelivered = new Map<string, number>();
    const finalRawPowerSupply = new Map<string, number>();
    const finalWorstTriggerNode = new Map<string, string | undefined>();
    const finalWorstTriggerDep = new Map<string, DependencyType | undefined>();
    const finalWorstDeficit = new Map<string, number>();
    const finalGroupSupply = new Map<
      string,
      { rawSupply: number; effectiveSupply: number; usedBackup: boolean }
    >();

    const CONVERGENCE_PASSES = 6;
    for (let pass = 0; pass < CONVERGENCE_PASSES; pass++) {
      for (const node of nodes) {
        const typeMap = incomingByTarget.get(node.id);
        let dependencyMultiplier = 1.0;
        let worstDeficit = 0;
        let worstTriggerNodeId: string | undefined;
        let worstTriggerDep: DependencyType | undefined;

        let powerSat = 1.0;
        let waterSat = 1.0;
        let usedLocalBackupThisTick = false;
        let localBackupDeliveredThisTick = 0;

        /**
         * SHARED BACKUP ALLOCATION RULE:
         * Local node backup capacity (`node.backupCapacity`) is a single finite per-tick
         * resource shared across competing utility deficits (`power`, `water`, `comms`).
         * Available per-tick pool is capped at `backupCapacity * min(1, backupRemainingTicks)`.
         * Portable generators apply to `power` first; remaining deficits then draw from the
         * shared local backup pool in descending criticality penalty order:
         *   1. power (0.92) -> 2. water (0.84) -> 3. comms (0.48)
         * Total support delivered in one tick never exceeds `backupCapacity`.
         */
        let remainingLocalBackupPool =
          node.backupCapacity > 0 && node.backupRemainingTicks > 0
            ? node.backupCapacity * Math.min(1, node.backupRemainingTicks)
            : 0;

        if (typeMap) {
          const orderedDepEntries = Array.from(typeMap.entries()).sort(
            ([a], [b]) => DEPENDENCY_PENALTY[b] - DEPENDENCY_PENALTY[a]
          );

          for (const [depType, depEdges] of orderedDepEntries) {
            const totalWeight = depEdges.reduce((sum, e) => sum + e.weight, 0);
            // If incoming edge weights for a dependency type sum to < 1.0,
            // (1 - totalWeight) represents intrinsic/non-coupled capacity so healthy
            // networks operate at 100% rather than suffering phantom deficits.
            let rawSupply = Math.max(0, 1 - totalWeight);
            let maxEdgeDeficit = 0;
            let maxEdgeSourceId: string | undefined;

            for (const edge of depEdges) {
              const srcLevel = workingLevel.get(edge.sourceId) ?? 1;
              rawSupply += edge.weight * srcLevel;
              const edgeDeficit = edge.weight * (1 - srcLevel);
              if (edgeDeficit > maxEdgeDeficit) {
                maxEdgeDeficit = edgeDeficit;
                maxEdgeSourceId = edge.sourceId;
              }
            }

            let effectiveSupply = Math.min(1, rawSupply);
            if (depType === 'power' && pass === CONVERGENCE_PASSES - 1) {
              finalRawPowerSupply.set(node.id, effectiveSupply);
            }
            let usedBackupOnGroup = false;

            // Portable emergency generator boost (applies to power dependency on operable hardware)
            if (
              depType === 'power' &&
              effectiveSupply < 0.98 &&
              node.baseHealth > node.failureThreshold
            ) {
              const gen = portableGenerators.find(
                (g) =>
                  g.nodeId === node.id &&
                  t >= g.startTick &&
                  t < g.startTick + g.durationTicks
              );
              if (gen) {
                const boost = Math.min(
                  Math.max(0, 1 - effectiveSupply),
                  gen.capacityBoost
                );
                effectiveSupply = Math.min(1, effectiveSupply + boost);
                usedBackupOnGroup = true;
              }
            }

            // Shared finite local node backup allocation across power, water, and comms
            if (
              effectiveSupply < 0.95 &&
              (depType === 'power' || depType === 'water' || depType === 'comms') &&
              remainingLocalBackupPool > 1e-6
            ) {
              const needed = Math.max(0, 1 - effectiveSupply);
              const allocated = Math.min(needed, remainingLocalBackupPool);
              effectiveSupply = Math.min(1, effectiveSupply + allocated);
              remainingLocalBackupPool = Math.max(
                0,
                remainingLocalBackupPool - allocated
              );
              localBackupDeliveredThisTick += allocated;
              usedLocalBackupThisTick = true;
              usedBackupOnGroup = true;
            }

            if (pass === CONVERGENCE_PASSES - 1) {
              finalGroupSupply.set(`${node.id}::${depType}`, {
                rawSupply,
                effectiveSupply,
                usedBackup: usedBackupOnGroup,
              });
            }

            if (depType === 'power') powerSat = effectiveSupply;
            if (depType === 'water') waterSat = effectiveSupply;

            const deficit = Math.max(0, 1 - effectiveSupply);
            const penaltyCoeff = DEPENDENCY_PENALTY[depType];
            const typeFactor = 1 - penaltyCoeff * deficit;
            dependencyMultiplier *= typeFactor;

            const weightedLossContribution = deficit * penaltyCoeff;
            if (weightedLossContribution > worstDeficit) {
              worstDeficit = weightedLossContribution;
              worstTriggerNodeId = maxEdgeSourceId;
              worstTriggerDep = depType;
            }
          }
        }

        const targetService = Math.max(
          0,
          Math.min(1, node.baseHealth * dependencyMultiplier)
        );
        const prevLevel = prevTickServiceLevel.get(node.id) ?? 1;

        let nextService: number;
        if (justHitDirectFault.has(node.id) || (t === 0 && node.baseHealth < 0.99)) {
          // Direct physical fault hits immediately on its start tick
          nextService = targetService;
        } else if (targetService < prevLevel) {
          const inertia =
            node.baseHealth < 0.5 ? node.bufferInertia * 0.35 : node.bufferInertia;
          nextService = inertia * prevLevel + (1 - inertia) * targetService;
        } else {
          // Recovery ramps up smoothly
          nextService = 0.4 * prevLevel + 0.6 * targetService;
        }

        if (Math.abs(nextService - targetService) < 0.015) {
          nextService = targetService;
        }

        workingLevel.set(
          node.id,
          Math.max(0, Math.min(1, Number(nextService.toFixed(4))))
        );

        if (pass === CONVERGENCE_PASSES - 1) {
          powerSatMap.set(node.id, powerSat);
          waterSatMap.set(node.id, waterSat);
          finalUsedBackup.set(node.id, usedLocalBackupThisTick);
          finalBackupDelivered.set(node.id, localBackupDeliveredThisTick);
          finalWorstTriggerNode.set(node.id, worstTriggerNodeId);
          finalWorstTriggerDep.set(node.id, worstTriggerDep);
          finalWorstDeficit.set(node.id, worstDeficit);
        }
      }
    }

    // Commit converged tick states, deplete/recharge backups consistently with delivered support, and emit timeline events
    for (const node of nodes) {
      const usedBackup = finalUsedBackup.get(node.id) ?? false;
      const delivered = finalBackupDelivered.get(node.id) ?? 0;
      const pSat = powerSatMap.get(node.id) ?? 1;
      const wSat = waterSatMap.get(node.id) ?? 1;
      if (usedBackup && delivered > 0 && node.backupRemainingTicks > 0 && node.backupCapacity > 0) {
        const consumedTicks = Math.min(
          node.backupRemainingTicks,
          delivered / node.backupCapacity
        );
        node.backupRemainingTicks = Math.max(
          0,
          Number((node.backupRemainingTicks - consumedTicks).toFixed(3))
        );
      } else if (
        !usedBackup &&
        node.baseHealth >= 0.99 &&
        pSat >= 0.98 &&
        wSat >= 0.98 &&
        node.backupRemainingTicks < node.backupDurationTicks
      ) {
        node.backupRemainingTicks = Math.min(
          node.backupDurationTicks,
          Number((node.backupRemainingTicks + 1).toFixed(3))
        );
      }

      node.serviceLevel = workingLevel.get(node.id) ?? node.serviceLevel;
      const isRepairing = repairingSet.has(node.id);
      const nextStatus = deriveNodeStatus(node.serviceLevel, node, isRepairing);
      const prevStatus = prevStatusMap.get(node.id)!;
      node.status = nextStatus;

      if (nextStatus !== prevStatus) {
        const worstTriggerNodeId = finalWorstTriggerNode.get(node.id);
        const worstTriggerDep = finalWorstTriggerDep.get(node.id);
        const worstDeficit = finalWorstDeficit.get(node.id) ?? 0;
        const triggerNode = worstTriggerNodeId
          ? nodeMap.get(worstTriggerNodeId)
          : undefined;
        const completedEnd = latestRepairEnd.get(node.id) ?? -Infinity;
        const activeFault = options.faults.find(
          (f) =>
            f.nodeId === node.id &&
            f.startTick <= t &&
            f.startTick >= completedEnd &&
            (f.durationTicks <= 0 || t < f.startTick + f.durationTicks)
        );
        let cause = '';
        if (nextStatus === 'RECOVERING') {
          cause = 'Repair crew dispatched; restoring primary capacity.';
        } else if (
          nextStatus === 'OPERATIONAL' &&
          (prevStatus === 'RECOVERING' ||
            prevStatus === 'FAILED' ||
            prevStatus === 'CRITICAL' ||
            prevStatus === 'DEGRADED')
        ) {
          cause = 'Primary infrastructure and upstream dependencies restored.';
        } else if (activeFault && node.baseHealth < 0.9 && worstDeficit < 0.15) {
          cause = activeFault.label
            ? `Direct fault: ${activeFault.label}.`
            : `Direct infrastructure disruption (${Math.round(activeFault.severity * 100)}% severity).`;
        } else if (triggerNode && worstTriggerDep) {
          const backupNote =
            node.backupCapacity > 0 && node.backupRemainingTicks === 0
              ? ' Local backup exhausted.'
              : '';
          cause = `${worstTriggerDep.toUpperCase()} dependency deficit from ${triggerNode.code} (${triggerNode.name}).${backupNote}`;
        } else {
          cause = 'Combined upstream dependency degradation.';
        }

        const serviceImpactPct = Number(
          (((1 - node.serviceLevel) * node.populationWeight) / totalPopWeight * 100).toFixed(2)
        );

        timeline.push({
          id: `EVT-${++eventCounter}`,
          tick: t,
          nodeId: node.id,
          nodeCode: node.code,
          nodeName: node.name,
          category: node.category,
          prevStatus,
          newStatus: nextStatus,
          triggeringNodeId: triggerNode?.id,
          triggeringNodeCode: triggerNode?.code,
          triggeringDependency: worstTriggerDep,
          cause,
          serviceImpactPct,
        });
      }
    }

    // Step 3: Aggregate city-wide metrics for tick t
    let weightedAvailabilitySum = 0;
    let servedDemandSum = 0;
    const counts: Record<NodeStatus, number> = {
      OPERATIONAL: 0,
      DEGRADED: 0,
      CRITICAL: 0,
      FAILED: 0,
      RECOVERING: 0,
    };
    const nodeStates: SimulationTickSnapshot['nodeStates'] = {};

    for (const node of nodes) {
      counts[node.status]++;
      weightedAvailabilitySum += node.serviceLevel * node.populationWeight;
      const deliveredDemand = Math.min(node.currentDemand, node.capacity * node.serviceLevel);
      servedDemandSum += deliveredDemand;
      nodeStates[node.id] = {
        status: node.status,
        serviceLevel: node.serviceLevel,
        baseHealth: node.baseHealth,
        backupRemaining: node.backupRemainingTicks,
        powerSatisfaction: Number((powerSatMap.get(node.id) ?? 1).toFixed(3)),
        waterSatisfaction: Number((waterSatMap.get(node.id) ?? 1).toFixed(3)),
      };
    }

    const edgeStates: Record<string, EdgeTickState> = {};
    for (const edge of edges) {
      const src = nodeMap.get(edge.sourceId);
      const dst = nodeMap.get(edge.targetId);
      if (!src || !dst) continue;

      const srcLevel = src.serviceLevel;
      const srcStatus = src.status;
      const isRepairingSrc = repairingSet.has(src.id);
      const loadRatio =
        src.currentDemand / Math.max(1, src.capacity * Math.max(0.01, srcLevel));

      const groupInfo = finalGroupSupply.get(
        `${edge.targetId}::${edge.dependencyType}`
      ) ?? {
        rawSupply: 1,
        effectiveSupply: 1,
        usedBackup: false,
      };

      const crit = edgeCriticality[edge.id] ?? {
        criticalityImpact: 0,
        isCriticalPath: edge.critical,
      };

      let operationalState: EdgeOperationalState;
      if (isRepairingSrc && srcLevel < src.degradedThreshold) {
        // 5. RECOVERING: service is actively being restored
        operationalState = 'RECOVERING';
      } else if (
        srcStatus === 'FAILED' ||
        srcLevel <= src.failureThreshold ||
        srcLevel <= 0.01
      ) {
        // 4. FAILED / SEVERED: source can no longer supply required service
        operationalState = 'FAILED';
      } else if (
        loadRatio > 1.0 ||
        (srcLevel < src.degradedThreshold &&
          (groupInfo.rawSupply < 1.0 || groupInfo.usedBackup)) ||
        (srcLevel < 0.98 && groupInfo.effectiveSupply < dst.degradedThreshold)
      ) {
        // 2. STRESSED: measurable reduction in delivered availability, source overload,
        // or reduced reserve margin on this dependency (never triggered merely by neighbor state)
        operationalState = 'STRESSED';
      } else {
        // 1. NORMAL: functioning within normal operating parameters
        operationalState = 'NORMAL';
      }

      edgeStates[edge.id] = {
        operationalState,
        isCriticalPath: crit.isCriticalPath,
        criticalityImpact: crit.criticalityImpact,
        deliveredContribution: Number((edge.weight * srcLevel).toFixed(4)),
        requiredContribution: edge.weight,
        groupEffectiveSupply: Number(groupInfo.effectiveSupply.toFixed(4)),
        reserveMargin: Number(
          (groupInfo.effectiveSupply - dst.criticalThreshold).toFixed(4)
        ),
        loadRatio: Number(loadRatio.toFixed(4)),
      };
    }

    const generatorStates: Record<string, GeneratorTickState> = {};
    for (const gen of portableGenerators) {
      const targetNode = nodeMap.get(gen.nodeId);
      if (!targetNode) continue;
      const endTick = gen.startTick + gen.durationTicks;
      const hasPowerDep = incomingByTarget.get(gen.nodeId)?.has('power') ?? false;
      const rawPower = finalRawPowerSupply.get(gen.nodeId) ?? 1;

      if (t < gen.startTick) {
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'UNAVAILABLE',
          boostApplied: 0,
          startTick: gen.startTick,
          endTick,
          reason: `Scheduled for deployment at T+${gen.startTick}.`,
        };
      } else if (t >= endTick) {
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'UNAVAILABLE',
          boostApplied: 0,
          startTick: gen.startTick,
          endTick,
          reason: `Generator fuel/deployment window ended at T+${endTick}.`,
        };
      } else if (!hasPowerDep) {
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'UNAVAILABLE',
          boostApplied: 0,
          startTick: gen.startTick,
          endTick,
          reason: 'Target infrastructure has no external power dependency.',
        };
      } else if (rawPower >= 0.98) {
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'NO_LONGER_REQUIRED',
          boostApplied: 0,
          startTick: gen.startTick,
          endTick,
          reason: 'Primary grid power restored; portable generator standing by.',
        };
      } else if (targetNode.baseHealth <= targetNode.failureThreshold) {
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'UNAVAILABLE',
          boostApplied: 0,
          startTick: gen.startTick,
          endTick,
          reason: 'Asset physically failed; repair required before external power takes load.',
        };
      } else {
        const boostApplied = Number(
          Math.min(Math.max(0, 1 - rawPower), gen.capacityBoost).toFixed(3)
        );
        generatorStates[gen.nodeId] = {
          nodeId: gen.nodeId,
          nodeCode: targetNode.code,
          status: 'ACTIVE',
          boostApplied,
          startTick: gen.startTick,
          endTick,
          reason: `Active (+${Math.round(boostApplied * 100)}% emergency power support).`,
        };
      }
    }

    const esa = Number(((weightedAvailabilitySum / totalPopWeight) * 100).toFixed(2));
    const pwd = Number((100 - esa).toFixed(2));
    const unmetDemandRatio = Number(
      (((totalDemand - servedDemandSum) / totalDemand) * 100).toFixed(2)
    );

    ticks.push({
      tick: t,
      essentialServiceAvailability: esa,
      populationWeightedDisruption: pwd,
      unmetDemandRatio,
      counts,
      nodeStates,
      edgeStates,
      generatorStates,
    });
  }

  // Compute summary metrics
  const availabilities = ticks.map((s) => s.essentialServiceAvailability);
  const finalAvailability = availabilities[availabilities.length - 1];
  const minAvailability = Math.min(...availabilities);
  const avgAvailability = Number(
    (availabilities.reduce((a, b) => a + b, 0) / availabilities.length).toFixed(2)
  );
  const totalServiceLoss = Number(
    ticks.reduce((sum, s) => sum + s.populationWeightedDisruption, 0).toFixed(2)
  );
  const totalUnmetDemand = Number(
    (ticks.reduce((sum, s) => sum + s.unmetDemandRatio, 0) / ticks.length).toFixed(2)
  );
  const peakDisruptionPct = Number((100 - minAvailability).toFixed(2));
  const lastSnap = ticks[ticks.length - 1];
  const failedOrCriticalCount = lastSnap.counts.FAILED + lastSnap.counts.CRITICAL;

  let recoveryCompletionTick: number | null = null;
  if (repairs.length > 0) {
    const recoveredSnap = ticks.find(
      (s, idx) => idx > 0 && s.essentialServiceAvailability >= 97.5
    );
    recoveryCompletionTick = recoveredSnap
      ? recoveredSnap.tick
      : Math.max(...repairs.map((r) => r.endTick));
  }

  const metrics: SimulationMetrics = {
    finalAvailability,
    minAvailability,
    avgAvailability,
    totalServiceLoss,
    totalUnmetDemand,
    peakDisruptionPct,
    failedOrCriticalCount,
    recoveryCompletionTick,
  };

  return {
    scenarioId: options.scenarioId ?? 'custom',
    scenarioName: options.scenarioName ?? 'Custom Infrastructure Simulation',
    horizonTicks,
    ticks,
    timeline,
    finalNodes: nodes,
    metrics,
  };
}
