import { optimizeRecoveryStrategies } from './optimizer.ts';
import { runCascadeSimulation } from './simulator.ts';
import type {
  CounterfactualScenarioResult,
  FaultInjection,
  InfraEdge,
  InfraNode,
  ResourceConstraints,
} from './types.ts';

/**
 * COUNTERFACTUAL INTELLIGENCE ("What If We Had Acted Differently?")
 * Re-runs the full simulator + CASCADE optimizer under modified infrastructure assumptions
 * and compares directly against the active baseline scenario.
 */
export function runCounterfactualAnalysis(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  constraints: ResourceConstraints,
  horizonTicks = 24
): CounterfactualScenarioResult[] {
  if (faults.length === 0) return [];

  const baselineOpt = optimizeRecoveryStrategies(
    baseNodes,
    baseEdges,
    faults,
    constraints,
    horizonTicks
  );
  const baseline = baselineOpt.strategies.CASCADE;
  const baselineLoss = baseline.totalServiceLoss;
  const baselineMinAvail = baseline.simulation.metrics.minAvailability;
  const baselineRecTime = baseline.totalRecoveryTime;

  const results: CounterfactualScenarioResult[] = [];

  // Counterfactual 1: Additional backup generator at Civil Hospital (H-01) & Trauma Center (H-02)
  {
    const modNodes = baseNodes.map((n) =>
      n.id === 'H-01' || n.id === 'H-02'
        ? {
            ...n,
            backupCapacity: 0.9,
            backupDurationTicks: 8,
            backupRemainingTicks: 8,
          }
        : n
    );
    const cfOpt = optimizeRecoveryStrategies(
      modNodes,
      baseEdges,
      faults,
      constraints,
      horizonTicks
    );
    const cf = cfOpt.strategies.CASCADE;
    const avoidedPct =
      baselineLoss > 0
        ? Number((((baselineLoss - cf.totalServiceLoss) / baselineLoss) * 100).toFixed(1))
        : 0;
    results.push({
      id: 'cf-hospital-backup',
      title: 'Dedicated Hospital Backup Microgrid',
      description:
        'Equip Civil Hospital (H-01) and Trauma Center (H-02) with 90% capacity 8-tick diesel-battery backup.',
      parameterChanged: 'H-01 & H-02 backupCapacity -> 0.90 (8 ticks)',
      estimatedInvestmentCost: 22,
      baselineLoss,
      counterfactualLoss: cf.totalServiceLoss,
      serviceLossAvoidedPct: avoidedPct,
      baselineMinAvailability: baselineMinAvail,
      counterfactualMinAvailability: cf.simulation.metrics.minAvailability,
      availabilityGainPct: Number(
        (cf.essentialServiceAvailability - baseline.essentialServiceAvailability).toFixed(2)
      ),
      recoveryTicksSaved: Math.max(0, baselineRecTime - cf.totalRecoveryTime),
      summary: `Avoids ${avoidedPct}% of cumulative disruption and raises minimum city service floor from ${baselineMinAvail.toFixed(1)}% to ${cf.simulation.metrics.minAvailability.toFixed(1)}%.`,
    });
  }

  // Counterfactual 2: Dual independent power connection for Pump Station P-04 (W-02)
  {
    const dualEdge: InfraEdge = {
      id: 'CF-DUAL-W02',
      sourceId: 'E-04',
      targetId: 'W-02',
      dependencyType: 'power',
      weight: 0.75,
      redundancyGroup: 'W-02-power',
      critical: false,
      description: 'Counterfactual redundant 33kV feeder from South Substation to Pump P-04',
    };
    const cfOpt = optimizeRecoveryStrategies(
      baseNodes,
      [...baseEdges, dualEdge],
      faults,
      constraints,
      horizonTicks
    );
    const cf = cfOpt.strategies.CASCADE;
    const avoidedPct =
      baselineLoss > 0
        ? Number((((baselineLoss - cf.totalServiceLoss) / baselineLoss) * 100).toFixed(1))
        : 0;
    results.push({
      id: 'cf-dual-pump-power',
      title: 'Dual Power Feeder for Pump Station P-04',
      description:
        'Add an independent secondary 33kV power tie from South Substation (E-04) to Central Pump P-04 (W-02).',
      parameterChanged: 'Added redundant edge E-04 -> W-02 (weight 0.75)',
      estimatedInvestmentCost: 16,
      baselineLoss,
      counterfactualLoss: cf.totalServiceLoss,
      serviceLossAvoidedPct: avoidedPct,
      baselineMinAvailability: baselineMinAvail,
      counterfactualMinAvailability: cf.simulation.metrics.minAvailability,
      availabilityGainPct: Number(
        (cf.essentialServiceAvailability - baseline.essentialServiceAvailability).toFixed(2)
      ),
      recoveryTicksSaved: Math.max(0, baselineRecTime - cf.totalRecoveryTime),
      summary: `Decouples water pressurisation from single substation outage, cutting total service loss by ${avoidedPct}%.`,
    });
  }

  // Counterfactual 3: Expanded Elevated Reservoir Storage (+60% buffer)
  {
    const modNodes = baseNodes.map((n) =>
      n.id === 'W-03'
        ? {
            ...n,
            capacity: Math.round(n.capacity * 1.6),
            bufferInertia: 0.82,
            backupDurationTicks: 6,
            backupRemainingTicks: 6,
          }
        : n
    );
    const cfOpt = optimizeRecoveryStrategies(
      modNodes,
      baseEdges,
      faults,
      constraints,
      horizonTicks
    );
    const cf = cfOpt.strategies.CASCADE;
    const avoidedPct =
      baselineLoss > 0
        ? Number((((baselineLoss - cf.totalServiceLoss) / baselineLoss) * 100).toFixed(1))
        : 0;
    results.push({
      id: 'cf-reservoir-buffer',
      title: 'Expanded Elevated Water Reservoir Reserve',
      description:
        'Increase Reservoir W-03 storage capacity by 60% and extend gravity buffer inertia to 0.82.',
      parameterChanged: 'W-03 capacity +60%, bufferInertia -> 0.82',
      estimatedInvestmentCost: 28,
      baselineLoss,
      counterfactualLoss: cf.totalServiceLoss,
      serviceLossAvoidedPct: avoidedPct,
      baselineMinAvailability: baselineMinAvail,
      counterfactualMinAvailability: cf.simulation.metrics.minAvailability,
      availabilityGainPct: Number(
        (cf.essentialServiceAvailability - baseline.essentialServiceAvailability).toFixed(2)
      ),
      recoveryTicksSaved: Math.max(0, baselineRecTime - cf.totalRecoveryTime),
      summary: `Buys additional gravity water reserve before hospital and hydrant pressure drops, avoiding ${avoidedPct}% disruption.`,
    });
  }

  // Counterfactual 4: +1 Pre-positioned Repair Crew
  {
    const extraCrewConstraints: ResourceConstraints = {
      ...constraints,
      crewCount: constraints.crewCount + 1,
      sparePartsBudget: constraints.sparePartsBudget + 2,
    };
    const cfOpt = optimizeRecoveryStrategies(
      baseNodes,
      baseEdges,
      faults,
      extraCrewConstraints,
      horizonTicks
    );
    const cf = cfOpt.strategies.CASCADE;
    const avoidedPct =
      baselineLoss > 0
        ? Number((((baselineLoss - cf.totalServiceLoss) / baselineLoss) * 100).toFixed(1))
        : 0;
    results.push({
      id: 'cf-extra-crew',
      title: 'Deploy +1 Standby Repair Crew',
      description: `Expand dispatch capacity from ${constraints.crewCount} to ${constraints.crewCount + 1} repair crews with +2 reserve spare kits.`,
      parameterChanged: `crewCount ${constraints.crewCount} -> ${constraints.crewCount + 1}`,
      estimatedInvestmentCost: 14,
      baselineLoss,
      counterfactualLoss: cf.totalServiceLoss,
      serviceLossAvoidedPct: avoidedPct,
      baselineMinAvailability: baselineMinAvail,
      counterfactualMinAvailability: cf.simulation.metrics.minAvailability,
      availabilityGainPct: Number(
        (cf.essentialServiceAvailability - baseline.essentialServiceAvailability).toFixed(2)
      ),
      recoveryTicksSaved: Math.max(0, baselineRecTime - cf.totalRecoveryTime),
      summary: `Shortens total restoration schedule by ${Math.max(0, baselineRecTime - cf.totalRecoveryTime)} ticks and reduces cumulative service loss by ${avoidedPct}%.`,
    });
  }

  // Counterfactual 5: Alternate Road Bypass (eliminate access road penalties)
  {
    const bypassConstraints: ResourceConstraints = {
      ...constraints,
      enforceRoadAccess: false,
    };
    const noFaultBridgeSim = runCascadeSimulation(baseNodes, baseEdges, {
      horizonTicks,
      faults: faults.filter((f) => f.nodeId !== 'T-01'),
    });
    void noFaultBridgeSim;
    const cfOpt = optimizeRecoveryStrategies(
      baseNodes,
      baseEdges,
      faults,
      bypassConstraints,
      horizonTicks
    );
    const cf = cfOpt.strategies.CASCADE;
    const avoidedPct =
      baselineLoss > 0
        ? Number((((baselineLoss - cf.totalServiceLoss) / baselineLoss) * 100).toFixed(1))
        : 0;
    results.push({
      id: 'cf-road-bypass',
      title: 'Dedicated Emergency Repair Bypass Route',
      description:
        'Provide pre-cleared emergency corridor bypassing damaged arterial bridges/roads for utility crews.',
      parameterChanged: 'Road detour penalty -> 0 ticks',
      estimatedInvestmentCost: 19,
      baselineLoss,
      counterfactualLoss: cf.totalServiceLoss,
      serviceLossAvoidedPct: avoidedPct,
      baselineMinAvailability: baselineMinAvail,
      counterfactualMinAvailability: cf.simulation.metrics.minAvailability,
      availabilityGainPct: Number(
        (cf.essentialServiceAvailability - baseline.essentialServiceAvailability).toFixed(2)
      ),
      recoveryTicksSaved: Math.max(0, baselineRecTime - cf.totalRecoveryTime),
      summary: `Eliminates access bottlenecks during parallel substation/pump repairs, saving ${Math.max(0, baselineRecTime - cf.totalRecoveryTime)} recovery ticks.`,
    });
  }

  return results;
}
