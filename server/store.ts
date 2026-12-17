import fs from 'fs';
import path from 'path';
import type { GeneratorPlacement } from '../src/engine/simulator.ts';
import type {
  FaultInjection,
  FieldIncidentRecord,
  GeneratorTickState,
  RecoveryStrategyId,
  ResilienceExperimentConfig,
  ResilienceExperimentOutcome,
  ResourceConstraints,
} from '../src/engine/types.ts';

export interface SimulationHistoryEntry {
  id: string;
  timestamp: string;
  scenarioName: string;
  scenarioId?: string;
  faultCount: number;
  faultNodes: string[];
  avgAvailability: number;
  minAvailability: number;
  totalServiceLoss: number;
  bestStrategy: string;
  cascadeAdvantagePct: number;
  faults?: FaultInjection[];
  repairs?: Array<{ nodeId: string; startTick: number; endTick: number }>;
  portableGenerators?: GeneratorPlacement[];
  generatorStatusSummary?: GeneratorTickState[];
  horizonTicks?: number;
  currentTick?: number;
  activeStrategy?: RecoveryStrategyId;
  constraints?: ResourceConstraints;
  selectedNodeId?: string;
  restoredNodesCount?: number;
  totalRepairCost?: number;
  totalRecoveryTime?: number;
  unmetDemandPct?: number;
}

export interface SavedExperimentRecord {
  config: ResilienceExperimentConfig;
  outcome: ResilienceExperimentOutcome;
  savedAt: string;
}

export interface CascadePersistentStore {
  simulationHistory: SimulationHistoryEntry[];
  incidents: FieldIncidentRecord[];
  experiments: SavedExperimentRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'cascade-store.json');

const DEFAULT_STORE: CascadePersistentStore = {
  simulationHistory: [],
  incidents: [],
  experiments: [],
};

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf-8');
  }
}

export function readStore(): CascadePersistentStore {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CascadePersistentStore>;
    return {
      simulationHistory: Array.isArray(parsed.simulationHistory)
        ? parsed.simulationHistory
        : [],
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
      experiments: Array.isArray(parsed.experiments) ? parsed.experiments : [],
    };
  } catch {
    return { ...DEFAULT_STORE };
  }
}

export function writeStore(store: CascadePersistentStore): void {
  ensureStoreFile();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}
