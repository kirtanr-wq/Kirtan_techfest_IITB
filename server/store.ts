import fs from 'fs';
import os from 'os';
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

export interface StorePersistenceInfo {
  mode: 'local_file' | 'ephemeral_tmp' | 'in_memory';
  durable: boolean;
  notice: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BUNDLED_STORE_PATH = path.resolve(DATA_DIR, 'cascade-store.json');
const TMP_STORE_PATH = path.resolve(os.tmpdir(), 'cascade-store.json');

const DEFAULT_STORE: CascadePersistentStore = {
  simulationHistory: [],
  incidents: [],
  experiments: [],
};

function cloneStore(store: Partial<CascadePersistentStore>): CascadePersistentStore {
  return {
    simulationHistory: Array.isArray(store.simulationHistory)
      ? [...store.simulationHistory]
      : [],
    incidents: Array.isArray(store.incidents) ? [...store.incidents] : [],
    experiments: Array.isArray(store.experiments) ? [...store.experiments] : [],
  };
}

let inMemoryStore: CascadePersistentStore | null = null;
let detectedMode: StorePersistenceInfo['mode'] | null = null;

function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function readJsonStoreFile(filePath: string): CascadePersistentStore | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CascadePersistentStore>;
    return cloneStore(parsed);
  } catch {
    return null;
  }
}

function tryWriteJsonStoreFile(
  filePath: string,
  store: CascadePersistentStore
): boolean {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}

export function getStorePersistenceInfo(): StorePersistenceInfo {
  if (!detectedMode) {
    readStore();
  }
  if (detectedMode === 'local_file') {
    return {
      mode: 'local_file',
      durable: true,
      notice: 'Persisting incidents, history, and experiments to data/cascade-store.json.',
    };
  }
  if (detectedMode === 'ephemeral_tmp') {
    return {
      mode: 'ephemeral_tmp',
      durable: false,
      notice:
        'Serverless runtime detected: using ephemeral /tmp JSON store (data resets across cold starts or separate serverless instances).',
    };
  }
  return {
    mode: 'in_memory',
    durable: false,
    notice:
      'Filesystem is read-only: using in-memory ephemeral store (data resets across cold starts).',
  };
}

export function readStore(): CascadePersistentStore {
  if (!isServerlessRuntime()) {
    const local = readJsonStoreFile(BUNDLED_STORE_PATH);
    if (local) {
      detectedMode = 'local_file';
      inMemoryStore = local;
      return cloneStore(local);
    }
    if (tryWriteJsonStoreFile(BUNDLED_STORE_PATH, DEFAULT_STORE)) {
      detectedMode = 'local_file';
      inMemoryStore = cloneStore(DEFAULT_STORE);
      return cloneStore(DEFAULT_STORE);
    }
  }

  // Serverless or read-only cwd: check /tmp first, then seed from bundled data/cascade-store.json
  const tmpStore = readJsonStoreFile(TMP_STORE_PATH);
  if (tmpStore) {
    detectedMode = 'ephemeral_tmp';
    inMemoryStore = tmpStore;
    return cloneStore(tmpStore);
  }

  if (inMemoryStore) {
    if (!detectedMode) detectedMode = 'in_memory';
    return cloneStore(inMemoryStore);
  }

  const seed = readJsonStoreFile(BUNDLED_STORE_PATH) ?? cloneStore(DEFAULT_STORE);
  if (tryWriteJsonStoreFile(TMP_STORE_PATH, seed)) {
    detectedMode = 'ephemeral_tmp';
  } else {
    detectedMode = 'in_memory';
  }
  inMemoryStore = seed;
  return cloneStore(seed);
}

export function writeStore(store: CascadePersistentStore): void {
  const snapshot = cloneStore(store);
  inMemoryStore = snapshot;

  if (!isServerlessRuntime() && tryWriteJsonStoreFile(BUNDLED_STORE_PATH, snapshot)) {
    detectedMode = 'local_file';
    return;
  }

  if (tryWriteJsonStoreFile(TMP_STORE_PATH, snapshot)) {
    detectedMode = 'ephemeral_tmp';
    return;
  }

  detectedMode = 'in_memory';
  console.warn(
    '[store] Filesystem store is read-only; keeping data in ephemeral memory for this instance.'
  );
}
