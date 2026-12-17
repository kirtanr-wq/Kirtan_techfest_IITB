import { runCascadeSimulation, type GeneratorPlacement } from './simulator.ts';
import type {
  CrewSkill,
  DecisionAlternative,
  DecisionExplanation,
  FaultInjection,
  InfraEdge,
  InfraNode,
  OptimizationComparisonResult,
  RecoveryStrategyId,
  ResourceConstraints,
  ScheduledRepairTask,
  StrategyEvaluation,
  UnscheduledTaskReport,
} from './types.ts';

interface PendingFaultNode {
  node: InfraNode;
  earliestFaultTick: number;
  maxSeverity: number;
}

interface CrewUnit {
  crewIndex: number;
  skills: Set<CrewSkill>;
  freeTick: number;
}

function buildCrewRoster(constraints: ResourceConstraints): CrewUnit[] {
  const crewCount = Math.max(0, Math.floor(constraints.crewCount));
  if (crewCount === 0) return [];

  const crews: CrewUnit[] = Array.from({ length: crewCount }, (_, i) => ({
    crewIndex: i + 1,
    skills: new Set<CrewSkill>(),
    freeTick: 0,
  }));

  const multiSlots = Math.max(0, Math.floor(constraints.crewSkills?.multi ?? 0));
  let cursor = 0;
  for (let i = 0; i < Math.min(crewCount, multiSlots); i++) {
    crews[i].skills.add('multi');
    cursor++;
  }

  const specialistKeys: CrewSkill[] = ['electrical', 'hydraulic', 'civil', 'telecom'];
  const specialistTokens: CrewSkill[] = [];
  for (const skill of specialistKeys) {
    const count = Math.max(0, Math.floor(constraints.crewSkills?.[skill] ?? 0));
    for (let i = 0; i < count; i++) {
      specialistTokens.push(skill);
    }
  }

  for (const token of specialistTokens) {
    const emptyCrew = crews.find((c) => c.skills.size === 0);
    if (emptyCrew) {
      emptyCrew.skills.add(token);
    } else {
      const target =
        crews.find((c) => !c.skills.has(token)) ?? crews[cursor % crewCount];
      target.skills.add(token);
      cursor++;
    }
  }

  return crews;
}

function isCrewEligibleForSkill(crew: CrewUnit, requiredSkill: CrewSkill): boolean {
  if (crew.skills.size === 0) return false;
  return crew.skills.has('multi') || crew.skills.has(requiredSkill);
}

function findBestEligibleCrew(
  crews: CrewUnit[],
  item: PendingFaultNode
): CrewUnit | null {
  const eligible = crews.filter((c) =>
    isCrewEligibleForSkill(c, item.node.requiredCrewSkill)
  );
  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const startA = Math.max(a.freeTick, item.earliestFaultTick);
    const startB = Math.max(b.freeTick, item.earliestFaultTick);
    if (startA !== startB) return startA - startB;

    // Prefer dedicated specialist over multi-purpose crew when equally free
    const aIsSpecialistOnly =
      a.skills.has(item.node.requiredCrewSkill) && !a.skills.has('multi');
    const bIsSpecialistOnly =
      b.skills.has(item.node.requiredCrewSkill) && !b.skills.has('multi');
    if (aIsSpecialistOnly !== bIsSpecialistOnly) {
      return aIsSpecialistOnly ? -1 : 1;
    }

    if (a.skills.size !== b.skills.size) return a.skills.size - b.skills.size;
    return a.crewIndex - b.crewIndex;
  });

  return eligible[0];
}

function describeAvailableRosterSkills(crews: CrewUnit[]): string {
  const distinct = new Set<CrewSkill>();
  for (const c of crews) {
    for (const s of c.skills) distinct.add(s);
  }
  return distinct.size > 0 ? Array.from(distinct).join(', ') : 'none';
}

function filterFeasibleTasks(
  remaining: PendingFaultNode[],
  crews: CrewUnit[],
  totalCost: number,
  sparePartsUsed: number,
  constraints: ResourceConstraints,
  unscheduled: UnscheduledTaskReport[]
): PendingFaultNode[] {
  const availableSkillLabel = describeAvailableRosterSkills(crews);
  const nextRemaining: PendingFaultNode[] = [];

  for (const item of remaining) {
    const hasEligibleCrew = crews.some((c) =>
      isCrewEligibleForSkill(c, item.node.requiredCrewSkill)
    );
    if (!hasEligibleCrew) {
      unscheduled.push({
        nodeId: item.node.id,
        nodeCode: item.node.code,
        nodeName: item.node.name,
        requiredSkill: item.node.requiredCrewSkill,
        reason: 'NO_ELIGIBLE_CREW',
        explanation: `No eligible crew available for ${item.node.code} (${item.node.name}): requires '${item.node.requiredCrewSkill}' skill (available crew skills: ${availableSkillLabel}).`,
      });
      continue;
    }
    if (totalCost + item.node.repairCost > constraints.maxRepairBudget) {
      unscheduled.push({
        nodeId: item.node.id,
        nodeCode: item.node.code,
        nodeName: item.node.name,
        requiredSkill: item.node.requiredCrewSkill,
        reason: 'EXCEEDS_BUDGET',
        explanation: `Repair cost ₹${item.node.repairCost}L for ${item.node.code} exceeds remaining repair budget (₹${(constraints.maxRepairBudget - totalCost).toFixed(1)}L remaining).`,
      });
      continue;
    }
    if (sparePartsUsed + item.node.sparePartsRequired > constraints.sparePartsBudget) {
      unscheduled.push({
        nodeId: item.node.id,
        nodeCode: item.node.code,
        nodeName: item.node.name,
        requiredSkill: item.node.requiredCrewSkill,
        reason: 'INSUFFICIENT_SPARES',
        explanation: `${item.node.code} requires ${item.node.sparePartsRequired} spare unit(s); only ${constraints.sparePartsBudget - sparePartsUsed} spare unit(s) remaining.`,
      });
      continue;
    }
    nextRemaining.push(item);
  }

  return nextRemaining;
}

function getEffectiveDuration(
  node: InfraNode,
  faultedSet: Set<string>,
  constraints: ResourceConstraints,
  completedRepairs: Set<string>
): { duration: number; roadPenaltyApplied: boolean } {
  let duration = node.recoveryDuration;
  let roadPenaltyApplied = false;

  if (
    constraints.enforceRoadAccess &&
    node.roadAccessNodeId &&
    faultedSet.has(node.roadAccessNodeId) &&
    !completedRepairs.has(node.roadAccessNodeId)
  ) {
    duration += 2; // Detour / clearance delay when access road/bridge is damaged
    roadPenaltyApplied = true;
  }
  return { duration, roadPenaltyApplied };
}

function scheduleFromOrderedList(
  orderedNodes: PendingFaultNode[],
  baseEdges: InfraEdge[],
  constraints: ResourceConstraints,
  generatorNodes: GeneratorPlacement[]
): {
  tasks: ScheduledRepairTask[];
  unscheduledTasks: UnscheduledTaskReport[];
  totalCost: number;
  sparePartsUsed: number;
} {
  const crews = buildCrewRoster(constraints);
  const faultedSet = new Set(orderedNodes.map((f) => f.node.id));
  const completedRepairs = new Set<string>();
  let remaining = [...orderedNodes];

  const tasks: ScheduledRepairTask[] = [];
  const unscheduledTasks: UnscheduledTaskReport[] = [];
  let totalCost = 0;
  let sparePartsUsed = 0;

  while (remaining.length > 0) {
    remaining = filterFeasibleTasks(
      remaining,
      crews,
      totalCost,
      sparePartsUsed,
      constraints,
      unscheduledTasks
    );
    if (remaining.length === 0) break;

    let minStartTick = Infinity;
    const candidates: Array<{
      idx: number;
      item: PendingFaultNode;
      crew: CrewUnit;
      startTick: number;
    }> = [];

    for (let idx = 0; idx < remaining.length; idx++) {
      const item = remaining[idx];
      const crew = findBestEligibleCrew(crews, item);
      if (!crew) continue;
      const startTick = Math.max(crew.freeTick, item.earliestFaultTick);
      if (startTick < minStartTick) {
        minStartTick = startTick;
      }
      candidates.push({ idx, item, crew, startTick });
    }

    const chosen = candidates.find((c) => c.startTick === minStartTick);
    if (!chosen) break;

    for (const t of tasks) {
      if (t.endTick <= chosen.startTick) {
        completedRepairs.add(t.nodeId);
      }
    }

    remaining.splice(chosen.idx, 1);
    const { duration, roadPenaltyApplied } = getEffectiveDuration(
      chosen.item.node,
      faultedSet,
      constraints,
      completedRepairs
    );
    const endTick = chosen.startTick + duration;

    totalCost += chosen.item.node.repairCost;
    sparePartsUsed += chosen.item.node.sparePartsRequired;
    chosen.crew.freeTick = endTick;

    const unlocked = baseEdges
      .filter((e) => e.sourceId === chosen.item.node.id)
      .map((e) => e.targetId);

    tasks.push({
      nodeId: chosen.item.node.id,
      nodeCode: chosen.item.node.code,
      nodeName: chosen.item.node.name,
      category: chosen.item.node.category,
      crewIndex: chosen.crew.crewIndex,
      startTick: chosen.startTick,
      endTick,
      duration,
      repairCost: chosen.item.node.repairCost,
      sparePartsUsed: chosen.item.node.sparePartsRequired,
      requiredSkill: chosen.item.node.requiredCrewSkill,
      roadPenaltyApplied,
      portableGeneratorAssigned: generatorNodes.some(
        (g) => g.nodeId === chosen.item.node.id
      ),
      unlockedDependencies: unlocked,
      marginalBenefitScore: 0,
    });
  }

  return { tasks, unscheduledTasks, totalCost, sparePartsUsed };
}

function selectBestPortableGenerators(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  constraints: ResourceConstraints,
  horizonTicks: number
): GeneratorPlacement[] {
  if (constraints.portableGenerators <= 0 || faults.length === 0) return [];

  // Run baseline no-repair sim to identify power-starved essential nodes
  const baseSim = runCascadeSimulation(baseNodes, baseEdges, {
    horizonTicks,
    faults,
  });

  const midTick = baseSim.ticks[Math.min(4, baseSim.ticks.length - 1)];
  const candidatePowerStarved = baseNodes
    .filter((n) => {
      const st = midTick.nodeStates[n.id];
      return st && st.powerSatisfaction < 0.7 && n.category !== 'transport';
    })
    .sort((a, b) => b.populationWeight - a.populationWeight);

  let baselineBestAvail = baseSim.metrics.avgAvailability;
  const selected: GeneratorPlacement[] = [];
  for (let g = 0; g < Math.min(constraints.portableGenerators, candidatePowerStarved.length); g++) {
    // Evaluate each remaining candidate by actual simulation delta
    let bestNode: InfraNode | null = null;
    let bestAvgAvail = baselineBestAvail;
    for (const cand of candidatePowerStarved) {
      if (selected.some((s) => s.nodeId === cand.id)) continue;
      const trialGens: GeneratorPlacement[] = [
        ...selected,
        { nodeId: cand.id, startTick: 0, capacityBoost: 0.65, durationTicks: horizonTicks },
      ];
      const trialSim = runCascadeSimulation(baseNodes, baseEdges, {
        horizonTicks,
        faults,
        portableGenerators: trialGens,
      });
      if (trialSim.metrics.avgAvailability > bestAvgAvail + 1e-4) {
        bestAvgAvail = trialSim.metrics.avgAvailability;
        bestNode = cand;
      }
    }
    if (bestNode) {
      baselineBestAvail = bestAvgAvail;
      selected.push({
        nodeId: bestNode.id,
        startTick: 0,
        capacityBoost: 0.65,
        durationTicks: horizonTicks,
      });
    } else {
      break;
    }
  }
  return selected;
}

/**
 * Evaluate a single strategy and package metrics consistently.
 */
function buildStrategyEvaluation(
  strategyId: RecoveryStrategyId,
  strategyName: string,
  tasks: ScheduledRepairTask[],
  unscheduledTasks: UnscheduledTaskReport[],
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  horizonTicks: number,
  portableGenerators: GeneratorPlacement[],
  explanations: DecisionExplanation[]
): StrategyEvaluation {
  const sim = runCascadeSimulation(baseNodes, baseEdges, {
    scenarioId: `opt-${strategyId.toLowerCase()}`,
    scenarioName: strategyName,
    horizonTicks,
    faults,
    repairs: tasks.map((t) => ({
      nodeId: t.nodeId,
      startTick: t.startTick,
      endTick: t.endTick,
    })),
    portableGenerators,
  });

  const totalRecoveryTime =
    tasks.length > 0 ? Math.max(...tasks.map((t) => t.endTick)) : 0;
  const totalRepairCost = Number(
    tasks.reduce((sum, t) => sum + t.repairCost, 0).toFixed(1)
  );
  const lastSnap = sim.ticks[sim.ticks.length - 1];
  const nodesRestoredCount = tasks.filter(
    (t) => (lastSnap.nodeStates[t.nodeId]?.serviceLevel ?? 0) >= 0.75
  ).length;

  return {
    strategyId,
    strategyName,
    tasks,
    unscheduledTasks,
    simulation: sim,
    essentialServiceAvailability: sim.metrics.avgAvailability,
    finalAvailability: sim.metrics.finalAvailability,
    totalRecoveryTime,
    unmetDemandPct: sim.metrics.totalUnmetDemand,
    populationWeightedDisruption: Number((100 - sim.metrics.avgAvailability).toFixed(2)),
    totalRepairCost,
    nodesRestoredCount,
    totalServiceLoss: sim.metrics.totalServiceLoss,
    generatorAssignments: portableGenerators.map((g) => ({
      nodeId: g.nodeId,
      nodeCode: baseNodes.find((n) => n.id === g.nodeId)?.code ?? g.nodeId,
      tick: g.startTick,
      capacityBoost: g.capacityBoost,
      durationTicks: g.durationTicks,
    })),
    explanations,
  };
}

/**
 * RECOVERY SCHEDULING & THREE-STRATEGY COMPARISON
 * Compares:
 *   1. FCFS (First-Come-First-Served)
 *   2. HDF (Highest-Damage-First, local weight only)
 *   3. CASCADE (Greedy 1-Step Rolling Marginal-Gain Heuristic + Generator Placement)
 */
export function optimizeRecoveryStrategies(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  constraints: ResourceConstraints,
  horizonTicks = 24
): OptimizationComparisonResult {
  const nodeMap = new Map(baseNodes.map((n) => [n.id, n]));

  // Aggregate unique faulted nodes
  const faultByNode = new Map<string, PendingFaultNode>();
  for (const f of faults) {
    const node = nodeMap.get(f.nodeId);
    if (!node) continue;
    const existing = faultByNode.get(f.nodeId);
    if (!existing) {
      faultByNode.set(f.nodeId, {
        node,
        earliestFaultTick: f.startTick,
        maxSeverity: f.severity,
      });
    } else {
      existing.earliestFaultTick = Math.min(existing.earliestFaultTick, f.startTick);
      existing.maxSeverity = Math.max(existing.maxSeverity, f.severity);
    }
  }
  const faultList = Array.from(faultByNode.values());

  // ------------------------------------------------------------------
  // STRATEGY 1: FIRST-COME-FIRST-SERVED (FCFS)
  // ------------------------------------------------------------------
  const fcfsOrder = [...faultList].sort((a, b) => {
    if (a.earliestFaultTick !== b.earliestFaultTick) {
      return a.earliestFaultTick - b.earliestFaultTick;
    }
    return a.node.code.localeCompare(b.node.code);
  });
  const fcfsPlan = scheduleFromOrderedList(
    fcfsOrder,
    baseEdges,
    constraints,
    []
  );
  const fcfsEval = buildStrategyEvaluation(
    'FCFS',
    'First-Come-First-Served',
    fcfsPlan.tasks,
    fcfsPlan.unscheduledTasks,
    baseNodes,
    baseEdges,
    faults,
    horizonTicks,
    [],
    []
  );

  // ------------------------------------------------------------------
  // STRATEGY 2: HIGHEST-DAMAGE-FIRST (HDF - local impact without cascade lookahead)
  // ------------------------------------------------------------------
  const hdfOrder = [...faultList].sort((a, b) => {
    const dmgA = a.node.populationWeight * a.maxSeverity;
    const dmgB = b.node.populationWeight * b.maxSeverity;
    return dmgB - dmgA;
  });
  const hdfPlan = scheduleFromOrderedList(
    hdfOrder,
    baseEdges,
    constraints,
    []
  );
  const hdfEval = buildStrategyEvaluation(
    'HDF',
    'Highest-Damage-First',
    hdfPlan.tasks,
    hdfPlan.unscheduledTasks,
    baseNodes,
    baseEdges,
    faults,
    horizonTicks,
    [],
    []
  );

  // ------------------------------------------------------------------
  // STRATEGY 3: CASCADE OPTIMISED RECOVERY
  // Greedy 1-step rolling marginal-gain heuristic across skill-eligible crews
  // + greedy portable generator placement
  // ------------------------------------------------------------------
  const bestGenerators = selectBestPortableGenerators(
    baseNodes,
    baseEdges,
    faults,
    constraints,
    horizonTicks
  );

  const cascadeCrews = buildCrewRoster(constraints);
  const faultedSet = new Set(faultList.map((f) => f.node.id));
  let remaining = [...faultList];
  const cascadeTasks: ScheduledRepairTask[] = [];
  const cascadeUnscheduled: UnscheduledTaskReport[] = [];
  const explanations: DecisionExplanation[] = [];

  let totalCost = 0;
  let sparePartsUsed = 0;
  let stepIndex = 0;

  while (remaining.length > 0) {
    remaining = filterFeasibleTasks(
      remaining,
      cascadeCrews,
      totalCost,
      sparePartsUsed,
      constraints,
      cascadeUnscheduled
    );
    if (remaining.length === 0) break;

    let minDecisionTick = Infinity;
    const itemBestCrew = new Map<
      string,
      { crew: CrewUnit; startTick: number }
    >();

    for (const item of remaining) {
      const crew = findBestEligibleCrew(cascadeCrews, item);
      if (!crew) continue;
      const startTick = Math.max(crew.freeTick, item.earliestFaultTick);
      if (startTick < minDecisionTick) minDecisionTick = startTick;
      itemBestCrew.set(item.node.id, { crew, startTick });
    }

    const feasibleAtDecisionTick = remaining.filter((item) => {
      const match = itemBestCrew.get(item.node.id);
      return match && match.startTick === minDecisionTick;
    });

    if (feasibleAtDecisionTick.length === 0) break;

    const decisionTick = minDecisionTick;
    const completedRepairs = new Set(
      cascadeTasks.filter((t) => t.endTick <= decisionTick).map((t) => t.nodeId)
    );

    // Baseline availability with tasks scheduled so far
    const currentSim = runCascadeSimulation(baseNodes, baseEdges, {
      horizonTicks,
      faults,
      repairs: cascadeTasks.map((t) => ({
        nodeId: t.nodeId,
        startTick: t.startTick,
        endTick: t.endTick,
      })),
      portableGenerators: bestGenerators,
    });
    const baselineAvgAvail = currentSim.metrics.avgAvailability;

    // Evaluate marginal service restoration benefit per unit repair time for every skill-eligible candidate
    const candidateEvaluations: Array<{
      item: PendingFaultNode;
      crew: CrewUnit;
      startTick: number;
      endTick: number;
      duration: number;
      roadPenaltyApplied: boolean;
      newAvgAvail: number;
      marginalGain: number;
      efficiencyScore: number;
      unlockedTargets: InfraNode[];
    }> = [];

    for (const item of feasibleAtDecisionTick) {
      const match = itemBestCrew.get(item.node.id)!;
      const startTick = match.startTick;
      const { duration, roadPenaltyApplied } = getEffectiveDuration(
        item.node,
        faultedSet,
        constraints,
        completedRepairs
      );
      const endTick = startTick + duration;

      const trialRepairs = [
        ...cascadeTasks.map((t) => ({
          nodeId: t.nodeId,
          startTick: t.startTick,
          endTick: t.endTick,
        })),
        { nodeId: item.node.id, startTick, endTick },
      ];

      const trialSim = runCascadeSimulation(baseNodes, baseEdges, {
        horizonTicks,
        faults,
        repairs: trialRepairs,
        portableGenerators: bestGenerators,
      });

      const marginalGain = Number(
        (trialSim.metrics.avgAvailability - baselineAvgAvail).toFixed(2)
      );

      // Unlock bonus if repairing this node removes road penalty or restores critical upstream dependency
      const directDependents = baseEdges
        .filter((e) => e.sourceId === item.node.id)
        .map((e) => nodeMap.get(e.targetId))
        .filter((n): n is InfraNode => Boolean(n));

      const roadUnlockCount = constraints.enforceRoadAccess
        ? remaining.filter((r) => r.node.roadAccessNodeId === item.node.id).length
        : 0;

      // Objective balances total integrated availability gain + slight preference for fast unlockers
      const efficiencyScore =
        marginalGain * (1 + 0.08 * roadUnlockCount) +
        (marginalGain > 0 ? 0.15 / Math.max(1, duration) : 0);

      candidateEvaluations.push({
        item,
        crew: match.crew,
        startTick,
        endTick,
        duration,
        roadPenaltyApplied,
        newAvgAvail: trialSim.metrics.avgAvailability,
        marginalGain,
        efficiencyScore,
        unlockedTargets: directDependents,
      });
    }

    candidateEvaluations.sort((a, b) => b.efficiencyScore - a.efficiencyScore);
    const winner = candidateEvaluations[0];
    const alternatives: DecisionAlternative[] = candidateEvaluations
      .slice(1, 4)
      .map((alt) => ({
        nodeId: alt.item.node.id,
        nodeCode: alt.item.node.code,
        nodeName: alt.item.node.name,
        projectedAvailabilityGain: alt.marginalGain,
        repairDuration: alt.duration,
        unlockedCount: alt.unlockedTargets.length,
        reasonNotSelected:
          alt.marginalGain < winner.marginalGain
            ? `Lower projected availability gain (+${alt.marginalGain.toFixed(2)}% vs +${winner.marginalGain.toFixed(2)}%).`
            : `Longer effective repair window (${alt.duration} ticks vs ${winner.duration} ticks) or fewer downstream unlocks.`,
      }));

    // Commit winner
    const remIdx = remaining.findIndex((r) => r.node.id === winner.item.node.id);
    remaining.splice(remIdx, 1);
    totalCost += winner.item.node.repairCost;
    sparePartsUsed += winner.item.node.sparePartsRequired;
    winner.crew.freeTick = winner.endTick;

    cascadeTasks.push({
      nodeId: winner.item.node.id,
      nodeCode: winner.item.node.code,
      nodeName: winner.item.node.name,
      category: winner.item.node.category,
      crewIndex: winner.crew.crewIndex,
      startTick: winner.startTick,
      endTick: winner.endTick,
      duration: winner.duration,
      repairCost: winner.item.node.repairCost,
      sparePartsUsed: winner.item.node.sparePartsRequired,
      requiredSkill: winner.item.node.requiredCrewSkill,
      roadPenaltyApplied: winner.roadPenaltyApplied,
      portableGeneratorAssigned: bestGenerators.some(
        (g) => g.nodeId === winner.item.node.id
      ),
      unlockedDependencies: winner.unlockedTargets.map((n) => n.code),
      marginalBenefitScore: winner.marginalGain,
    });

    const reasons: string[] = [
      `Restores upstream service to ${winner.unlockedTargets.length} dependent facilities (${winner.unlockedTargets.slice(0, 4).map((n) => n.code).join(', ') || 'direct population service'}).`,
      `Increases horizon-average Essential Service Availability by +${winner.marginalGain.toFixed(2)} percentage points.`,
      `Completes in ${winner.duration} ticks using Crew #${winner.crew.crewIndex} (${Array.from(winner.crew.skills).join('/')} certified for required '${winner.item.node.requiredCrewSkill}' skill, ${winner.item.node.sparePartsRequired} spare unit${winner.item.node.sparePartsRequired > 1 ? 's' : ''}).`,
    ];
    if (winner.roadPenaltyApplied) {
      reasons.push(
        `Includes +2 tick detour duration because access route ${winner.item.node.roadAccessNodeId} is currently disrupted.`
      );
    } else if (
      constraints.enforceRoadAccess &&
      remaining.some((r) => r.node.roadAccessNodeId === winner.item.node.id)
    ) {
      reasons.push(
        `Clears road access corridor to eliminate detour penalties for downstream repairs.`
      );
    }
    if (alternatives.length > 0) {
      reasons.push(
        `Outperforms ${alternatives[0].nodeCode} (+${alternatives[0].projectedAvailabilityGain.toFixed(2)}% gain) under identical crew, skill, and spare constraints.`
      );
    }

    explanations.push({
      stepIndex: ++stepIndex,
      decisionTick: winner.startTick,
      selectedNodeId: winner.item.node.id,
      selectedNodeCode: winner.item.node.code,
      selectedNodeName: winner.item.node.name,
      reasons,
      calculatedServiceBenefit: winner.marginalGain,
      repairDuration: winner.duration,
      resourceConsumption: `Crew #${winner.crew.crewIndex} · ${winner.item.node.sparePartsRequired} spares · ₹${winner.item.node.repairCost}L`,
      dependenciesUnlocked: winner.unlockedTargets.map((n) => `${n.code} (${n.name})`),
      tradeOffs:
        alternatives.length > 0
          ? `Prioritised over ${alternatives[0].nodeCode} (${alternatives[0].nodeName}), trading immediate local load for higher cascading restoration.`
          : 'Last remaining feasible fault within current skill, budget, and spare parts envelope.',
      alternativesConsidered: alternatives,
    });
  }

  const cascadeEval = buildStrategyEvaluation(
    'CASCADE',
    'CASCADE Optimised Recovery',
    cascadeTasks,
    cascadeUnscheduled,
    baseNodes,
    baseEdges,
    faults,
    horizonTicks,
    bestGenerators,
    explanations
  );

  // Determine best strategy mathematically
  const evals: StrategyEvaluation[] = [fcfsEval, hdfEval, cascadeEval];
  evals.sort((a, b) => b.essentialServiceAvailability - a.essentialServiceAvailability);

  const cascadeAdvantageVsFcfs = Number(
    (cascadeEval.essentialServiceAvailability - fcfsEval.essentialServiceAvailability).toFixed(2)
  );
  const cascadeAdvantageVsHdf = Number(
    (cascadeEval.essentialServiceAvailability - hdfEval.essentialServiceAvailability).toFixed(2)
  );

  return {
    strategies: {
      FCFS: fcfsEval,
      HDF: hdfEval,
      CASCADE: cascadeEval,
    },
    bestStrategy: evals[0].strategyId,
    cascadeAdvantageVsFcfs,
    cascadeAdvantageVsHdf,
    constraintsUsed: constraints,
    computedAt: new Date().toISOString(),
  };
}
