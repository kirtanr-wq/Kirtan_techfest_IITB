import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DigitalTwinModule } from '../src/components/DigitalTwinModule.tsx';
import { FieldIntelModule } from '../src/components/FieldIntelModule.tsx';
import { OverviewDashboardModule } from '../src/components/OverviewDashboardModule.tsx';
import { NavapurCity3D } from '../src/components/twin3d/NavapurCity3D.tsx';
import {
  generateContextualBlocks,
  generateTreeSpots,
  NAVAPUR_3D_PARCELS,
  PARCEL_BY_NODE_ID,
  verifyParcelNonOverlap,
} from '../src/components/twin3d/cityPlan.ts';
import {
  DEFAULT_CONSTRAINTS,
  DEMO_SCENARIOS,
  createInitialCityEdges,
  createInitialCityNodes,
} from '../src/engine/cityNetwork.ts';
import { runCounterfactualAnalysis } from '../src/engine/counterfactual.ts';
import {
  ALL_23_LANGUAGE_BENCHMARK,
  MULTILINGUAL_BENCHMARK,
  buildNodeIndexingText,
  buildParam2NodeProfileText,
  computeDeterministicLexicalVector,
  computeRetrievalEvaluationMetrics,
  rankCandidateNodesFromVectors,
} from '../src/engine/fieldIntelligence.ts';
import {
  ENGLISH_TESTING_LANGUAGE,
  INDIAN_SCHEDULED_LANGUAGES,
  SUPPORTED_LANGUAGES,
  detectReportLanguage,
} from '../src/engine/languages.ts';
import {
  DEFAULT_UNCERTAINTY_CONFIG,
  runMonteCarloUncertainty,
} from '../src/engine/montecarlo.ts';
import {
  CLUSTER_ZONES,
  computeLayeredClusterLayout,
  computePreFailureImpactPreview,
  traceNodeDependencies,
} from '../src/engine/graphLayout.ts';
import { optimizeRecoveryStrategies } from '../src/engine/optimizer.ts';
import { runCascadeSimulation } from '../src/engine/simulator.ts';
import type { FieldCandidateMatch } from '../src/engine/types.ts';
import { discoverHiddenVulnerabilities } from '../src/engine/vulnerability.ts';

const nodes = createInitialCityNodes();
const edges = createInitialCityEdges();

test('City network topology has 24 connected nodes and >= 50 directed edges', () => {
  assert.equal(nodes.length, 24);
  assert.ok(edges.length >= 50, `Expected >=50 edges, got ${edges.length}`);

  const connected = new Set<string>();
  for (const e of edges) {
    connected.add(e.sourceId);
    connected.add(e.targetId);
  }
  for (const n of nodes) {
    assert.ok(connected.has(n.id), `Node ${n.id} must not be disconnected`);
  }
});

test('Cascading failure propagates over time from power substation to water and hospital', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 18,
    faults: [{ nodeId: 'E-01', severity: 1.0, startTick: 0, durationTicks: 0 }],
  });

  const t0 = sim.ticks[0];
  const t8 = sim.ticks[8];
  assert.equal(t0.nodeStates['E-01'].status, 'FAILED');
  assert.ok(
    t8.nodeStates['W-02'].serviceLevel < 0.7,
    'Pump station W-02 should degrade downstream of E-01/E-02'
  );
  assert.ok(
    sim.timeline.length >= 4,
    'Timeline should log multi-step domino events'
  );
});

test('Redundancy and backup capacity mitigate immediate failure', () => {
  const withBackup = runCascadeSimulation(nodes, edges, {
    horizonTicks: 10,
    faults: [{ nodeId: 'E-02', severity: 0.95, startTick: 0, durationTicks: 0 }],
  });
  const withoutBackup = runCascadeSimulation(nodes, edges, {
    horizonTicks: 10,
    faults: [{ nodeId: 'E-02', severity: 0.95, startTick: 0, durationTicks: 0 }],
    backupOverrides: {
      'H-01': { capacity: 0, durationTicks: 0 },
      'W-02': { capacity: 0, durationTicks: 0 },
    },
  });

  assert.ok(
    withBackup.ticks[2].nodeStates['H-01'].serviceLevel >=
      withoutBackup.ticks[2].nodeStates['H-01'].serviceLevel,
    'Backup capacity should buffer early hospital degradation'
  );
});

test('Recovery optimization respects crew and spare constraints and beats or matches baselines', () => {
  const scenario = DEMO_SCENARIOS[1]; // 5 simultaneous failures, 2 crews
  const result = optimizeRecoveryStrategies(
    nodes,
    edges,
    scenario.faults,
    { ...DEFAULT_CONSTRAINTS, crewCount: 2, sparePartsBudget: 8 },
    26
  );

  const cascade = result.strategies.CASCADE;
  const fcfs = result.strategies.FCFS;
  assert.ok(cascade.tasks.length >= 3);
  const totalSpares = cascade.tasks.reduce((s, t) => s + t.sparePartsUsed, 0);
  assert.ok(totalSpares <= 8, 'Must respect spare parts budget');

  // Verify no more than 2 crews active simultaneously at any tick
  for (let t = 0; t <= 26; t++) {
    const activeAtT = cascade.tasks.filter(
      (task) => t >= task.startTick && t < task.endTick
    ).length;
    assert.ok(activeAtT <= 2, `Crew concurrency violated at tick ${t}`);
  }

  assert.ok(
    cascade.essentialServiceAvailability >= fcfs.essentialServiceAvailability,
    'CASCADE should achieve >= FCFS availability'
  );
  assert.ok(cascade.explanations.length > 0, 'Decision explainer must produce reasons');
});

test('Hidden Vulnerability Discovery detects critical nodes and dangerous pairs', () => {
  const vuln = discoverHiddenVulnerabilities(nodes, edges, 14);
  assert.equal(vuln.topNodes.length, 24);
  assert.ok(vuln.singlePointsOfFailure.length >= 1);
  assert.ok(vuln.dangerousPairs.length >= 1);
  assert.ok(vuln.topNodes[0].criticalityScore >= vuln.topNodes[23].criticalityScore);
});

test('Counterfactual analysis compares modified infrastructure against baseline', () => {
  const cfs = runCounterfactualAnalysis(
    nodes,
    edges,
    DEMO_SCENARIOS[0].faults,
    DEFAULT_CONSTRAINTS,
    20
  );
  assert.equal(cfs.length, 5);
  assert.ok(cfs.some((c) => c.serviceLossAvoidedPct > 0));
});

test('Monte Carlo uncertainty analysis is reproducible for identical seeds', () => {
  const runA = runMonteCarloUncertainty(
    nodes,
    edges,
    DEMO_SCENARIOS[0].faults,
    DEFAULT_CONSTRAINTS,
    { ...DEFAULT_UNCERTAINTY_CONFIG, trials: 40, seed: 12345 }
  );
  const runB = runMonteCarloUncertainty(
    nodes,
    edges,
    DEMO_SCENARIOS[0].faults,
    DEFAULT_CONSTRAINTS,
    { ...DEFAULT_UNCERTAINTY_CONFIG, trials: 40, seed: 12345 }
  );

  assert.equal(runA.medianAvailability, runB.medianAvailability);
  assert.equal(runA.worstCaseServiceLoss, runB.worstCaseServiceLoss);
  assert.ok(runA.worstCaseAvailability <= runA.medianAvailability);
  assert.ok(runA.medianAvailability <= runA.bestCaseAvailability);
});

test('Multilingual field retrieval matches English, Hindi, and Gujarati reports accurately', () => {
  const nodeVectors = new Map<string, { vector: number[]; concepts: string[] }>();
  for (const n of nodes) {
    const lex = computeDeterministicLexicalVector(buildNodeIndexingText(n));
    nodeVectors.set(n.id, { vector: lex.vector, concepts: lex.matchedConcepts });
  }

  const rankings = new Map<string, FieldCandidateMatch[]>();
  for (const sample of MULTILINGUAL_BENCHMARK) {
    const q = computeDeterministicLexicalVector(sample.reportText);
    const ranked = rankCandidateNodesFromVectors(
      q.vector,
      q.matchedConcepts,
      nodes,
      nodeVectors
    );
    rankings.set(sample.id, ranked.candidates);
  }

  const summary = computeRetrievalEvaluationMetrics(
    MULTILINGUAL_BENCHMARK,
    rankings,
    'offline_lexical_baseline'
  );
  assert.equal(summary.totalSamples, 18);
  assert.ok(
    summary.overall.precisionAt1 >= 75,
    `Expected Precision@1 >= 75%, got ${summary.overall.precisionAt1}%`
  );
  assert.ok(
    summary.overall.recallAt3 >= 90,
    `Expected Recall@3 >= 90%, got ${summary.overall.recallAt3}%`
  );
});

test('Layered cluster layout positions all nodes inside their cluster zones', () => {
  const layout = computeLayeredClusterLayout(nodes, edges);
  assert.equal(Object.keys(layout).length, 24);

  for (const node of nodes) {
    const pos = layout[node.id];
    const zone = CLUSTER_ZONES.find((z) => z.category === node.category)!;
    assert.ok(pos.x >= zone.x && pos.x <= zone.x + zone.width);
    assert.ok(pos.y >= zone.y && pos.y <= zone.y + zone.height);
  }
});

test('Dependency tracing identifies power substation downstream and hospital electricity/water/transport inputs', () => {
  const subTrace = traceNodeDependencies('E-01', edges);
  assert.ok(subTrace.directDownstreamNodeIds.has('E-02'));
  assert.ok(subTrace.directDownstreamNodeIds.has('W-01'));
  assert.ok(subTrace.indirectDownstreamNodeIds.has('H-01'));

  const hospTrace = traceNodeDependencies('H-01', edges);
  assert.ok(hospTrace.directUpstreamNodeIds.has('E-02'));
  assert.ok(hospTrace.directUpstreamNodeIds.has('W-02'));
  assert.ok(hospTrace.directUpstreamNodeIds.has('T-02'));
});

test('Pre-failure impact preview simulates hypothetical fault without mutating live state', () => {
  const liveFaults = [...DEMO_SCENARIOS[0].faults];
  const snapshotBefore = JSON.stringify(liveFaults);

  const preview = computePreFailureImpactPreview(
    nodes,
    edges,
    liveFaults,
    'W-02',
    0.95,
    18
  );

  assert.ok(preview !== null);
  assert.equal(preview.targetNodeId, 'W-02');
  assert.ok(preview.directlyAffectedNodes.length >= 1);
  assert.ok(preview.estimatedServiceDisruptionPct > 0);
  assert.equal(JSON.stringify(liveFaults), snapshotBefore);
});

test('Zero-fault city network remains 100% operational across full horizon', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [],
  });
  for (const snap of sim.ticks) {
    assert.equal(snap.essentialServiceAvailability, 100);
    assert.equal(snap.counts.OPERATIONAL, 24);
  }
});

test('TEST A — Single node failure drops output to zero, propagates to dependents, leaves unaffected nodes operational', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [{ nodeId: 'E-01', severity: 1.0, startTick: 0, durationTicks: 0 }],
  });
  const e01Node = nodes.find((n) => n.id === 'E-01')!;
  const t0 = sim.ticks[0];
  const t4 = sim.ticks[4];

  assert.equal(t0.nodeStates['E-01'].status, 'FAILED');
  assert.equal(e01Node.capacity * t0.nodeStates['E-01'].serviceLevel, 0);

  // Direct and indirect dependents recalculate available supply
  assert.ok(t0.nodeStates['E-02'].serviceLevel < 1);
  assert.ok(t4.nodeStates['E-02'].serviceLevel < 0.5);
  assert.ok(t4.nodeStates['W-01'].serviceLevel < 0.6);
  assert.ok(t4.nodeStates['W-02'].serviceLevel < 0.5);

  // Unaffected independent nodes stay operational at 100%
  assert.equal(t4.nodeStates['E-05'].status, 'OPERATIONAL');
  assert.equal(t4.nodeStates['E-05'].serviceLevel, 1);
  assert.equal(t4.nodeStates['T-01'].status, 'OPERATIONAL');
  assert.equal(t4.nodeStates['T-01'].serviceLevel, 1);
  assert.equal(t4.nodeStates['T-04'].status, 'OPERATIONAL');
  assert.equal(t4.nodeStates['T-04'].serviceLevel, 1);
});

test('TEST B — Partial failure decreases water treatment output and downstream facilities respond proportionally', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [{ nodeId: 'W-01', severity: 0.45, startTick: 0, durationTicks: 0 }],
  });
  const w01Node = nodes.find((n) => n.id === 'W-01')!;
  const t0 = sim.ticks[0];
  const t6 = sim.ticks[6];

  const outputMld = w01Node.capacity * t0.nodeStates['W-01'].serviceLevel;
  assert.ok(outputMld > 0 && outputMld < w01Node.capacity);
  assert.ok(t6.nodeStates['W-02'].serviceLevel < 0.8);
  assert.ok(t6.nodeStates['W-04'].serviceLevel < 0.85);
  assert.equal(t6.nodeStates['E-01'].status, 'OPERATIONAL');
});

test('TEST C — Multiple failures combine on shared downstream infrastructure', () => {
  const onlyE04 = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [{ nodeId: 'E-04', severity: 0.9, startTick: 0, durationTicks: 0 }],
  });
  const onlyW01 = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [{ nodeId: 'W-01', severity: 0.9, startTick: 0, durationTicks: 0 }],
  });
  const combined = runCascadeSimulation(nodes, edges, {
    horizonTicks: 12,
    faults: [
      { nodeId: 'E-04', severity: 0.9, startTick: 0, durationTicks: 0 },
      { nodeId: 'W-01', severity: 0.9, startTick: 0, durationTicks: 0 },
    ],
  });

  // Shared downstream H-02 (depends on E-04 power and W-04/W-01 water) suffers more in combined failure
  const h02Combined = combined.ticks[6].nodeStates['H-02'].serviceLevel;
  const h02E04 = onlyE04.ticks[6].nodeStates['H-02'].serviceLevel;
  const h02W01 = onlyW01.ticks[6].nodeStates['H-02'].serviceLevel;
  assert.ok(h02Combined < h02E04 && h02Combined < h02W01);
  assert.ok(combined.metrics.totalServiceLoss > onlyE04.metrics.totalServiceLoss);
  assert.ok(combined.metrics.totalServiceLoss > onlyW01.metrics.totalServiceLoss);
});

test('TEST D — Backup capacity and alternative feeds keep buffered hospital above critical while unbuffered pump degrades', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 10,
    faults: [{ nodeId: 'E-02', severity: 1.0, startTick: 0, durationTicks: 0 }],
  });

  // At t=0, H-01 uses its shared backup on power while water is unaffected -> OPERATIONAL
  assert.equal(sim.ticks[0].nodeStates['H-01'].status, 'OPERATIONAL');
  // At t=1, finite shared backup cannot be double-counted across simultaneous power + water deficits,
  // yet H-01 remains buffered above CRITICAL/FAILED and outperforms unbuffered W-02
  assert.ok(
    sim.ticks[1].nodeStates['H-01'].status === 'OPERATIONAL' ||
      sim.ticks[1].nodeStates['H-01'].status === 'DEGRADED'
  );
  assert.ok(
    sim.ticks[1].nodeStates['W-02'].serviceLevel <
      sim.ticks[1].nodeStates['H-01'].serviceLevel
  );
  // Meanwhile W-02 lacks alternative power and exhausts its 1-tick backup
  assert.notEqual(sim.ticks[2].nodeStates['W-02'].status, 'OPERATIONAL');
  assert.ok(
    sim.ticks[2].nodeStates['W-02'].serviceLevel <
      sim.ticks[2].nodeStates['H-01'].serviceLevel
  );
});

test('TEST E — Restoring one node recovers its service and downstream dependents without falsely resetting remaining faults', () => {
  const e01Node = nodes.find((n) => n.id === 'E-01')!;
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 16,
    faults: [
      { nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'E-04', severity: 0.95, startTick: 0, durationTicks: 0 },
    ],
    repairs: [
      { nodeId: 'E-01', startTick: 4, endTick: 4 + e01Node.recoveryDuration },
    ],
  });

  // During repair window (t=4..7), E-01 is RECOVERING
  assert.equal(sim.ticks[4].nodeStates['E-01'].status, 'RECOVERING');

  // After E-01 repair completes (t >= 8), E-01 and E-03 recover while E-04 remains FAILED
  const t12 = sim.ticks[12];
  assert.equal(t12.nodeStates['E-01'].status, 'OPERATIONAL');
  assert.equal(t12.nodeStates['E-03'].status, 'OPERATIONAL');
  assert.equal(t12.nodeStates['E-04'].status, 'FAILED');
  assert.ok(t12.essentialServiceAvailability < 100);
});

test('TEST F — Repeated runs of the same fault scenario produce identical reproducible results', () => {
  const opts = {
    horizonTicks: 16,
    faults: [
      { nodeId: 'E-02', severity: 0.9, startTick: 0, durationTicks: 0 },
      { nodeId: 'W-01', severity: 0.6, startTick: 3, durationTicks: 0 },
    ],
    repairs: [{ nodeId: 'E-02', startTick: 5, endTick: 8 }],
  };
  const run1 = runCascadeSimulation(createInitialCityNodes(), createInitialCityEdges(), opts);
  const run2 = runCascadeSimulation(createInitialCityNodes(), createInitialCityEdges(), opts);

  assert.deepEqual(run1.ticks, run2.ticks);
  assert.deepEqual(run1.metrics, run2.metrics);
});

test('EDGE CLASSIFICATION — Zero-fault baseline classifies all edges NORMAL and separates critical backbone from redundant ties', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 6,
    faults: [],
  });
  const t0 = sim.ticks[0];
  assert.equal(Object.keys(t0.edgeStates).length, edges.length);

  for (const edge of edges) {
    const st = t0.edgeStates[edge.id];
    assert.ok(st, `Missing edgeState for ${edge.id}`);
    assert.equal(st.operationalState, 'NORMAL');
  }

  // Critical routes must be flagged via graph analysis without being marked stressed/failed
  assert.equal(t0.edgeStates['EDGE-01'].isCriticalPath, true); // E-01 -> E-02
  assert.equal(t0.edgeStates['EDGE-11'].isCriticalPath, true); // W-01 -> W-02
  assert.equal(t0.edgeStates['EDGE-27'].isCriticalPath, true); // E-02 -> H-01
  assert.equal(t0.edgeStates['EDGE-29'].isCriticalPath, true); // W-02 -> H-01

  // Redundant / auxiliary ties must not be flagged as critical backbone routes
  assert.equal(t0.edgeStates['EDGE-02'].isCriticalPath, false); // E-05 -> E-02
  assert.equal(t0.edgeStates['EDGE-28'].isCriticalPath, false); // E-05 -> H-01
  assert.equal(t0.edgeStates['EDGE-30'].isCriticalPath, false); // W-03 -> H-01
  assert.equal(t0.edgeStates['EDGE-50'].isCriticalPath, false); // C-02 -> T-03
});

test('EDGE CLASSIFICATION — Stressed connections reflect reduced supply/overload while healthy neighbors stay NORMAL', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 10,
    faults: [{ nodeId: 'W-01', severity: 0.45, startTick: 0, durationTicks: 0 }],
  });

  const t4 = sim.ticks[4];
  // W-01 is degraded (55%), so outgoing W-01 -> W-02 (EDGE-11) has reduced supply & overload -> STRESSED
  assert.equal(t4.edgeStates['EDGE-11'].operationalState, 'STRESSED');
  assert.equal(t4.edgeStates['EDGE-11'].isCriticalPath, true);

  // Incoming healthy power feeds into degraded W-01 must NOT be marked stressed
  assert.equal(t4.edgeStates['EDGE-07'].operationalState, 'NORMAL'); // E-01 -> W-01
  assert.equal(t4.edgeStates['EDGE-08'].operationalState, 'NORMAL'); // E-05 -> W-01

  // Healthy feeds into degraded W-02 from operational E-02 / C-01 must also stay NORMAL
  assert.equal(t4.edgeStates['EDGE-09'].operationalState, 'NORMAL'); // E-02 -> W-02
  assert.equal(t4.edgeStates['EDGE-23'].operationalState, 'NORMAL'); // C-01 -> W-02
});

test('EDGE CLASSIFICATION — Alternative supply routes absorb minor dips as NORMAL while backup-draining drops become STRESSED', () => {
  // Minor dip on auxiliary E-05 (12% fault -> 88% service, loadRatio < 1.0) is absorbed by E-01 on E-04 (rawSupply >= 1.0)
  const absorbedSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 6,
    faults: [{ nodeId: 'E-05', severity: 0.12, startTick: 0, durationTicks: 0 }],
  });
  const absorbedT1 = absorbedSim.ticks[1];
  assert.equal(absorbedT1.edgeStates['EDGE-06'].operationalState, 'NORMAL'); // E-05 -> E-04
  assert.equal(absorbedT1.edgeStates['EDGE-28'].operationalState, 'NORMAL'); // E-05 -> H-01

  // Larger partial fault on primary E-01 (35% fault) overloads E-01 and drops E-02 supply -> E-01->E-02 STRESSED, E-05->E-02 NORMAL
  const stressedSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 6,
    faults: [{ nodeId: 'E-01', severity: 0.35, startTick: 0, durationTicks: 0 }],
  });
  const stressedT1 = stressedSim.ticks[1];
  assert.equal(stressedT1.edgeStates['EDGE-01'].operationalState, 'STRESSED');
  assert.equal(stressedT1.edgeStates['EDGE-02'].operationalState, 'NORMAL');
});

test('EDGE CLASSIFICATION — Failed node severs outgoing dependencies without automatically stressing incoming or alternative edges', () => {
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 6,
    faults: [{ nodeId: 'E-02', severity: 1.0, startTick: 0, durationTicks: 0 }],
  });
  const t0 = sim.ticks[0];

  // Outgoing edges from failed E-02 are FAILED (and critical path property remains preserved separately)
  assert.equal(t0.edgeStates['EDGE-09'].operationalState, 'FAILED');
  assert.equal(t0.edgeStates['EDGE-27'].operationalState, 'FAILED');
  assert.equal(t0.edgeStates['EDGE-27'].isCriticalPath, true);
  assert.equal(t0.edgeStates['EDGE-40'].operationalState, 'FAILED');

  // Incoming healthy feeds attached to failed E-02 remain NORMAL (while feedback loop C-01->E-02 reflects C-01's own cascade)
  assert.equal(t0.edgeStates['EDGE-01'].operationalState, 'NORMAL'); // E-01 -> E-02
  assert.equal(t0.edgeStates['EDGE-02'].operationalState, 'NORMAL'); // E-05 -> E-02
  assert.equal(t0.edgeStates['EDGE-22'].operationalState, 'STRESSED'); // C-01 -> E-02 (C-01 depends on E-02)

  // Alternative healthy route to H-01 stays NORMAL
  assert.equal(t0.edgeStates['EDGE-28'].operationalState, 'NORMAL'); // E-05 -> H-01

  // Direct failure of a hospital (H-01): none of the 7 incoming healthy supply lines become stressed or failed
  const hospSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 4,
    faults: [{ nodeId: 'H-01', severity: 1.0, startTick: 0, durationTicks: 0 }],
  });
  const hospT0 = hospSim.ticks[0];
  assert.equal(hospT0.nodeStates['H-01'].status, 'FAILED');
  for (const e of edges.filter((edge) => edge.targetId === 'H-01')) {
    assert.equal(
      hospT0.edgeStates[e.id].operationalState,
      'NORMAL',
      `Incoming healthy edge ${e.id} (${e.sourceId}->H-01) must remain NORMAL when H-01 fails`
    );
  }
});

test('EDGE CLASSIFICATION — Active repair transitions outgoing connections to RECOVERING and back to NORMAL once restored', () => {
  const e01Node = nodes.find((n) => n.id === 'E-01')!;
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 14,
    faults: [{ nodeId: 'E-01', severity: 1.0, startTick: 0, durationTicks: 0 }],
    repairs: [{ nodeId: 'E-01', startTick: 3, endTick: 3 + e01Node.recoveryDuration }],
  });

  // Before repair (t=1): E-01 outgoing edges are FAILED
  assert.equal(sim.ticks[1].edgeStates['EDGE-01'].operationalState, 'FAILED');
  assert.equal(sim.ticks[1].edgeStates['EDGE-07'].operationalState, 'FAILED');

  // During active repair (t=3..5): E-01 outgoing edges are RECOVERING
  assert.equal(sim.ticks[3].edgeStates['EDGE-01'].operationalState, 'RECOVERING');
  assert.equal(sim.ticks[3].edgeStates['EDGE-07'].operationalState, 'RECOVERING');
  assert.equal(sim.ticks[3].edgeStates['EDGE-01'].isCriticalPath, true);

  // After repair completes (t >= 9): E-01 outgoing edges return to NORMAL
  assert.equal(sim.ticks[10].edgeStates['EDGE-01'].operationalState, 'NORMAL');
  assert.equal(sim.ticks[10].edgeStates['EDGE-07'].operationalState, 'NORMAL');
});

test('OVERVIEW DASHBOARD & DIGITAL TWIN — Shared authoritative state updates identically on fault, recovery, and tab switching', () => {
  const noop = () => {};

  // 1. Faulted state (E-01 failed at T+6)
  const faultedFaults = [{ nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0, label: '220kV Trip' }];
  const faultedSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 24,
    faults: faultedFaults,
  });
  const faultedOpt = optimizeRecoveryStrategies(nodes, edges, faultedFaults, DEFAULT_CONSTRAINTS, 24);
  const t6 = faultedSim.ticks[6];

  const overviewHtml = renderToStaticMarkup(
    React.createElement(OverviewDashboardModule, {
      nodes,
      simulation: faultedSim,
      optimization: faultedOpt,
      activeStrategy: 'CASCADE',
      scenarioId: 'scenario-power-cascade',
      scenarioLabel: 'Scenario 1: Power Cascade',
      faults: faultedFaults,
      currentTick: 6,
      setCurrentTick: noop,
      isPlaying: false,
      onTogglePlay: noop,
      playbackSpeed: 1,
      onSelectScenario: noop,
      onOpenDigitalTwin: noop,
      onOpenRecoveryOpt: noop,
      onApplyOptimizedSchedule: noop,
      onResetScenario: noop,
    })
  );

  // TEST 1: Streamlined City Overview sections & all 6 sectors present
  assert.ok(overviewHtml.includes('City Overview'));
  assert.ok(overviewHtml.includes('City Resilience Score'));
  assert.ok(overviewHtml.includes('Active Disruptions'));
  assert.ok(overviewHtml.includes('Critical Affected Infrastructure'));
  assert.ok(overviewHtml.includes('Sector Service Levels'));
  assert.ok(overviewHtml.includes('Page Guide'));
  for (const sector of ['Electricity', 'Water', 'Healthcare', 'Transport', 'Communication', 'Emergency Response']) {
    assert.ok(overviewHtml.includes(sector), `Missing sector ${sector}`);
  }

  // TEST 2: City Digital Twin renders intact with all edges
  const twinHtml = renderToStaticMarkup(
    React.createElement(DigitalTwinModule, {
      nodes,
      edges,
      simulation: faultedSim,
      scenarioLabel: 'Scenario 1: Power Cascade',
      currentTick: 6,
      setCurrentTick: noop,
      isPlaying: false,
      onTogglePlay: noop,
      playbackSpeed: 1,
      onChangePlaybackSpeed: noop,
      selectedNodeId: 'E-01',
      onSelectNode: noop,
      faults: faultedFaults,
      onTriggerFault: noop,
      onRestoreNode: noop,
      onResetScenario: noop,
      onSaveRun: noop,
      savingRun: false,
      history: [],
      repairingNodeIds: [],
      activeGeneratorNodeIds: [],
      criticalityScores: {},
    })
  );
  assert.ok(twinHtml.includes('City Digital Twin'));
  assert.ok(twinHtml.includes(`${edges.length} edges`));

  // TEST 3: Dashboard reflects faulted resilience (< 100%) matching Digital Twin exact availability
  const expectedAvail = t6.essentialServiceAvailability.toFixed(1);
  assert.ok(t6.essentialServiceAvailability < 100);
  assert.ok(t6.counts.FAILED > 0);
  assert.ok(overviewHtml.includes(expectedAvail));
  assert.ok(twinHtml.includes(`${expectedAvail}%`));
  assert.ok(!overviewHtml.includes('>100.0<'));

  // TEST 4: Restoring failed node recovers Overview Dashboard back to 100%
  const repairedSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 24,
    faults: faultedFaults,
    repairs: [{ nodeId: 'E-01', startTick: 6, endTick: 10 }],
  });
  const recoveredHtml = renderToStaticMarkup(
    React.createElement(OverviewDashboardModule, {
      nodes,
      simulation: repairedSim,
      optimization: faultedOpt,
      activeStrategy: 'CASCADE',
      scenarioId: 'scenario-power-cascade',
      scenarioLabel: 'Scenario 1: Power Cascade',
      faults: faultedFaults,
      currentTick: 20,
      setCurrentTick: noop,
      isPlaying: false,
      onTogglePlay: noop,
      playbackSpeed: 1,
      onSelectScenario: noop,
      onOpenDigitalTwin: noop,
      onOpenRecoveryOpt: noop,
      onApplyOptimizedSchedule: noop,
      onResetScenario: noop,
    })
  );
  assert.ok(repairedSim.ticks[14].essentialServiceAvailability > t6.essentialServiceAvailability);
  assert.equal(repairedSim.ticks[20].essentialServiceAvailability, 100);
  assert.equal(repairedSim.ticks[20].counts.FAILED, 0);
  assert.ok(recoveredHtml.includes('100.0'));
});

test('COMPLETE WORKFLOW — All 5 scenarios, new workflow modules, and 8-stage stepper render and preserve state cleanly', async () => {
  const { WORKFLOW_SCENARIOS } = await import('../src/engine/cityNetwork.ts');
  const { FailureIntelModule } = await import('../src/components/FailureIntelModule.tsx');
  const { RecoveryOptModule } = await import('../src/components/RecoveryOptModule.tsx');
  const { ScenarioSelectionModule } = await import('../src/components/ScenarioSelectionModule.tsx');
  const { SimulationResultsModule } = await import('../src/components/SimulationResultsModule.tsx');
  const { SimulationHistoryModule } = await import('../src/components/SimulationHistoryModule.tsx');
  const { MethodologyEvalModule } = await import('../src/components/MethodologyEvalModule.tsx');
  const { WorkflowStepper } = await import('../src/components/WorkflowChrome.tsx');
  type StageNum = import('../src/components/WorkflowChrome.tsx').WorkflowStageNumber;

  const noop = () => {};

  // Verify 5 structured scenarios with Normal Operations + Simultaneous Critical Infrastructure Failures
  assert.equal(WORKFLOW_SCENARIOS.length, 5);
  assert.equal(WORKFLOW_SCENARIOS[0].name, 'Normal City Operations');
  assert.equal(WORKFLOW_SCENARIOS[0].faults.length, 0);
  assert.equal(WORKFLOW_SCENARIOS[3].name, 'Simultaneous Critical Infrastructure Failures');
  assert.equal(WORKFLOW_SCENARIOS[3].faults.length, 4);

  const powerScenario = WORKFLOW_SCENARIOS[1];
  const unmitigatedSim = runCascadeSimulation(nodes, edges, {
    scenarioId: powerScenario.id,
    scenarioName: powerScenario.name,
    horizonTicks: powerScenario.defaultHorizon,
    faults: powerScenario.faults,
  });
  const opt = optimizeRecoveryStrategies(
    nodes,
    edges,
    powerScenario.faults,
    DEFAULT_CONSTRAINTS,
    powerScenario.defaultHorizon
  );
  const vuln = discoverHiddenVulnerabilities(nodes, edges, 16);
  const cfs = runCounterfactualAnalysis(
    nodes,
    edges,
    powerScenario.faults,
    DEFAULT_CONSTRAINTS,
    powerScenario.defaultHorizon
  );
  const repairs = opt.strategies.CASCADE.tasks.map((t) => ({
    nodeId: t.nodeId,
    startTick: t.startTick,
    endTick: t.endTick,
  }));
  const recoveredSim = runCascadeSimulation(nodes, edges, {
    scenarioId: powerScenario.id,
    scenarioName: powerScenario.name,
    horizonTicks: powerScenario.defaultHorizon,
    faults: powerScenario.faults,
    repairs,
  });

  const stepperHtml = renderToStaticMarkup(
    React.createElement(WorkflowStepper, {
      activeStage: 4,
      completedStages: new Set<StageNum>([1, 2, 3]),
      onSelectStage: noop,
    })
  );
  assert.ok(stepperHtml.includes('Overview'));
  assert.ok(stepperHtml.includes('Scenario'));
  assert.ok(stepperHtml.includes('Digital Twin'));
  assert.ok(stepperHtml.includes('Failure Analysis'));
  assert.ok(stepperHtml.includes('Fault Injection'));
  assert.ok(stepperHtml.includes('Simulation'));
  assert.ok(stepperHtml.includes('Recovery'));
  assert.ok(stepperHtml.includes('Results'));

  const scenarioHtml = renderToStaticMarkup(
    React.createElement(ScenarioSelectionModule, {
      nodes,
      activeScenarioId: powerScenario.id,
      activeFaults: powerScenario.faults,
      hasUnsavedProgress: false,
      onLoadScenario: noop,
      onContinueToTwin: noop,
    })
  );
  assert.ok(scenarioHtml.includes('Normal City Operations'));
  assert.ok(scenarioHtml.includes('Power Cascade'));
  assert.ok(scenarioHtml.includes('Monsoon Multi-Hazard'));
  assert.ok(scenarioHtml.includes('Simultaneous Critical Infrastructure Failures'));
  assert.ok(scenarioHtml.includes('Hidden Bottleneck Shock'));

  const failureHtml = renderToStaticMarkup(
    React.createElement(FailureIntelModule, {
      nodes,
      unmitigatedSim,
      mitigatedSim: opt.strategies.CASCADE.simulation,
      vulnerability: vuln,
      faults: powerScenario.faults,
      onInjectVulnerability: noop,
      onInspectNodeInTwin: noop,
      onProceedToFaultInjection: noop,
      onJumpToTick: noop,
      horizonTicks: powerScenario.defaultHorizon,
      onChangeHorizon: noop,
    })
  );
  assert.ok(failureHtml.includes('Vulnerable Infrastructure Clusters'));
  assert.ok(failureHtml.includes('Nodes with Insufficient Backup Capacity'));
  assert.ok(failureHtml.includes('Inspect Recommended Fault'));

  const recoveryHtml = renderToStaticMarkup(
    React.createElement(RecoveryOptModule, {
      nodes,
      faults: powerScenario.faults,
      constraints: DEFAULT_CONSTRAINTS,
      onChangeConstraints: noop,
      optimization: opt,
      counterfactuals: cfs,
      activeStrategy: 'CASCADE',
      onSelectStrategy: noop,
      onAddChallengeFault: noop,
      onRemoveFault: noop,
      onExecuteRecoveryPlan: noop,
      onOpenResults: noop,
    })
  );
  assert.ok(recoveryHtml.includes('Calculate Best Recovery Plan'));
  assert.ok(recoveryHtml.includes('Execute Selected Recovery Plan'));

  const resultsHtml = renderToStaticMarkup(
    React.createElement(SimulationResultsModule, {
      nodes,
      scenarioLabel: powerScenario.name,
      faults: powerScenario.faults,
      constraints: DEFAULT_CONSTRAINTS,
      unmitigatedSim,
      liveSim: recoveredSim,
      manualRepairs: repairs,
      optimization: opt,
      activeStrategy: 'CASCADE',
      onSaveRun: noop,
      savingRun: false,
      onOpenHistory: noop,
      onOpenRecoveryOpt: noop,
      onOpenDigitalTwin: noop,
    })
  );
  assert.ok(resultsHtml.includes('Before-and-After Operational Comparison'));
  assert.ok(resultsHtml.includes('Save Current Simulation'));
  assert.ok(resultsHtml.includes('Restored Infrastructure Assets'));

  const historyHtml = renderToStaticMarkup(
    React.createElement(SimulationHistoryModule, {
      history: [
        {
          id: 'SIM-TEST1',
          timestamp: '2026-12-16T10:00:00.000Z',
          scenarioName: powerScenario.name,
          scenarioId: powerScenario.id,
          faultCount: powerScenario.faults.length,
          faultNodes: ['E-01'],
          avgAvailability: recoveredSim.metrics.avgAvailability,
          minAvailability: recoveredSim.metrics.minAvailability,
          totalServiceLoss: recoveredSim.metrics.totalServiceLoss,
          bestStrategy: 'CASCADE',
          cascadeAdvantagePct: opt.cascadeAdvantageVsFcfs,
          faults: powerScenario.faults,
          repairs,
          currentTick: 12,
        },
      ],
      liveSimulation: recoveredSim,
      optimization: opt,
      activeStrategy: 'CASCADE',
      onReopenSimulation: noop,
      onSaveCurrentRun: noop,
      savingRun: false,
      onStartNewSimulation: noop,
    })
  );
  assert.ok(historyHtml.includes('Reopen Saved Simulation'));
  assert.ok(historyHtml.includes('SIM-TEST1'));

  const methodologyHtml = renderToStaticMarkup(
    React.createElement(MethodologyEvalModule, {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      onReturnToOverview: noop,
    })
  );
  assert.ok(methodologyHtml.includes('Dependency Cascade Equations'));
  assert.ok(methodologyHtml.includes('Run Benchmark Evaluation'));
});

test('TASK 1 — Shared finite backup capacity prevents double counting across simultaneous utility deficits and depletes proportionally', () => {
  const makeSyntheticNode = (
    id: string,
    category: 'electricity' | 'water' | 'communication' | 'healthcare',
    backupCapacity = 0,
    backupDurationTicks = 0
  ) => ({
    ...nodes[0],
    id,
    code: id,
    name: id,
    category,
    capacity: 100,
    currentDemand: 50,
    baseHealth: 1,
    serviceLevel: 1,
    degradedThreshold: 0.85,
    criticalThreshold: 0.5,
    failureThreshold: 0.15,
    backupCapacity,
    backupDurationTicks,
    backupRemainingTicks: backupDurationTicks,
    bufferInertia: 0,
    roadAccessNodeId: undefined,
  });

  const synthNodes = [
    makeSyntheticNode('PWR', 'electricity'),
    makeSyntheticNode('WAT', 'water'),
    makeSyntheticNode('COM', 'communication'),
    makeSyntheticNode('HUB', 'healthcare', 0.6, 2),
  ];
  const synthEdges = [
    {
      id: 'SE-1',
      sourceId: 'PWR',
      targetId: 'HUB',
      dependencyType: 'power' as const,
      weight: 1.0,
      redundancyGroup: 'p',
      critical: true,
      description: 'p',
    },
    {
      id: 'SE-2',
      sourceId: 'WAT',
      targetId: 'HUB',
      dependencyType: 'water' as const,
      weight: 1.0,
      redundancyGroup: 'w',
      critical: true,
      description: 'w',
    },
    {
      id: 'SE-3',
      sourceId: 'COM',
      targetId: 'HUB',
      dependencyType: 'comms' as const,
      weight: 1.0,
      redundancyGroup: 'c',
      critical: false,
      description: 'c',
    },
  ];

  // 1. Simultaneous full outages on power + water + comms:
  // Shared 0.6 pool goes strictly to highest-priority power (0.6), leaving 0 for water (never 0.6 + 0.6!)
  const fullOutage = runCascadeSimulation(synthNodes, synthEdges, {
    horizonTicks: 3,
    faults: [
      { nodeId: 'PWR', severity: 1.0, startTick: 0, durationTicks: 0 },
      { nodeId: 'WAT', severity: 1.0, startTick: 0, durationTicks: 0 },
      { nodeId: 'COM', severity: 1.0, startTick: 0, durationTicks: 0 },
    ],
  });
  assert.equal(fullOutage.ticks[0].nodeStates['HUB'].powerSatisfaction, 0.6);
  assert.equal(fullOutage.ticks[0].nodeStates['HUB'].waterSatisfaction, 0);
  assert.equal(fullOutage.ticks[0].nodeStates['HUB'].backupRemaining, 1);
  assert.equal(fullOutage.ticks[1].nodeStates['HUB'].powerSatisfaction, 0.6);
  assert.equal(fullOutage.ticks[1].nodeStates['HUB'].waterSatisfaction, 0);
  assert.equal(fullOutage.ticks[1].nodeStates['HUB'].backupRemaining, 0);
  assert.equal(fullOutage.ticks[2].nodeStates['HUB'].powerSatisfaction, 0);
  assert.equal(fullOutage.ticks[2].nodeStates['HUB'].waterSatisfaction, 0);

  // 2. Partial power deficit (0.4) + water deficit (0.8):
  // Power takes 0.4 -> 1.0 satisfaction; remaining 0.2 of 0.6 pool goes to water -> 0.4 satisfaction
  const splitOutage = runCascadeSimulation(synthNodes, synthEdges, {
    horizonTicks: 2,
    faults: [
      { nodeId: 'PWR', severity: 0.4, startTick: 0, durationTicks: 0 },
      { nodeId: 'WAT', severity: 0.8, startTick: 0, durationTicks: 0 },
    ],
  });
  assert.equal(splitOutage.ticks[0].nodeStates['HUB'].powerSatisfaction, 1);
  assert.equal(splitOutage.ticks[0].nodeStates['HUB'].waterSatisfaction, 0.4);
  assert.equal(splitOutage.ticks[0].nodeStates['HUB'].backupRemaining, 1);

  // 3. Single-utility partial draw (0.3 deficit from 0.6 capacity) depletes only 0.5 tick per tick
  const partialSingle = runCascadeSimulation(synthNodes, synthEdges, {
    horizonTicks: 2,
    faults: [{ nodeId: 'PWR', severity: 0.3, startTick: 0, durationTicks: 0 }],
  });
  assert.equal(partialSingle.ticks[0].nodeStates['HUB'].powerSatisfaction, 1);
  assert.equal(partialSingle.ticks[0].nodeStates['HUB'].backupRemaining, 1.5);
  assert.equal(partialSingle.ticks[1].nodeStates['HUB'].backupRemaining, 1);
});

test('TASK 2 — Crew skill constraints enforce skill matching, multi-skill crews, parallel competition, and unscheduled explanations', () => {
  const zeroSkills = {
    electrical: 0,
    hydraulic: 0,
    civil: 0,
    telecom: 0,
    multi: 0,
  };

  // Case 1: Correctly skilled crew repairs matching electrical fault
  const case1 = optimizeRecoveryStrategies(
    nodes,
    edges,
    [{ nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 }],
    { ...DEFAULT_CONSTRAINTS, crewCount: 1, crewSkills: { ...zeroSkills, electrical: 1 } },
    16
  );
  for (const sid of ['FCFS', 'HDF', 'CASCADE'] as const) {
    assert.equal(case1.strategies[sid].tasks.length, 1);
    assert.equal(case1.strategies[sid].tasks[0].nodeId, 'E-01');
    assert.equal(case1.strategies[sid].tasks[0].requiredSkill, 'electrical');
    assert.equal(case1.strategies[sid].unscheduledTasks.length, 0);
  }

  // Case 2: Incorrectly skilled crew (electrical only) cannot repair hydraulic W-01
  const case2 = optimizeRecoveryStrategies(
    nodes,
    edges,
    [{ nodeId: 'W-01', severity: 0.95, startTick: 0, durationTicks: 0 }],
    { ...DEFAULT_CONSTRAINTS, crewCount: 1, crewSkills: { ...zeroSkills, electrical: 1 } },
    16
  );
  for (const sid of ['FCFS', 'HDF', 'CASCADE'] as const) {
    assert.equal(case2.strategies[sid].tasks.length, 0);
    assert.equal(case2.strategies[sid].unscheduledTasks.length, 1);
    assert.equal(case2.strategies[sid].unscheduledTasks[0].nodeId, 'W-01');
    assert.equal(case2.strategies[sid].unscheduledTasks[0].reason, 'NO_ELIGIBLE_CREW');
  }

  // Case 3: Multi-skilled crew repairs heterogeneous faults (both generalist 'multi' and dual-certified single crew)
  const case3Generalist = optimizeRecoveryStrategies(
    nodes,
    edges,
    [
      { nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'W-01', severity: 0.95, startTick: 0, durationTicks: 0 },
    ],
    { ...DEFAULT_CONSTRAINTS, crewCount: 1, crewSkills: { ...zeroSkills, multi: 1 } },
    20
  );
  assert.equal(case3Generalist.strategies.CASCADE.tasks.length, 2);
  assert.equal(case3Generalist.strategies.CASCADE.unscheduledTasks.length, 0);

  const case3DualCert = optimizeRecoveryStrategies(
    nodes,
    edges,
    [
      { nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'W-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'T-01', severity: 0.95, startTick: 0, durationTicks: 0 },
    ],
    {
      ...DEFAULT_CONSTRAINTS,
      crewCount: 1,
      crewSkills: { ...zeroSkills, electrical: 1, hydraulic: 1 },
      enforceRoadAccess: false,
    },
    20
  );
  assert.equal(case3DualCert.strategies.CASCADE.tasks.length, 2);
  assert.ok(case3DualCert.strategies.CASCADE.tasks.every((t) => t.crewIndex === 1));
  assert.equal(case3DualCert.strategies.CASCADE.unscheduledTasks.length, 1);
  assert.equal(case3DualCert.strategies.CASCADE.unscheduledTasks[0].nodeId, 'T-01');
  assert.equal(case3DualCert.strategies.CASCADE.unscheduledTasks[0].reason, 'NO_ELIGIBLE_CREW');

  // Case 4: Multiple tasks competing for heterogeneous crews (1 electrical + 1 hydraulic)
  const case4 = optimizeRecoveryStrategies(
    nodes,
    edges,
    [
      { nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'E-02', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'W-01', severity: 0.95, startTick: 0, durationTicks: 0 },
    ],
    {
      ...DEFAULT_CONSTRAINTS,
      crewCount: 2,
      crewSkills: { ...zeroSkills, electrical: 1, hydraulic: 1 },
      enforceRoadAccess: false,
    },
    24
  );
  for (const sid of ['FCFS', 'HDF', 'CASCADE'] as const) {
    const tasks = case4.strategies[sid].tasks;
    assert.equal(tasks.length, 3);
    const elecTasks = tasks
      .filter((t) => t.requiredSkill === 'electrical')
      .sort((a, b) => a.startTick - b.startTick);
    const hydTask = tasks.find((t) => t.requiredSkill === 'hydraulic')!;
    assert.equal(elecTasks.length, 2);
    // Hydraulic crew (different crewIndex) starts W-01 immediately in parallel, never taking electrical work
    assert.notEqual(hydTask.crewIndex, elecTasks[0].crewIndex);
    assert.equal(elecTasks[0].crewIndex, elecTasks[1].crewIndex);
    assert.ok(elecTasks[1].startTick >= elecTasks[0].endTick);
  }

  // Case 5: No eligible crew available produces explicit explanation
  const case5 = optimizeRecoveryStrategies(
    nodes,
    edges,
    [
      { nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 },
      { nodeId: 'T-01', severity: 0.95, startTick: 0, durationTicks: 0 },
    ],
    {
      ...DEFAULT_CONSTRAINTS,
      crewCount: 1,
      crewSkills: { ...zeroSkills, electrical: 1 },
    },
    20
  );
  assert.equal(case5.strategies.CASCADE.tasks.length, 1);
  assert.equal(case5.strategies.CASCADE.unscheduledTasks.length, 1);
  assert.equal(case5.strategies.CASCADE.unscheduledTasks[0].reason, 'NO_ELIGIBLE_CREW');
  assert.ok(
    case5.strategies.CASCADE.unscheduledTasks[0].explanation
      .toLowerCase()
      .includes('civil')
  );
});

test('TASK 3 — Portable generators boost live digital twin service, transition truthfully across ticks, and appear in DigitalTwinModule', () => {
  const faults = [{ nodeId: 'E-01', severity: 1.0, startTick: 0, durationTicks: 0 }];
  const opt = optimizeRecoveryStrategies(
    nodes,
    edges,
    faults,
    { ...DEFAULT_CONSTRAINTS, portableGenerators: 1 },
    16
  );
  const assignments = opt.strategies.CASCADE.generatorAssignments;
  assert.equal(assignments.length, 1);
  const targetId = assignments[0].nodeId;

  const withoutGen = runCascadeSimulation(nodes, edges, {
    horizonTicks: 16,
    faults,
  });
  const withGen = runCascadeSimulation(nodes, edges, {
    horizonTicks: 16,
    faults,
    portableGenerators: assignments.map((g) => ({
      nodeId: g.nodeId,
      startTick: g.tick,
      capacityBoost: g.capacityBoost,
      durationTicks: g.durationTicks,
    })),
  });

  // Real simulation effect on target node and city availability
  assert.ok(
    withGen.ticks[4].nodeStates[targetId].powerSatisfaction >
      withoutGen.ticks[4].nodeStates[targetId].powerSatisfaction
  );
  assert.ok(
    withGen.ticks[4].nodeStates[targetId].serviceLevel >
      withoutGen.ticks[4].nodeStates[targetId].serviceLevel
  );
  assert.ok(withGen.metrics.avgAvailability > withoutGen.metrics.avgAvailability);

  // Truthful lifecycle states: UNAVAILABLE -> ACTIVE -> NO_LONGER_REQUIRED -> UNAVAILABLE
  const e01Node = nodes.find((n) => n.id === 'E-01')!;
  const lifecycleGen = [
    { nodeId: 'H-01', startTick: 2, capacityBoost: 0.55, durationTicks: 10 },
  ];
  const lifecycleSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 16,
    faults,
    repairs: [{ nodeId: 'E-01', startTick: 4, endTick: 4 + e01Node.recoveryDuration }],
    portableGenerators: lifecycleGen,
  });

  assert.equal(lifecycleSim.ticks[1].generatorStates['H-01'].status, 'UNAVAILABLE');
  assert.equal(lifecycleSim.ticks[1].generatorStates['H-01'].boostApplied, 0);
  assert.equal(lifecycleSim.ticks[3].generatorStates['H-01'].status, 'ACTIVE');
  assert.ok(lifecycleSim.ticks[3].generatorStates['H-01'].boostApplied > 0);
  assert.equal(
    lifecycleSim.ticks[11].generatorStates['H-01'].status,
    'NO_LONGER_REQUIRED'
  );
  assert.equal(lifecycleSim.ticks[11].generatorStates['H-01'].boostApplied, 0);
  assert.equal(lifecycleSim.ticks[13].generatorStates['H-01'].status, 'UNAVAILABLE');

  // Physically failed asset under grid outage cannot take portable generator load (UNAVAILABLE)
  const failedTargetSim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 6,
    faults: [
      { nodeId: 'E-01', severity: 1.0, startTick: 0, durationTicks: 0 },
      { nodeId: 'E-02', severity: 1.0, startTick: 0, durationTicks: 0 },
    ],
    portableGenerators: [
      { nodeId: 'E-02', startTick: 0, capacityBoost: 0.55, durationTicks: 6 },
    ],
  });
  assert.equal(failedTargetSim.ticks[1].generatorStates['E-02'].status, 'UNAVAILABLE');
  assert.equal(failedTargetSim.ticks[1].generatorStates['E-02'].boostApplied, 0);

  // DigitalTwinModule displays active generator state at t=3 and NO_LONGER_REQUIRED at t=11
  const noop = () => {};
  const activeHtml = renderToStaticMarkup(
    React.createElement(DigitalTwinModule, {
      nodes,
      edges,
      simulation: lifecycleSim,
      scenarioLabel: 'Power Cascade',
      currentTick: 3,
      setCurrentTick: noop,
      isPlaying: false,
      onTogglePlay: noop,
      playbackSpeed: 1,
      onChangePlaybackSpeed: noop,
      selectedNodeId: 'H-01',
      onSelectNode: noop,
      faults,
      onTriggerFault: noop,
      onRestoreNode: noop,
      onResetScenario: noop,
      onSaveRun: noop,
      savingRun: false,
      history: [],
      repairingNodeIds: [],
      activeGeneratorNodeIds: ['H-01'],
      portableGenerators: lifecycleGen,
      generatorLimit: 1,
      onToggleGenerator: noop,
      criticalityScores: {},
    })
  );
  assert.ok(activeHtml.includes('H-01 (Active)'));
  assert.ok(activeHtml.includes('GEN'));

  const restoredHtml = renderToStaticMarkup(
    React.createElement(DigitalTwinModule, {
      nodes,
      edges,
      simulation: lifecycleSim,
      scenarioLabel: 'Power Cascade',
      currentTick: 11,
      setCurrentTick: noop,
      isPlaying: false,
      onTogglePlay: noop,
      playbackSpeed: 1,
      onChangePlaybackSpeed: noop,
      selectedNodeId: 'H-01',
      onSelectNode: noop,
      faults,
      onTriggerFault: noop,
      onRestoreNode: noop,
      onResetScenario: noop,
      onSaveRun: noop,
      savingRun: false,
      history: [],
      repairingNodeIds: [],
      activeGeneratorNodeIds: [],
      portableGenerators: lifecycleGen,
      generatorLimit: 1,
      onToggleGenerator: noop,
      criticalityScores: {},
    })
  );
  assert.ok(restoredHtml.includes('No longer required'));
});

test('LANDING ROUTING & SIDEBAR — Dedicated / and /workspace routes render Landing Page and Workspace with CASCADE logo linking home (and no extra LANDING PAGE sidebar option)', async () => {
  const { default: App, isWorkspaceLocation } = await import('../src/App.tsx');
  const { LandingIntro } = await import('../src/components/LandingIntro.tsx');

  // Route matching checks
  assert.equal(isWorkspaceLocation({ pathname: '/', hash: '' }), false);
  assert.equal(isWorkspaceLocation({ pathname: '/workspace', hash: '' }), true);
  assert.equal(isWorkspaceLocation({ pathname: '/workspace/twin', hash: '' }), true);
  assert.equal(isWorkspaceLocation({ pathname: '/', hash: '#/workspace' }), true);
  assert.equal(isWorkspaceLocation({ pathname: '/', hash: '#workspace' }), true);

  // SSR / root '/' renders the actual LandingPage
  const landingHtml = renderToStaticMarkup(React.createElement(App));
  assert.ok(landingHtml.includes('ENTER PLATFORM'));
  assert.ok(landingHtml.includes('NAVAPUR URBAN DIGITAL TWIN — ELEVATED ISOMETRIC OVERLAY'));

  // Branded 5-second intro component displays centered CASCADE + INFRASTRUCTURE INTELLIGENCE
  const introHtml = renderToStaticMarkup(
    React.createElement(LandingIntro, { onComplete: () => {} })
  );
  assert.ok(introHtml.includes('CASCADE'));
  assert.ok(introHtml.includes('INFRASTRUCTURE INTELLIGENCE'));
  assert.ok(!introHtml.includes('SYS.INIT'));

  // '/workspace' renders the workspace sidebar with CASCADE brand wordmark linking '/' above WORKSPACE and no extra LANDING PAGE sidebar button
  const prevWindow = (globalThis as Record<string, unknown>).window;
  try {
    (globalThis as Record<string, unknown>).window = {
      location: { pathname: '/workspace', hash: '' },
      sessionStorage: { getItem: () => '1', setItem: () => {} },
      localStorage: { getItem: () => null, setItem: () => {} },
      matchMedia: () => ({ matches: false }),
      addEventListener: () => {},
      removeEventListener: () => {},
      scrollTo: () => {},
    };
    const workspaceHtml = renderToStaticMarkup(React.createElement(App));
    assert.ok(!workspaceHtml.includes('>LANDING PAGE<'));
    assert.ok(workspaceHtml.includes('aria-label="Return to CASCADE Landing Page"'));
    assert.ok(workspaceHtml.includes('href="/"'));
    assert.ok(workspaceHtml.includes('WORKSPACE'));
    assert.ok(
      workspaceHtml.indexOf('href="/"') < workspaceHtml.indexOf('WORKSPACE')
    );
    const expectedOrder = [
      'Digital Twin',
      'City Overview',
      'Scenario Simulation',
      'Field Intelligence',
      'Recovery Optimisation',
      'Simulation Results',
      'Simulation History',
      'Methodology &amp; Evaluation',
    ];
    let prevPos = -1;
    for (const label of expectedOrder) {
      const pos = workspaceHtml.indexOf(label);
      assert.ok(pos !== -1, `Missing module ${label}`);
      assert.ok(
        pos > prevPos,
        `Sidebar item "${label}" appeared out of order (pos ${pos} <= prev ${prevPos})`
      );
      prevPos = pos;
    }
    // Digital Twin is the default active workspace experience on entry
    assert.ok(
      workspaceHtml.includes('City Digital Twin'),
      'Expected Digital Twin to be the default active workspace view'
    );
    for (const removedSidebarLabel of [
      'Failure Intelligence',
      'Resilience Lab',
    ]) {
      assert.ok(
        !workspaceHtml.includes(removedSidebarLabel),
        `Redundant sidebar item should be consolidated: ${removedSidebarLabel}`
      );
    }
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('LANDING FINAL SIMPLIFICATION — Keeps Navapur Digital Twin centerpiece, compact intro & 3 capabilities, small CTA & minimal footer only', async () => {
  const { LandingPage } = await import('../src/components/LandingPage.tsx');
  const html = renderToStaticMarkup(
    React.createElement(LandingPage, { onEnterPlatform: () => {} })
  );

  // Retained copy & controls
  for (const requiredPhrase of [
    'Platform',
    'Methodology',
    'About',
    'ENTER PLATFORM',
    'NAVAPUR URBAN DIGITAL TWIN — ELEVATED ISOMETRIC OVERLAY',
    'Understand the city. Anticipate the impact.',
    'CASCADE models the hidden dependencies connecting essential urban infrastructure, simulates cascading failures and helps decision-makers make better recovery decisions.',
    'INFRASTRUCTURE DEPENDENCIES',
    'CASCADING FAILURE SIMULATION',
    'INTELLIGENT RECOVERY',
    'See the city as one connected system.',
    'Infrastructure Intelligence',
    '© 2026 CASCADE',
    '/src/assets/images/hero_indian_city_twin_1797501057724.jpg',
  ]) {
    assert.ok(html.includes(requiredPhrase), `Missing phrase: ${requiredPhrase}`);
  }

  // Interactive digital twin panels & all 6 sectors intact
  for (const panelPhrase of [
    'PANEL 01 · CITY NETWORK',
    'PANEL 02 · ACTIVE SCENARIO',
    'PANEL 03 · SYSTEM CONDITION',
    'PANEL 04 · AFFECTED SECTORS',
    'Power',
    'Water',
    'Healthcare',
    'Transport',
    'Telecom',
    'Emergency',
  ]) {
    assert.ok(html.includes(panelPhrase), `Missing digital twin detail: ${panelPhrase}`);
  }

  // Removed extra sections must NOT appear on LandingPage
  for (const removedPhrase of [
    'A city is not a collection of independent assets.',
    'Test uncertainty before spending budget.',
    'Built for complex realities',
    'Failure is inevitable. Recovery is a decision.',
    'One failure can become a city-wide problem.',
    'Explore the Navapur digital twin.',
  ]) {
    assert.ok(
      !html.includes(removedPhrase),
      `Removed landing section phrase should not appear: ${removedPhrase}`
    );
  }
});

test('JUDGE-READY CONSOLIDATION & PAGE DEMOS — PageDemoBar controls, SSR safety, consolidated Scenario Simulation & Recovery & Results', async () => {
  const { PageDemoBar } = await import('../src/components/PageDemo.tsx');
  const { ScenarioSelectionModule } = await import('../src/components/ScenarioSelectionModule.tsx');
  const { RecoveryOptModule } = await import('../src/components/RecoveryOptModule.tsx');
  const { WORKFLOW_SCENARIOS } = await import('../src/engine/cityNetwork.ts');

  const noop = () => {};
  const beats = [
    {
      id: 'b1',
      title: 'Beat One',
      description: 'First demo beat using real metrics.',
      readout: '72.4% avail',
      highlightTarget: 'kpis',
    },
    {
      id: 'b2',
      title: 'Beat Two',
      description: 'Second demo beat.',
      highlightTarget: 'sectors',
    },
  ];

  // Active PageDemoBar renders interactive tooltip walkthrough (manual advance, no Pause auto-advance)
  const activeBarHtml = renderToStaticMarkup(
    React.createElement(PageDemoBar, {
      pageTitle: 'City Overview',
      purpose: 'Status walkthrough',
      beats,
      demo: {
        isActive: true,
        beatIndex: 0,
        activeBeat: beats[0],
        totalBeats: beats.length,
        hasPrevious: false,
        hasNext: true,
        reducedMotion: false,
        goToBeat: noop,
        prevBeat: noop,
        nextBeat: noop,
        skipDemo: noop,
        completeDemo: noop,
        replayDemo: noop,
        isHighlighted: () => false,
      },
    })
  );
  assert.ok(activeBarHtml.includes('City Overview'));
  assert.ok(activeBarHtml.includes('1 of 2'));
  assert.ok(activeBarHtml.includes('72.4% avail'));
  assert.ok(activeBarHtml.includes('Skip Demo'));
  assert.ok(activeBarHtml.includes('Next'));
  assert.ok(!activeBarHtml.includes('>Pause<'), 'Guided tour must not auto-advance or expose Pause');

  // Consolidated Scenario Simulation includes Cascading Consequences, Domino Propagation Timeline, Affected Infrastructure, and Structural Vulnerabilities
  const powerScenario = WORKFLOW_SCENARIOS[1];
  const vuln = discoverHiddenVulnerabilities(nodes, edges, 16);
  const scenarioHtml = renderToStaticMarkup(
    React.createElement(ScenarioSelectionModule, {
      nodes,
      edges,
      activeScenarioId: powerScenario.id,
      activeFaults: powerScenario.faults,
      hasUnsavedProgress: false,
      vulnerability: vuln,
      onLoadScenario: noop,
      onContinueToTwin: noop,
    })
  );
  assert.ok(scenarioHtml.includes('Scenario Simulation'));
  assert.ok(scenarioHtml.includes('Cascading Consequences'));
  assert.ok(scenarioHtml.includes('Domino Propagation Timeline'));
  assert.ok(scenarioHtml.includes('Affected Infrastructure'));
  assert.ok(scenarioHtml.includes('Structural Vulnerabilities'));
  assert.ok(scenarioHtml.includes('Page Guide'));

  // Consolidated Recovery Optimisation includes Recovery Outcomes, Before & After table, Restored Assets, and Monte Carlo Uncertainty Bounds
  const opt = optimizeRecoveryStrategies(
    nodes,
    edges,
    powerScenario.faults,
    DEFAULT_CONSTRAINTS,
    powerScenario.defaultHorizon
  );
  const cfs = runCounterfactualAnalysis(
    nodes,
    edges,
    powerScenario.faults,
    DEFAULT_CONSTRAINTS,
    powerScenario.defaultHorizon
  );
  const recoveryHtml = renderToStaticMarkup(
    React.createElement(RecoveryOptModule, {
      nodes,
      edges,
      scenarioLabel: powerScenario.name,
      faults: powerScenario.faults,
      constraints: DEFAULT_CONSTRAINTS,
      onChangeConstraints: noop,
      optimization: opt,
      counterfactuals: cfs,
      activeStrategy: 'CASCADE',
      onSelectStrategy: noop,
      onAddChallengeFault: noop,
      onRemoveFault: noop,
      onExecuteRecoveryPlan: noop,
    })
  );
  assert.ok(recoveryHtml.includes('Recovery Optimisation'));
  assert.ok(recoveryHtml.includes('Resilience Gain'));
  assert.ok(recoveryHtml.includes('Before &amp; After Operational Outcomes'));
  assert.ok(recoveryHtml.includes('Infrastructure Services Restored'));
  assert.ok(recoveryHtml.includes('Monte Carlo Uncertainty Bounds'));
  assert.ok(recoveryHtml.includes('Page Guide'));
});

test('3D Digital Twin masterplan maps all 24 real infrastructure nodes without overlap, preserves all 52 edges, and renders cleanly', () => {
  assert.equal(NAVAPUR_3D_PARCELS.length, nodes.length);
  assert.equal(NAVAPUR_3D_PARCELS.length, 24);

  // Every real node exists in PARCEL_BY_NODE_ID with matching category
  for (const node of nodes) {
    const parcel = PARCEL_BY_NODE_ID[node.id];
    assert.ok(parcel, `Missing 3D parcel for ${node.id}`);
    assert.equal(parcel.category, node.category);
  }

  // Zero overlapping building parcels
  const overlapCheck = verifyParcelNonOverlap(NAVAPUR_3D_PARCELS);
  assert.equal(
    overlapCheck.valid,
    true,
    `Overlapping 3D parcels detected: ${JSON.stringify(overlapCheck.overlaps)}`
  );

  // Every real dependency edge (all 52) resolves to two valid 3D parcels
  assert.equal(edges.length, 52);
  for (const edge of edges) {
    assert.ok(PARCEL_BY_NODE_ID[edge.sourceId], `Missing source parcel ${edge.sourceId}`);
    assert.ok(PARCEL_BY_NODE_ID[edge.targetId], `Missing target parcel ${edge.targetId}`);
  }

  // Deterministic contextual urban fabric & olive trees generated
  const blocks = generateContextualBlocks();
  const trees = generateTreeSpots();
  assert.ok(blocks.length >= 25, `Expected contextual urban blocks, got ${blocks.length}`);
  assert.ok(trees.length >= 20, `Expected olive trees, got ${trees.length}`);

  // SSR render of NavapurCity3D shows live asset/edge count, 3D/2D switch, and dependency controls
  const sim = runCascadeSimulation(nodes, edges, {
    horizonTicks: 8,
    faults: [{ nodeId: 'E-01', severity: 0.95, startTick: 0, durationTicks: 0 }],
    portableGenerators: [{ nodeId: 'H-01', startTick: 0, capacityBoost: 0.55, durationTicks: 8 }],
  });
  const snap = sim.ticks[3];
  const html3d = renderToStaticMarkup(
    React.createElement(NavapurCity3D, {
      nodes,
      edges,
      tickNodeStates: snap.nodeStates,
      tickEdgeStates: snap.edgeStates,
      selectedNodeId: 'H-01',
      onSelectNode: () => {},
      activeGeneratorNodeIds: ['H-01'],
      originFaultNodeIds: ['E-01'],
    })
  );
  assert.ok(html3d.includes('24 assets'));
  assert.ok(html3d.includes('52 edges'));
  assert.ok(html3d.includes('3D City'));
  assert.ok(html3d.includes('2D Schematic'));
  assert.ok(html3d.includes('All 52'));
  assert.ok(html3d.includes('GEN'));
});

test('Multilingual Field Intelligence covers all 22 Indian languages + English with automatic detection and clean SSR', () => {
  // 1. All 22 Scheduled Indian languages + English
  assert.equal(SUPPORTED_LANGUAGES.length, 23);
  assert.equal(ALL_23_LANGUAGE_BENCHMARK.length, 23);

  const expectedCodes = [
    'en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai',
    'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
  ];
  const actualCodes = SUPPORTED_LANGUAGES.map((l) => l.code);
  for (const code of expectedCodes) {
    assert.ok(actualCodes.includes(code as (typeof actualCodes)[number]), `Missing language ${code}`);
  }

  // 2. Automatic detection accurately identifies every native-script sample
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const lang of SUPPORTED_LANGUAGES) {
    assert.ok(nodeIds.has(lang.sampleExpectedNodeId), `Invalid expected node for ${lang.code}`);
    const det = detectReportLanguage(lang.sampleReport);
    assert.equal(
      det.code,
      lang.code,
      `Expected auto-detection of ${lang.code} (${lang.name}), got ${det.code} (${det.name}) for: ${lang.sampleReport}`
    );
    assert.equal(det.supported, true, `Expected ${lang.code} to be marked supported`);
    assert.ok(det.script.length > 0);
  }

  // 3. Mixed-language report is detected cleanly
  const mixed = detectReportLanguage(
    'North grid 220kV substation में transformer blast हो गया और बिजली बंद है'
  );
  assert.equal(mixed.supported, true);
  assert.equal(mixed.isMixedLanguage, true);
  assert.equal(mixed.code, 'hi');

  // 4. Unsupported script (Cyrillic) is flagged honestly without crashing
  const unsupported = detectReportLanguage('Станция водоснабжения остановилась полностью');
  assert.equal(unsupported.supported, false);
  assert.equal(unsupported.code, 'unknown');

  // 5. Semantic node profiles for Param 2 exist for all 24 city nodes
  for (const n of nodes) {
    const profile = buildParam2NodeProfileText(n);
    assert.ok(profile.includes(n.name) && profile.includes(n.code));
  }

  // 1b. Strictly 22 Scheduled Indian Languages (excluding English) in alphabetical order + English separately
  assert.equal(INDIAN_SCHEDULED_LANGUAGES.length, 22);
  assert.ok(
    !INDIAN_SCHEDULED_LANGUAGES.some((l) => l.code === 'en'),
    'English must not be counted among the 22 Scheduled Indian Languages'
  );
  assert.deepEqual(
    INDIAN_SCHEDULED_LANGUAGES.map((l) => l.name),
    [
      'Assamese', 'Bengali', 'Bodo', 'Dogri', 'Gujarati', 'Hindi', 'Kannada',
      'Kashmiri', 'Konkani', 'Maithili', 'Malayalam', 'Manipuri', 'Marathi',
      'Nepali', 'Odia', 'Punjabi', 'Sanskrit', 'Santali', 'Sindhi', 'Tamil',
      'Telugu', 'Urdu',
    ]
  );
  assert.equal(ENGLISH_TESTING_LANGUAGE.code, 'en');
  assert.equal(ENGLISH_TESTING_LANGUAGE.isScheduledIndianLanguage, false);

  // 6. FieldIntelModule renders SSR cleanly with grouped "22 Indian Languages + English" selector
  const html = renderToStaticMarkup(
    React.createElement(FieldIntelModule, {
      nodes,
      edges,
      faults: [],
      onInjectConfirmedFault: () => {},
    })
  );
  assert.ok(html.includes('Field Intelligence'));
  assert.ok(html.includes('22 Indian Languages + English'));
  assert.ok(html.includes('22 Scheduled Indian Languages (22)'));
  assert.ok(html.includes('Additional Testing Language (23rd)'));
  assert.ok(html.includes('Load English (23rd)'));
  assert.ok(html.includes('Top 3 Matched Infrastructure Candidates'));
  for (const lang of INDIAN_SCHEDULED_LANGUAGES) {
    assert.ok(
      html.includes(`${lang.name} (${lang.nativeName})`),
      `Selector missing ${lang.name} (${lang.nativeName})`
    );
  }
  assert.ok(html.includes('English (English)'));
});

test('GUIDED TOURS, WORKSPACE REORDERING & CITY IMPACT ANALYSIS — Tooltip step controls, direct vs indirect separation, executed vs projected recovery, timeline & empty state', async () => {
  const { buildCityImpactAnalysis } = await import('../src/engine/cityImpact.ts');
  const { PageDemoBar } = await import('../src/components/PageDemo.tsx');
  const { SimulationResultsModule } = await import('../src/components/SimulationResultsModule.tsx');
  const { MethodologyEvalModule } = await import('../src/components/MethodologyEvalModule.tsx');
  const { WORKFLOW_SCENARIOS } = await import('../src/engine/cityNetwork.ts');

  const noop = () => {};

  // 1. PageDemoBar renders Previous + Next on middle step and Finish on final step
  const threeBeats = [
    { id: 's1', title: 'Step One', description: 'First step.', highlightTarget: 'a' },
    { id: 's2', title: 'Step Two', description: 'Second step.', highlightTarget: 'b' },
    { id: 's3', title: 'Step Three', description: 'Third step.', highlightTarget: 'c' },
  ];
  const midHtml = renderToStaticMarkup(
    React.createElement(PageDemoBar, {
      pageTitle: 'Digital Twin',
      purpose: 'Guided tour',
      beats: threeBeats,
      demo: {
        isActive: true,
        beatIndex: 1,
        activeBeat: threeBeats[1],
        totalBeats: 3,
        hasPrevious: true,
        hasNext: true,
        reducedMotion: false,
        goToBeat: noop,
        prevBeat: noop,
        nextBeat: noop,
        skipDemo: noop,
        completeDemo: noop,
        replayDemo: noop,
        isHighlighted: () => false,
      },
    })
  );
  assert.ok(midHtml.includes('2 of 3'));
  assert.ok(midHtml.includes('Previous'));
  assert.ok(midHtml.includes('Next'));
  assert.ok(midHtml.includes('Skip Demo'));

  const lastHtml = renderToStaticMarkup(
    React.createElement(PageDemoBar, {
      pageTitle: 'Digital Twin',
      purpose: 'Guided tour',
      beats: threeBeats,
      demo: {
        isActive: true,
        beatIndex: 2,
        activeBeat: threeBeats[2],
        totalBeats: 3,
        hasPrevious: true,
        hasNext: false,
        reducedMotion: false,
        goToBeat: noop,
        prevBeat: noop,
        nextBeat: noop,
        skipDemo: noop,
        completeDemo: noop,
        replayDemo: noop,
        isHighlighted: () => false,
      },
    })
  );
  assert.ok(lastHtml.includes('3 of 3'));
  assert.ok(lastHtml.includes('Previous'));
  assert.ok(lastHtml.includes('Finish'));

  // 2. City Impact & Changes causal analysis on real Power Cascade scenario (E-01 fault)
  const powerScenario = WORKFLOW_SCENARIOS[1];
  const unmitigatedSim = runCascadeSimulation(nodes, edges, {
    scenarioId: powerScenario.id,
    scenarioName: powerScenario.name,
    horizonTicks: powerScenario.defaultHorizon,
    faults: powerScenario.faults,
    repairs: [],
    portableGenerators: [],
  });
  const opt = optimizeRecoveryStrategies(
    nodes,
    edges,
    powerScenario.faults,
    DEFAULT_CONSTRAINTS,
    powerScenario.defaultHorizon
  );

  // 2a. Unexecuted state -> RECOMMENDED_PLAN mode
  const projectedImpact = buildCityImpactAnalysis({
    nodes,
    edges,
    faults: powerScenario.faults,
    unmitigatedSim,
    liveSim: unmitigatedSim,
    manualRepairs: [],
    portableGenerators: [],
    optimization: opt,
    activeStrategy: 'CASCADE',
    scenarioName: powerScenario.name,
  });

  assert.equal(projectedImpact.hasIncident, true);
  assert.equal(projectedImpact.whatWasDone.interventionMode, 'RECOMMENDED_PLAN');
  assert.ok(projectedImpact.whatChanged.incidents.length >= 1);
  assert.equal(projectedImpact.whatChanged.incidents[0].nodeId, 'E-01');
  assert.ok(projectedImpact.whatHappenedNext.directImpacts.length >= 1);
  assert.ok(projectedImpact.whatElseChanged.indirectImpacts.length >= 1);

  // Strict separation: zero overlap between origin faults, direct 1-hop impacts, and indirect 2+ hop cascades
  const originIds = new Set(projectedImpact.whatChanged.incidents.map((i) => i.nodeId));
  const directIds = new Set(projectedImpact.whatHappenedNext.directImpacts.map((d) => d.nodeId));
  const indirectIds = new Set(projectedImpact.whatElseChanged.indirectImpacts.map((c) => c.nodeId));
  for (const id of directIds) {
    assert.ok(!originIds.has(id), `Direct impact ${id} must not overlap origin fault`);
  }
  for (const id of indirectIds) {
    assert.ok(!originIds.has(id), `Indirect cascade ${id} must not overlap origin fault`);
    assert.ok(!directIds.has(id), `Indirect cascade ${id} must not overlap direct 1-hop impact`);
  }
  // Every direct impact must actually be connected by a real edge from an origin fault
  const directNeighborSet = new Set(
    edges.filter((e) => originIds.has(e.sourceId)).map((e) => e.targetId)
  );
  for (const d of projectedImpact.whatHappenedNext.directImpacts) {
    assert.ok(
      directNeighborSet.has(d.nodeId),
      `Direct impact ${d.nodeId} is not a real 1-hop downstream neighbor of origin faults`
    );
  }

  // Chronological timeline includes key phases
  const phasesPresent = new Set(projectedImpact.chronologicalTimeline.map((e) => e.phase));
  assert.ok(phasesPresent.has('INITIAL_INCIDENT'));
  assert.ok(phasesPresent.has('DIRECT_IMPACT'));
  assert.ok(phasesPresent.has('SECONDARY_CASCADE'));
  assert.ok(phasesPresent.has('INTERVENTION') || phasesPresent.has('RECOVERY'));

  // 2b. Executed state with real repairs & portable generator -> EXECUTED mode & measurable gain
  const cascadeTasks = opt.strategies.CASCADE.tasks;
  const executedRepairs = cascadeTasks.map((task) => ({
    nodeId: task.nodeId,
    startTick: task.startTick,
    endTick: task.endTick,
    duration: task.duration,
  }));
  const deployedGenerators = [
    { nodeId: 'H-01', startTick: 1, capacityBoost: 0.55, durationTicks: 8 },
  ];
  const executedSim = runCascadeSimulation(nodes, edges, {
    scenarioId: powerScenario.id,
    scenarioName: powerScenario.name,
    horizonTicks: powerScenario.defaultHorizon,
    faults: powerScenario.faults,
    repairs: executedRepairs,
    portableGenerators: deployedGenerators,
  });
  const executedImpact = buildCityImpactAnalysis({
    nodes,
    edges,
    faults: powerScenario.faults,
    unmitigatedSim,
    liveSim: executedSim,
    manualRepairs: executedRepairs,
    portableGenerators: deployedGenerators,
    optimization: opt,
    activeStrategy: 'CASCADE',
    scenarioName: powerScenario.name,
  });

  assert.equal(executedImpact.whatWasDone.interventionMode, 'EXECUTED');
  assert.equal(executedImpact.whatWasDone.portableGeneratorsUsed.length, 1);
  assert.equal(executedImpact.whatWasDone.portableGeneratorsUsed[0].nodeId, 'H-01');
  assert.ok(
    executedImpact.beforeAfterComparison.afterRecovery.availabilityPct >=
      executedImpact.beforeAfterComparison.afterIncident.availabilityPct,
    'After-recovery availability must not regress below unmitigated incident state'
  );

  // 2c. Clean empty state when zero faults are active
  const nominalSim = runCascadeSimulation(nodes, edges, {
    scenarioId: 'nominal',
    scenarioName: 'Normal Operations',
    horizonTicks: 10,
    faults: [],
    repairs: [],
    portableGenerators: [],
  });
  const nominalOpt = optimizeRecoveryStrategies(
    nodes,
    edges,
    [],
    DEFAULT_CONSTRAINTS,
    10
  );
  const emptyImpact = buildCityImpactAnalysis({
    nodes,
    edges,
    faults: [],
    unmitigatedSim: nominalSim,
    liveSim: nominalSim,
    manualRepairs: [],
    portableGenerators: [],
    optimization: nominalOpt,
    activeStrategy: 'CASCADE',
    scenarioName: 'Normal Operations',
  });
  assert.equal(emptyImpact.hasIncident, false);
  assert.equal(emptyImpact.whatChanged.incidents.length, 0);
  assert.equal(emptyImpact.chronologicalTimeline.length, 0);

  // 3. SimulationResultsModule renders City Impact & Changes + A-E narrative + Before-and-After + Timeline + Page Guide
  const resultsHtml = renderToStaticMarkup(
    React.createElement(SimulationResultsModule, {
      nodes,
      edges,
      scenarioLabel: powerScenario.name,
      faults: powerScenario.faults,
      constraints: DEFAULT_CONSTRAINTS,
      unmitigatedSim,
      liveSim: executedSim,
      manualRepairs: executedRepairs,
      portableGenerators: deployedGenerators,
      optimization: opt,
      activeStrategy: 'CASCADE',
      onSaveRun: noop,
      savingRun: false,
      onOpenHistory: noop,
      onOpenRecoveryOpt: noop,
      onOpenDigitalTwin: noop,
      onOpenScenarios: noop,
    })
  );
  for (const required of [
    'Simulation Results',
    'City Impact &amp; Changes',
    'Before-and-After City Comparison',
    'What changed?',
    'What happened next?',
    'What else changed because of it?',
    'What was done to fix it?',
    'Chronological Event Timeline',
    'Page Guide',
  ]) {
    assert.ok(resultsHtml.includes(required), `SimulationResultsModule missing "${required}"`);
  }

  // 4. MethodologyEvalModule includes its own independent Page Guide
  const methodologyHtml = renderToStaticMarkup(
    React.createElement(MethodologyEvalModule, {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      onReturnToOverview: noop,
    })
  );
  assert.ok(methodologyHtml.includes('Methodology &amp; Evaluation'));
  assert.ok(methodologyHtml.includes('Page Guide'));
});

test('PARAM 2 MULTILINGUAL AUDIT — Corpus covers all 23 languages x 7 concepts, saved live audit report is complete, and Phase 5 dashboard renders cleanly', async () => {
  const {
    AUDIT_CONCEPTS,
    AUDIT_LANGUAGE_CORPUS,
    readSavedAuditReport,
  } = await import('../server/multilingualAudit.ts');
  const { Param2AuditDashboard } = await import(
    '../src/components/Param2AuditDashboard.tsx'
  );

  // 1. Exact 23 languages x 7 consistent infrastructure concepts
  assert.equal(AUDIT_LANGUAGE_CORPUS.length, 23);
  assert.equal(AUDIT_CONCEPTS.length, 7);
  for (const spec of AUDIT_LANGUAGE_CORPUS) {
    for (const concept of AUDIT_CONCEPTS) {
      assert.ok(
        spec.reports[concept.id] && spec.reports[concept.id].trim().length >= 15,
        `Missing native-script report for ${spec.name} / ${concept.id}`
      );
    }
  }

  // 2. Saved live audit report exists with authentic measured 2048d live data
  const saved = readSavedAuditReport();
  assert.ok(saved !== null, 'Expected persisted data/param2-multilingual-audit.json');
  assert.equal(saved.overall.totalLanguagesTested, 23);
  assert.equal(saved.languages.length, 23);
  assert.equal(saved.nodeEmbeddingDimensions, 2048);
  assert.equal(saved.overall.liveApiAcceptedCount, 23);
  assert.equal(saved.overall.totalConceptQueries, 161);

  // Every Phase 1 live acceptance record has 2048d finite non-zero vector from param2_live
  for (const row of saved.languages) {
    assert.equal(row.phase1.provider, 'param2_live');
    assert.equal(row.phase1.httpStatus, 200);
    assert.equal(row.phase1.dimensions, 2048);
    assert.equal(row.phase1.allFinite, true);
    assert.equal(row.phase1.nonZeroNorm, true);
    assert.equal(row.phase2And3.concepts.length, 7);
  }

  // 3. Phase 5 dashboard renders Sections A, B, C and cross-language spotlight cleanly
  const dashHtml = renderToStaticMarkup(
    React.createElement(Param2AuditDashboard, { initialReport: saved })
  );
  for (const required of [
    'BharatGen Param 2 — 23-Language Live Compatibility Audit',
    'A. Overall Measured Results',
    'Phase 3 Cross-Language Spotlight',
    'Gujarati → English',
    'Hindi → English',
    'Tamil → English',
    'B. Language-by-Language Audit Table (23 Languages)',
    'C. Final Compatibility Summary',
    'param2_live',
    '2048',
  ]) {
    assert.ok(dashHtml.includes(required), `Param2AuditDashboard missing "${required}"`);
  }
});

test('PARAM 2 DIAGNOSTIC ERROR HANDLING — Distinguishes backend unavailable, auth failure, expired access, timeout, HTTP 4xx/5xx, invalid embedding response, and semantic matching failures', async () => {
  const { classifyParam2HttpError } = await import('../server/param2Adapter.ts');
  const { formatFieldApiError, readFieldApiResponse } = await import(
    '../src/engine/fieldIntelligence.ts'
  );

  assert.equal(classifyParam2HttpError(401, 'Invalid API key'), 'auth_failed');
  assert.equal(classifyParam2HttpError(401, 'API key expired'), 'access_expired');
  assert.equal(classifyParam2HttpError(403, 'Access window ended'), 'access_expired');
  assert.equal(classifyParam2HttpError(410, 'Endpoint retired'), 'access_expired');
  assert.equal(classifyParam2HttpError(504, 'Gateway timeout'), 'timeout');
  assert.equal(classifyParam2HttpError(422, 'Bad input'), 'http_4xx');
  assert.equal(classifyParam2HttpError(502, 'Bad gateway'), 'http_5xx');

  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      caughtError: new TypeError('Failed to fetch'),
    }),
    /Backend unavailable/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 401,
      errorCode: 'auth_failed',
    }),
    /Param 2 authentication failure/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 403,
      errorCode: 'access_expired',
    }),
    /Param 2 API access expired or unavailable/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 504,
      errorCode: 'timeout',
    }),
    /API timeout/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 400,
      errorCode: 'http_4xx',
    }),
    /HTTP 400 client error/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 500,
      errorCode: 'http_5xx',
    }),
    /HTTP 500 server error/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 502,
      errorCode: 'invalid_response',
    }),
    /Invalid embedding response/
  );
  assert.match(
    formatFieldApiError({
      endpoint: '/api/field/analyze',
      status: 500,
      errorCode: 'semantic_matching_failed',
    }),
    /Semantic matching failure/
  );

  // Non-JSON 502 gateway page must NOT be reported as a generic network error
  const htmlBadGateway = new Response('<html><body>502 Bad Gateway</body></html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  });
  const parsed502 = await readFieldApiResponse(htmlBadGateway, '/api/field/analyze');
  assert.equal(parsed502.ok, false);
  if (!parsed502.ok) {
    assert.match(parsed502.errorMessage, /Backend unavailable \(HTTP 502\)/);
  }

  // Semantic matching vector validation throws a descriptive error instead of TypeError
  assert.throws(
    () => rankCandidateNodesFromVectors([0.5, 0.5], [], nodes, new Map()),
    /Semantic matching failed: missing reference embedding vector/
  );
});

test('VERCEL SERVERLESS ADAPTER — Handles /api/* routes, vercel.json rewrite paths, JSON errors, and ephemeral store safely', async () => {
  const http = await import('node:http');
  const { default: vercelHandler } = await import('../api/index.ts');

  const server = http.createServer((req, res) => {
    void vercelHandler(req, res);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    // 1. Rewritten /api/health via vercel.json (?__api_path=health)
    const healthRes = await fetch(`${base}/api/index?__api_path=health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; service: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, 'cascade-v2');

    // 2. Direct /api/param2/status returns structured JSON
    const statusRes = await fetch(`${base}/api/param2/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      configured: boolean;
      status: string;
    };
    assert.equal(typeof statusJson.configured, 'boolean');
    assert.ok(['ready', 'degraded', 'pending_configuration'].includes(statusJson.status));

    // 3. Rewritten POST /api/field/analyze reaches backend and returns structured JSON
    const analyzeRes = await fetch(`${base}/api/index?__api_path=field/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportText: 'Water pumping station near civil hospital lost power.',
        previewOnly: true,
      }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzeJson = (await analyzeRes.json()) as {
      record?: { candidates: Array<{ nodeId: string }>; provider: string };
    };
    assert.ok(analyzeJson.record);
    assert.ok(analyzeJson.record.candidates.length >= 3);

    // 4. Rewritten POST /api/field/evaluate reaches backend
    const evalRes = await fetch(`${base}/api/index?__api_path=field/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'core' }),
    });
    assert.equal(evalRes.status, 200);
    const evalJson = (await evalRes.json()) as {
      summary?: { totalSamples: number };
    };
    assert.equal(evalJson.summary?.totalSamples, 18);

    // 5. Rewritten GET /api/field/audit returns persisted 23-language report
    const auditRes = await fetch(`${base}/api/index?__api_path=field/audit`);
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      report?: { overall?: { totalLanguagesTested: number } } | null;
    };
    assert.equal(auditJson.report?.overall?.totalLanguagesTested, 23);

    // 6. Unknown /api/* route returns structured JSON 404 (never SPA HTML)
    const missingRes = await fetch(`${base}/api/index?__api_path=does-not-exist`);
    assert.equal(missingRes.status, 404);
    const missingJson = (await missingRes.json()) as { error?: string; errorCode?: string };
    assert.equal(missingJson.errorCode, 'http_4xx');
    assert.match(missingJson.error ?? '', /API route not found/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});







