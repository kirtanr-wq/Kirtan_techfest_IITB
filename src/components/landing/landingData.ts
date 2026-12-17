import {
  DEMO_SCENARIOS,
  createInitialCityEdges,
  createInitialCityNodes,
} from '../../engine/cityNetwork.ts';
import { runCascadeSimulation } from '../../engine/simulator.ts';
import type {
  InfraCategory,
  InfraEdge,
  InfraNode,
  SimulationResult,
} from '../../engine/types.ts';

export interface LandingEngineSnapshot {
  nodes: InfraNode[];
  edges: InfraEdge[];
  powerCascadeSim: SimulationResult;
}

let cachedSnapshot: LandingEngineSnapshot | null = null;

export function getLandingEngineSnapshot(): LandingEngineSnapshot {
  if (cachedSnapshot) return cachedSnapshot;

  const nodes = createInitialCityNodes();
  const edges = createInitialCityEdges();

  const powerScenario = DEMO_SCENARIOS[0];
  const powerCascadeSim = runCascadeSimulation(nodes, edges, {
    scenarioId: powerScenario.id,
    scenarioName: powerScenario.name,
    horizonTicks: 12,
    faults: powerScenario.faults,
  });

  cachedSnapshot = {
    nodes,
    edges,
    powerCascadeSim,
  };

  return cachedSnapshot;
}

export function computeSectorAvailability(
  nodes: InfraNode[],
  nodeStates: SimulationResult['ticks'][number]['nodeStates']
): Record<InfraCategory, number> {
  const categories: InfraCategory[] = [
    'electricity',
    'water',
    'healthcare',
    'transport',
    'communication',
    'emergency',
  ];
  const result = {} as Record<InfraCategory, number>;

  for (const cat of categories) {
    const group = nodes.filter((n) => n.category === cat);
    const totalWeight = group.reduce((sum, n) => sum + n.populationWeight, 0);
    if (totalWeight <= 0) {
      result[cat] = 100;
      continue;
    }
    const weighted = group.reduce(
      (sum, n) =>
        sum + (nodeStates[n.id]?.serviceLevel ?? 1) * n.populationWeight,
      0
    );
    result[cat] = Number(((weighted / totalWeight) * 100).toFixed(1));
  }

  return result;
}
