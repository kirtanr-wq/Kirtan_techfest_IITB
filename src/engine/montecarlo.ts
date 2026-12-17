import { optimizeRecoveryStrategies } from './optimizer.ts';
import { runCascadeSimulation, type RepairActionSchedule } from './simulator.ts';
import type {
  FaultInjection,
  InfraEdge,
  InfraNode,
  MonteCarloSummary,
  ResilienceExperimentConfig,
  ResilienceExperimentOutcome,
  ResourceConstraints,
  UncertaintyConfig,
} from './types.ts';

/**
 * Reproducible seeded PRNG (Mulberry32)
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = (sortedAsc.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom < 1e-9) return 0;
  return Number((num / denom).toFixed(3));
}

function buildHistogram(values: number[], binsCount = 7): Array<{
  binLabel: string;
  count: number;
  min: number;
  max: number;
}> {
  if (values.length === 0) return [];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  if (Math.abs(maxVal - minVal) < 1e-6) {
    return [
      {
        binLabel: `${minVal.toFixed(1)}`,
        count: values.length,
        min: minVal,
        max: maxVal,
      },
    ];
  }
  const step = (maxVal - minVal) / binsCount;
  const bins = Array.from({ length: binsCount }, (_, idx) => {
    const lo = minVal + idx * step;
    const hi = lo + step;
    return {
      binLabel: `${Math.round(lo)}-${Math.round(hi)}`,
      count: 0,
      min: Number(lo.toFixed(1)),
      max: Number(hi.toFixed(1)),
    };
  });

  for (const val of values) {
    let idx = Math.floor((val - minVal) / step);
    if (idx >= binsCount) idx = binsCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count++;
  }
  return bins;
}

export const DEFAULT_UNCERTAINTY_CONFIG: UncertaintyConfig = {
  trials: 100,
  seed: 202604,
  horizonTicks: 24,
  failureSeveritySpread: 0.2,
  repairDurationSpread: 0.35,
  capacityVariance: 0.15,
  backupReliability: 0.85,
  maxResourceArrivalDelay: 3,
};

/**
 * MONTE CARLO UNCERTAINTY & RISK ENGINE
 * Runs N reproducible trials sampling failure severity, repair duration,
 * node capacity, backup activation reliability, and crew arrival delay.
 */
export function runMonteCarloUncertainty(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  constraints: ResourceConstraints,
  config: UncertaintyConfig = DEFAULT_UNCERTAINTY_CONFIG
): MonteCarloSummary {
  const trials = Math.max(20, Math.min(500, Math.round(config.trials)));
  const rng = createSeededRng(config.seed);

  // Establish baseline CASCADE repair priority ordering once so trials are fast & consistent
  const baselineOpt = optimizeRecoveryStrategies(
    baseNodes,
    baseEdges,
    faults,
    constraints,
    config.horizonTicks
  );
  const repairOrder = baselineOpt.strategies.CASCADE.tasks.map((t) => ({
    nodeId: t.nodeId,
    baseDuration: t.duration,
  }));

  const availabilities: number[] = [];
  const losses: number[] = [];
  const recTimes: number[] = [];

  const sevSamples: number[] = [];
  const durSamples: number[] = [];
  const capSamples: number[] = [];
  const backupSamples: number[] = [];
  const delaySamples: number[] = [];

  const nodeFailureCounts = new Map<string, number>();
  for (const n of baseNodes) nodeFailureCounts.set(n.id, 0);

  for (let k = 0; k < trials; k++) {
    const sevMult = 1 + (rng() * 2 - 1) * config.failureSeveritySpread;
    const durMult = 1 + (rng() * 2 - 1) * config.repairDurationSpread;
    const capMult = 1 + (rng() * 2 - 1) * config.capacityVariance;
    const arrivalDelay = Math.round(rng() * config.maxResourceArrivalDelay);
    const backupWorking = rng() <= config.backupReliability ? 1 : 0;

    sevSamples.push(sevMult);
    durSamples.push(durMult);
    capSamples.push(capMult);
    backupSamples.push(backupWorking);
    delaySamples.push(arrivalDelay);

    const sampledFaults: FaultInjection[] = faults.map((f) => ({
      ...f,
      severity: Math.min(1, Math.max(0.15, f.severity * sevMult)),
    }));

    // Build sampled repair schedule respecting crew count and arrival delay
    const crewCount = Math.max(1, constraints.crewCount);
    const crewFree = Array.from({ length: crewCount }, () => arrivalDelay);
    const sampledRepairs: RepairActionSchedule[] = [];

    for (const item of repairOrder) {
      let bestCrew = 0;
      for (let c = 1; c < crewCount; c++) {
        if (crewFree[c] < crewFree[bestCrew]) bestCrew = c;
      }
      const startTick = crewFree[bestCrew];
      const dur = Math.max(1, Math.round(item.baseDuration * durMult));
      const endTick = startTick + dur;
      crewFree[bestCrew] = endTick;
      sampledRepairs.push({ nodeId: item.nodeId, startTick, endTick });
    }

    const capacityMultipliers: Record<string, number> = {};
    const backupOverrides: Record<string, { capacity: number; durationTicks: number }> = {};

    for (const n of baseNodes) {
      capacityMultipliers[n.id] = capMult;
      if (backupWorking === 0) {
        backupOverrides[n.id] = { capacity: 0, durationTicks: 0 };
      }
    }

    const sim = runCascadeSimulation(baseNodes, baseEdges, {
      horizonTicks: config.horizonTicks,
      faults: sampledFaults,
      repairs: sampledRepairs,
      capacityMultipliers,
      backupOverrides: backupWorking === 0 ? backupOverrides : undefined,
      portableGenerators: baselineOpt.strategies.CASCADE.generatorAssignments.map((g) => ({
        nodeId: g.nodeId,
        startTick: arrivalDelay,
        capacityBoost: 0.65,
        durationTicks: config.horizonTicks,
      })),
    });

    availabilities.push(sim.metrics.avgAvailability);
    losses.push(sim.metrics.totalServiceLoss);
    recTimes.push(
      sampledRepairs.length > 0 ? Math.max(...sampledRepairs.map((r) => r.endTick)) : 0
    );

    // Track nodes that dropped to CRITICAL or FAILED at any point in this trial
    const nodeFailedInTrial = new Set<string>();
    for (const snap of sim.ticks) {
      for (const [nid, st] of Object.entries(snap.nodeStates)) {
        if (st.status === 'FAILED' || st.status === 'CRITICAL') {
          nodeFailedInTrial.add(nid);
        }
      }
    }
    for (const nid of nodeFailedInTrial) {
      nodeFailureCounts.set(nid, (nodeFailureCounts.get(nid) ?? 0) + 1);
    }
  }

  const sortedAvail = [...availabilities].sort((a, b) => a - b);
  const sortedLoss = [...losses].sort((a, b) => a - b);
  const sortedRec = [...recTimes].sort((a, b) => a - b);

  const sensitivityRankings = [
    {
      parameter: 'Repair Duration Variance',
      correlationWithLoss: Math.abs(pearsonCorrelation(durSamples, losses)),
      impactLabel: 'Schedule & outage persistence',
    },
    {
      parameter: 'Failure Severity Spread',
      correlationWithLoss: Math.abs(pearsonCorrelation(sevSamples, losses)),
      impactLabel: 'Initial shock depth',
    },
    {
      parameter: 'Crew Arrival Delay',
      correlationWithLoss: Math.abs(pearsonCorrelation(delaySamples, losses)),
      impactLabel: 'Time before first restoration',
    },
    {
      parameter: 'Backup Generator Reliability',
      correlationWithLoss: Math.abs(pearsonCorrelation(backupSamples, losses)),
      impactLabel: 'Early cascade buffering',
    },
    {
      parameter: 'Asset Capacity Variance',
      correlationWithLoss: Math.abs(pearsonCorrelation(capSamples, losses)),
      impactLabel: 'Reserve margin headroom',
    },
  ].sort((a, b) => b.correlationWithLoss - a.correlationWithLoss);

  const vulnerableComponentFrequency = Array.from(nodeFailureCounts.entries())
    .map(([nodeId, count]) => {
      const node = baseNodes.find((n) => n.id === nodeId)!;
      return {
        nodeId,
        nodeCode: node.code,
        nodeName: node.name,
        failureFrequencyPct: Number(((count / trials) * 100).toFixed(1)),
      };
    })
    .filter((x) => x.failureFrequencyPct > 0)
    .sort((a, b) => b.failureFrequencyPct - a.failureFrequencyPct)
    .slice(0, 8);

  return {
    config: { ...config, trials },
    bestCaseAvailability: Number(percentile(sortedAvail, 0.95).toFixed(2)),
    medianAvailability: Number(percentile(sortedAvail, 0.5).toFixed(2)),
    worstCaseAvailability: Number(percentile(sortedAvail, 0.05).toFixed(2)),
    bestCaseServiceLoss: Number(percentile(sortedLoss, 0.05).toFixed(1)),
    medianServiceLoss: Number(percentile(sortedLoss, 0.5).toFixed(1)),
    worstCaseServiceLoss: Number(percentile(sortedLoss, 0.95).toFixed(1)),
    expectedRecoveryTime: Number(
      (recTimes.reduce((a, b) => a + b, 0) / trials).toFixed(1)
    ),
    p95RecoveryTime: Number(percentile(sortedRec, 0.95).toFixed(1)),
    serviceLossHistogram: buildHistogram(losses, 7),
    recoveryTimeHistogram: buildHistogram(recTimes, 6),
    sensitivityRankings,
    vulnerableComponentFrequency,
    assumptionsNote:
      `Assumed stochastic inputs across ${trials} seeded trials (seed ${config.seed}): ` +
      `failure severity ±${Math.round(config.failureSeveritySpread * 100)}%, ` +
      `repair duration ±${Math.round(config.repairDurationSpread * 100)}%, ` +
      `asset capacity ±${Math.round(config.capacityVariance * 100)}%, ` +
      `backup activation probability ${Math.round(config.backupReliability * 100)}%, ` +
      `crew mobilization delay 0-${config.maxResourceArrivalDelay} ticks. ` +
      `Graph topology and population weights are held fixed from the synthetic Navapur model. Percentiles represent dispersion across sampled model runs, not real-world disaster probabilities.`,
  };
}

/**
 * RESILIENCE LABORATORY EXPERIMENTS
 * Evaluates modified infrastructure design against baseline.
 */
export function evaluateResilienceExperiment(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  faults: FaultInjection[],
  baseConstraints: ResourceConstraints,
  experiment: ResilienceExperimentConfig,
  horizonTicks = 24
): ResilienceExperimentOutcome {
  const baselineOpt = optimizeRecoveryStrategies(
    baseNodes,
    baseEdges,
    faults,
    baseConstraints,
    horizonTicks
  );
  const baseLoss = baselineOpt.strategies.CASCADE.totalServiceLoss;

  const modNodes = baseNodes.map((n) => {
    let updated = { ...n };
    if (experiment.extraBackupNodeIds.includes(n.id)) {
      updated.backupCapacity = Math.max(updated.backupCapacity, 0.85);
      updated.backupDurationTicks = Math.max(updated.backupDurationTicks, 7);
      updated.backupRemainingTicks = updated.backupDurationTicks;
    }
    if (n.category === 'water' && n.id === 'W-03' && experiment.reservoirBoostFactor > 1) {
      updated.capacity = Math.round(updated.capacity * experiment.reservoirBoostFactor);
      updated.bufferInertia = Math.min(0.86, updated.bufferInertia * 1.2);
      updated.backupDurationTicks = Math.round(
        updated.backupDurationTicks * experiment.reservoirBoostFactor
      );
      updated.backupRemainingTicks = updated.backupDurationTicks;
    }
    return updated;
  });

  const extraEdges: InfraEdge[] = [];
  for (const nid of experiment.dualPowerNodeIds) {
    // Add secondary feeder from E-04 or E-05 if not already present
    const altSource = nid === 'W-02' || nid === 'H-01' ? 'E-04' : 'E-05';
    extraEdges.push({
      id: `EXP-DUAL-${nid}`,
      sourceId: altSource,
      targetId: nid,
      dependencyType: 'power',
      weight: 0.7,
      redundancyGroup: `${nid}-power`,
      critical: false,
      description: `Experiment dual-feed power link from ${altSource} to ${nid}`,
    });
  }

  const modConstraints: ResourceConstraints = {
    ...baseConstraints,
    crewCount: experiment.crewCount,
    sparePartsBudget: experiment.sparePartsBudget,
    portableGenerators: experiment.portableGenerators,
  };

  const expOpt = optimizeRecoveryStrategies(
    modNodes,
    [...baseEdges, ...extraEdges],
    faults,
    modConstraints,
    horizonTicks
  );
  const exp = expOpt.strategies.CASCADE;
  const improvementPct =
    baseLoss > 0
      ? Number((((baseLoss - exp.totalServiceLoss) / baseLoss) * 100).toFixed(1))
      : 0;

  return {
    config: experiment,
    essentialServiceAvailability: exp.essentialServiceAvailability,
    recoveryTime: exp.totalRecoveryTime,
    unmetDemandPct: exp.unmetDemandPct,
    totalServiceLoss: exp.totalServiceLoss,
    recoveryCost: exp.totalRepairCost,
    improvementOverBaselinePct: improvementPct,
  };
}
