import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cpu,
  FlaskConical,
  History,
  Languages,
  Layers,
  LayoutDashboard,
  Network,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { SimulationHistoryEntry } from '../server/store.ts';
import {
  DigitalTwinModule,
  type PlaybackSpeed,
} from './components/DigitalTwinModule.tsx';
import { FailureIntelModule } from './components/FailureIntelModule.tsx';
import { FieldIntelModule } from './components/FieldIntelModule.tsx';
import { LandingIntro } from './components/LandingIntro.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { MethodologyEvalModule } from './components/MethodologyEvalModule.tsx';
import { OverviewDashboardModule } from './components/OverviewDashboardModule.tsx';
import { RecoveryOptModule } from './components/RecoveryOptModule.tsx';
import { ResilienceLabModule } from './components/ResilienceLabModule.tsx';
import { ScenarioSelectionModule } from './components/ScenarioSelectionModule.tsx';
import { SimulationHistoryModule } from './components/SimulationHistoryModule.tsx';
import { SimulationResultsModule } from './components/SimulationResultsModule.tsx';
import {
  ConfirmActionModal,
  WorkflowStepper,
  type ConfirmActionConfig,
  type ModuleTab,
  type WorkflowStageDef,
  type WorkflowStageNumber,
} from './components/WorkflowChrome.tsx';
import {
  DEFAULT_CONSTRAINTS,
  WORKFLOW_SCENARIOS,
  createInitialCityEdges,
  createInitialCityNodes,
  findScenarioById,
} from './engine/cityNetwork.ts';
import { runCounterfactualAnalysis } from './engine/counterfactual.ts';
import { optimizeRecoveryStrategies } from './engine/optimizer.ts';
import {
  runCascadeSimulation,
  type GeneratorPlacement,
  type RepairActionSchedule,
} from './engine/simulator.ts';
import type {
  FaultInjection,
  RecoveryStrategyId,
  ResourceConstraints,
} from './engine/types.ts';
import { discoverHiddenVulnerabilities } from './engine/vulnerability.ts';

interface NavSectionGroup {
  section: string;
  items: Array<{
    id: ModuleTab;
    label: string;
    subtitle: string;
  }>;
}

const NAV_GROUPS: NavSectionGroup[] = [
  {
    section: 'WORKSPACE',
    items: [
      { id: 'overview', label: 'Overview Dashboard', subtitle: '01 · Live baseline & entry' },
      { id: 'scenarios', label: 'Scenario Selection', subtitle: '02 · Choose & load fault set' },
      { id: 'twin', label: 'City Digital Twin', subtitle: '03/05/06 · Graph & playback' },
    ],
  },
  {
    section: 'ANALYSIS',
    items: [
      { id: 'failure', label: 'Failure Intelligence', subtitle: '04 · Clusters & dominoes' },
      { id: 'lab', label: 'Resilience Lab', subtitle: 'Monte Carlo & designs' },
      { id: 'field', label: 'Field Intelligence', subtitle: 'EN / HI / GU Param 2' },
    ],
  },
  {
    section: 'RESPONSE',
    items: [
      { id: 'recovery', label: 'Recovery Optimisation', subtitle: '07 · Crew dispatch plan' },
      { id: 'results', label: 'Simulation Results', subtitle: '08 · Before/after impact' },
    ],
  },
  {
    section: 'RECORDS',
    items: [
      { id: 'history', label: 'Simulation History', subtitle: 'Saved runs & logs' },
      { id: 'methodology', label: 'Methodology & Evaluation', subtitle: 'Equations & benchmark' },
    ],
  },
];

const ALL_MODULE_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const PERSIST_STORAGE_KEY = 'cascade_twin_state_v1';

interface PersistedAppState {
  activeTab: ModuleTab;
  activeWorkflowStage: WorkflowStageNumber;
  scenarioId: string;
  faults: FaultInjection[];
  horizonTicks: number;
  constraints: ResourceConstraints;
  activeStrategy: RecoveryStrategyId;
  selectedNodeId: string;
  currentTick: number;
  manualRepairs: RepairActionSchedule[];
  portableGenerators: GeneratorPlacement[];
}

function loadPersistedState(): Partial<PersistedAppState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PERSIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const validTabs: ModuleTab[] = [
      'overview',
      'scenarios',
      'twin',
      'failure',
      'lab',
      'field',
      'recovery',
      'results',
      'history',
      'methodology',
    ];
    return {
      activeTab: validTabs.includes(parsed.activeTab as ModuleTab)
        ? parsed.activeTab
        : undefined,
      activeWorkflowStage:
        typeof parsed.activeWorkflowStage === 'number' &&
        parsed.activeWorkflowStage >= 1 &&
        parsed.activeWorkflowStage <= 8
          ? (parsed.activeWorkflowStage as WorkflowStageNumber)
          : undefined,
      scenarioId:
        typeof parsed.scenarioId === 'string' ? parsed.scenarioId : undefined,
      faults: Array.isArray(parsed.faults) ? parsed.faults : undefined,
      horizonTicks:
        typeof parsed.horizonTicks === 'number' && parsed.horizonTicks >= 4
          ? parsed.horizonTicks
          : undefined,
      constraints:
        parsed.constraints && typeof parsed.constraints === 'object'
          ? { ...DEFAULT_CONSTRAINTS, ...parsed.constraints }
          : undefined,
      activeStrategy:
        parsed.activeStrategy === 'FCFS' ||
        parsed.activeStrategy === 'HDF' ||
        parsed.activeStrategy === 'CASCADE'
          ? parsed.activeStrategy
          : undefined,
      selectedNodeId:
        typeof parsed.selectedNodeId === 'string'
          ? parsed.selectedNodeId
          : undefined,
      currentTick:
        typeof parsed.currentTick === 'number' && parsed.currentTick >= 0
          ? parsed.currentTick
          : undefined,
      manualRepairs: Array.isArray(parsed.manualRepairs)
        ? parsed.manualRepairs
        : undefined,
      portableGenerators: Array.isArray(parsed.portableGenerators)
        ? parsed.portableGenerators.filter(
            (g) =>
              g &&
              typeof g.nodeId === 'string' &&
              typeof g.startTick === 'number' &&
              typeof g.capacityBoost === 'number' &&
              typeof g.durationTicks === 'number'
          )
        : undefined,
    };
  } catch {
    return {};
  }
}

function NavIcon({ id }: { id: ModuleTab }) {
  const cls = 'h-4 w-4 shrink-0';
  switch (id) {
    case 'overview':
      return <LayoutDashboard className={cls} />;
    case 'scenarios':
      return <Layers className={cls} />;
    case 'twin':
      return <Network className={cls} />;
    case 'failure':
      return <ShieldAlert className={cls} />;
    case 'lab':
      return <FlaskConical className={cls} />;
    case 'field':
      return <Languages className={cls} />;
    case 'recovery':
      return <Cpu className={cls} />;
    case 'results':
      return <BarChart3 className={cls} />;
    case 'history':
      return <History className={cls} />;
    case 'methodology':
      return <BookOpen className={cls} />;
  }
}

function stageForTab(
  tab: ModuleTab,
  currentTwinStage: WorkflowStageNumber
): WorkflowStageNumber {
  switch (tab) {
    case 'overview':
      return 1;
    case 'scenarios':
      return 2;
    case 'twin':
      return currentTwinStage === 5 || currentTwinStage === 6 ? currentTwinStage : 3;
    case 'failure':
      return 4;
    case 'recovery':
      return 7;
    case 'results':
      return 8;
    default:
      return currentTwinStage;
  }
}

const INTRO_SEEN_KEY = 'cascade_intro_seen_v1';

export function isWorkspaceLocation(
  loc: { pathname: string; hash: string } | undefined =
    typeof window !== 'undefined' ? window.location : undefined
): boolean {
  if (!loc) return false;
  const p = loc.pathname;
  const h = loc.hash;
  return (
    p === '/workspace' ||
    p.startsWith('/workspace/') ||
    h.startsWith('#/workspace') ||
    h.startsWith('#workspace')
  );
}

function shouldShowIntroInitially(): boolean {
  if (typeof window === 'undefined') return false;
  if (isWorkspaceLocation()) return false;
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}

export default function App() {
  const baseNodes = useMemo(() => createInitialCityNodes(), []);
  const baseEdges = useMemo(() => createInitialCityEdges(), []);
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [showLanding, setShowLanding] = useState<boolean>(() => !isWorkspaceLocation());
  const [showIntro, setShowIntro] = useState<boolean>(() => shouldShowIntroInitially());
  const [introRunId, setIntroRunId] = useState<number>(0);
  const returnTimerRef = useRef<number | null>(null);

  const defaultPreset = WORKFLOW_SCENARIOS[1]; // Power Cascade

  const [activeTab, setActiveTab] = useState<ModuleTab>(
    initialPersisted.activeTab ?? 'overview'
  );
  const [activeWorkflowStage, setActiveWorkflowStage] =
    useState<WorkflowStageNumber>(initialPersisted.activeWorkflowStage ?? 1);
  const [visitedModules, setVisitedModules] = useState<Set<ModuleTab>>(
    () => new Set([initialPersisted.activeTab ?? 'overview'])
  );

  const [scenarioId, setScenarioId] = useState<string>(
    initialPersisted.scenarioId ?? defaultPreset.id
  );
  const [faults, setFaults] = useState<FaultInjection[]>(
    initialPersisted.faults ?? defaultPreset.faults
  );
  const [horizonTicks, setHorizonTicks] = useState<number>(
    initialPersisted.horizonTicks ?? defaultPreset.defaultHorizon
  );
  const [constraints, setConstraints] = useState<ResourceConstraints>(
    initialPersisted.constraints ?? DEFAULT_CONSTRAINTS
  );
  const [activeStrategy, setActiveStrategy] = useState<RecoveryStrategyId>(
    initialPersisted.activeStrategy ?? 'CASCADE'
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    initialPersisted.selectedNodeId ?? 'E-01'
  );
  const [currentTick, setCurrentTick] = useState<number>(
    initialPersisted.currentTick ?? 6
  );
  const [manualRepairs, setManualRepairs] = useState<RepairActionSchedule[]>(
    initialPersisted.manualRepairs ?? []
  );
  const [activeGenerators, setActiveGenerators] = useState<GeneratorPlacement[]>(
    initialPersisted.portableGenerators ?? []
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [history, setHistory] = useState<SimulationHistoryEntry[]>([]);
  const [savingRun, setSavingRun] = useState<boolean>(false);

  const [confirmModal, setConfirmModal] = useState<ConfirmActionConfig | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<{
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);

  const showFeedback = (
    message: string,
    tone: 'success' | 'info' | 'error' = 'success'
  ) => {
    setFeedbackNotice({ message, tone });
  };

  // Navigate to tab and update workflow tracking
  const navigateTo = (
    tab: ModuleTab,
    explicitStage?: WorkflowStageNumber
  ) => {
    setActiveTab(tab);
    setVisitedModules((prev) => new Set(prev).add(tab));
    setActiveWorkflowStage((prevStage) =>
      explicitStage ?? stageForTab(tab, prevStage)
    );
  };

  const handleIntroComplete = useCallback(() => {
    if (returnTimerRef.current !== null) {
      window.clearTimeout(returnTimerRef.current);
      returnTimerRef.current = null;
    }
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowLanding(true);
    setShowIntro(false);
  }, []);

  const handleEnterPlatform = (targetTab: ModuleTab = 'overview') => {
    if (returnTimerRef.current !== null) {
      window.clearTimeout(returnTimerRef.current);
      returnTimerRef.current = null;
    }
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowIntro(false);
    navigateTo(targetTab);
    setShowLanding(false);
    if (typeof window !== 'undefined') {
      if (!isWorkspaceLocation()) {
        window.history.pushState(
          { view: 'workspace', tab: targetTab },
          '',
          '/workspace'
        );
      }
      window.scrollTo({ top: 0 });
    }
  };

  const handleReturnToLanding = () => {
    if (showLanding) {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    setIsPlaying(false);
    if (returnTimerRef.current !== null) {
      window.clearTimeout(returnTimerRef.current);
      returnTimerRef.current = null;
    }
    setIntroRunId((prev) => prev + 1);
    setShowIntro(true);
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/' || window.location.hash !== '') {
        window.history.pushState({ view: 'landing' }, '', '/');
      }
      returnTimerRef.current = window.setTimeout(() => {
        setShowLanding(true);
        window.scrollTo({ top: 0 });
        returnTimerRef.current = null;
      }, 360);
    } else {
      setShowLanding(true);
    }
  };

  useEffect(() => {
    return () => {
      if (returnTimerRef.current !== null) {
        window.clearTimeout(returnTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      if (returnTimerRef.current !== null) {
        window.clearTimeout(returnTimerRef.current);
        returnTimerRef.current = null;
      }
      const inWorkspace = isWorkspaceLocation();
      setShowIntro(false);
      setShowLanding(!inWorkspace);
      if (!inWorkspace) {
        setIsPlaying(false);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (showLanding) {
      root.classList.remove('dark');
      body.style.backgroundColor = '#F5F3EB';
      body.style.color = '#292D25';
    } else {
      root.classList.add('dark');
      body.style.backgroundColor = '#0B111B';
      body.style.color = '#F1F5F9';
    }
  }, [showLanding]);

  // Persist active simulation & navigation state across page refreshes
  useEffect(() => {
    try {
      const payload: PersistedAppState = {
        activeTab,
        activeWorkflowStage,
        scenarioId,
        faults,
        horizonTicks,
        constraints,
        activeStrategy,
        selectedNodeId,
        currentTick,
        manualRepairs,
        portableGenerators: activeGenerators,
      };
      window.localStorage.setItem(PERSIST_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    activeTab,
    activeWorkflowStage,
    scenarioId,
    faults,
    horizonTicks,
    constraints,
    activeStrategy,
    selectedNodeId,
    currentTick,
    manualRepairs,
    activeGenerators,
  ]);

  // Load persisted simulation history
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/history');
        if (res.ok) {
          const json = (await res.json()) as { history: SimulationHistoryEntry[] };
          setHistory(json.history);
        }
      } catch {
        // Silent fallback if offline
      }
    })();
  }, []);

  // Playback timer with adjustable speed
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.round(600 / playbackSpeed);
    const timer = window.setInterval(() => {
      setCurrentTick((prev) => {
        if (prev >= horizonTicks) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, horizonTicks, playbackSpeed]);

  const currentScenarioName =
    findScenarioById(scenarioId)?.name ??
    `Custom (${faults.length} active faults)`;

  // Core Deterministic Simulation & Optimisation Computations
  const unmitigatedSim = useMemo(
    () =>
      runCascadeSimulation(baseNodes, baseEdges, {
        scenarioId,
        scenarioName: currentScenarioName,
        horizonTicks,
        faults,
      }),
    [baseNodes, baseEdges, scenarioId, currentScenarioName, horizonTicks, faults]
  );

  const optimization = useMemo(
    () =>
      optimizeRecoveryStrategies(
        baseNodes,
        baseEdges,
        faults,
        constraints,
        horizonTicks
      ),
    [baseNodes, baseEdges, faults, constraints, horizonTicks]
  );

  const vulnerability = useMemo(
    () => discoverHiddenVulnerabilities(baseNodes, baseEdges, 16),
    [baseNodes, baseEdges]
  );

  const criticalityScores = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of vulnerability.topNodes) {
      map[item.nodeId] = item.criticalityScore;
    }
    return map;
  }, [vulnerability.topNodes]);

  const counterfactuals = useMemo(
    () =>
      runCounterfactualAnalysis(
        baseNodes,
        baseEdges,
        faults,
        constraints,
        horizonTicks
      ),
    [baseNodes, baseEdges, faults, constraints, horizonTicks]
  );

  const twinSim = useMemo(
    () =>
      runCascadeSimulation(baseNodes, baseEdges, {
        scenarioId,
        scenarioName: currentScenarioName,
        horizonTicks,
        faults,
        repairs: manualRepairs,
        portableGenerators: activeGenerators,
      }),
    [
      baseNodes,
      baseEdges,
      scenarioId,
      currentScenarioName,
      horizonTicks,
      faults,
      manualRepairs,
      activeGenerators,
    ]
  );

  // Authoritative live simulation state shared across all modules
  const activeSim = twinSim;
  const currentSnap =
    activeSim.ticks[Math.min(currentTick, activeSim.ticks.length - 1)];

  const twinRepairingNodeIds = manualRepairs
    .filter((r) => currentTick >= r.startTick && currentTick < r.endTick)
    .map((r) => r.nodeId);

  const activeGeneratorNodeIds = useMemo(
    () =>
      Object.values(currentSnap.generatorStates ?? {})
        .filter((g) => g.status === 'ACTIVE')
        .map((g) => g.nodeId),
    [currentSnap.generatorStates]
  );

  // Completed stages derived dynamically from actual simulation state
  const completedStages = useMemo(() => {
    const done = new Set<WorkflowStageNumber>();
    if (visitedModules.has('overview')) done.add(1);
    if (visitedModules.has('scenarios') || scenarioId !== '') done.add(2);
    if (visitedModules.has('twin')) done.add(3);
    if (visitedModules.has('failure')) done.add(4);
    if (faults.length > 0) done.add(5);
    if (currentTick > 0) done.add(6);
    if (
      manualRepairs.length > 0 ||
      activeGenerators.length > 0 ||
      visitedModules.has('recovery')
    )
      done.add(7);
    if (visitedModules.has('results') || history.length > 0) done.add(8);
    return done;
  }, [
    visitedModules,
    scenarioId,
    faults.length,
    currentTick,
    manualRepairs.length,
    activeGenerators.length,
    history.length,
  ]);

  const handleApplyOptimizedSchedule = () => {
    const strategyEval = optimization.strategies[activeStrategy];
    const tasks = strategyEval.tasks;
    const genAssignments = strategyEval.generatorAssignments;
    if (tasks.length === 0 && genAssignments.length === 0) return;
    const offset = currentTick;
    const scheduled: RepairActionSchedule[] = tasks.map((task) => ({
      nodeId: task.nodeId,
      startTick: Math.max(offset, task.startTick),
      endTick: Math.max(offset, task.startTick) + Math.max(1, task.duration),
    }));
    const maxEnd =
      scheduled.length > 0
        ? Math.max(...scheduled.map((r) => r.endTick))
        : offset;
    const nextHorizon = Math.max(horizonTicks, maxEnd + 2);
    if (nextHorizon > horizonTicks) {
      setHorizonTicks(nextHorizon);
    }
    const scheduledGenerators: GeneratorPlacement[] = genAssignments.map((g) => {
      const startTick = Math.max(offset, g.tick);
      const durationTicks = Math.max(g.durationTicks, nextHorizon - startTick);
      return {
        nodeId: g.nodeId,
        startTick,
        capacityBoost: g.capacityBoost,
        durationTicks,
      };
    });
    setManualRepairs(scheduled);
    setActiveGenerators(scheduledGenerators);
    const genSummary =
      scheduledGenerators.length > 0
        ? ` and ${scheduledGenerators.length} portable generator${
            scheduledGenerators.length === 1 ? '' : 's'
          } (${genAssignments.map((g) => g.nodeCode).join(', ')})`
        : '';
    showFeedback(
      `Executed ${strategyEval.strategyName} recovery plan (${scheduled.length} crew dispatch task${scheduled.length === 1 ? '' : 's'}${genSummary}).`,
      'success'
    );
  };

  const handleToggleGenerator = (nodeId: string) => {
    const node = baseNodes.find((n) => n.id === nodeId);
    const existing = activeGenerators.some((g) => g.nodeId === nodeId);
    if (existing) {
      setActiveGenerators((prev) => prev.filter((g) => g.nodeId !== nodeId));
      showFeedback(
        `Recalled portable generator from ${node?.code ?? nodeId}.`,
        'info'
      );
      return;
    }
    if (constraints.portableGenerators <= 0) {
      showFeedback(
        'No portable generators available in current resource constraints.',
        'error'
      );
      return;
    }
    if (activeGenerators.length >= constraints.portableGenerators) {
      showFeedback(
        `All ${constraints.portableGenerators} portable generator(s) are already deployed. Recall one first.`,
        'error'
      );
      return;
    }
    const durationTicks = Math.max(8, horizonTicks - currentTick + 2);
    setActiveGenerators((prev) => [
      ...prev,
      {
        nodeId,
        startTick: currentTick,
        capacityBoost: 0.55,
        durationTicks,
      },
    ]);
    showFeedback(
      `Deployed portable generator to ${node?.code ?? nodeId} at T+${currentTick}.`,
      'success'
    );
  };

  const handleChangeConstraints = (next: ResourceConstraints) => {
    setConstraints(next);
    if (next.portableGenerators < activeGenerators.length) {
      setActiveGenerators((prev) => prev.slice(0, next.portableGenerators));
    }
  };

  const handleSelectScenario = (id: string) => {
    const found = findScenarioById(id);
    if (!found) return;
    setScenarioId(found.id);
    setFaults(found.faults.map((f) => ({ ...f })));
    setManualRepairs([]);
    setActiveGenerators([]);
    setHorizonTicks(found.defaultHorizon);
    setConstraints({
      ...DEFAULT_CONSTRAINTS,
      crewCount: found.recommendedCrews,
      sparePartsBudget: found.recommendedSpareParts,
      portableGenerators: found.recommendedPortableGenerators,
    });
    setSelectedNodeId(found.faults[0]?.nodeId ?? 'E-01');
    setCurrentTick(found.faults.length === 0 ? 0 : 6);
    setIsPlaying(false);
    showFeedback(`Loaded scenario "${found.name}" (${found.faults.length} fault(s)).`, 'success');
  };

  const handleTriggerFault = (
    nodeId: string,
    severity: number,
    label?: string,
    durationTicks = 0,
    startAtTick?: number
  ) => {
    setScenarioId('custom');
    const latestCompletedEnd = manualRepairs
      .filter((r) => r.nodeId === nodeId && currentTick >= r.endTick)
      .reduce((mx, r) => Math.max(mx, r.endTick), -Infinity);
    setManualRepairs((prev) => prev.filter((r) => r.nodeId !== nodeId));
    setFaults((prev) => {
      const targetStart = startAtTick ?? 0;
      const existing = prev.find((f) => f.nodeId === nodeId);
      if (existing) {
        const stillActive =
          existing.startTick >= latestCompletedEnd &&
          targetStart >= existing.startTick &&
          (existing.durationTicks <= 0 ||
            targetStart < existing.startTick + existing.durationTicks);
        return prev.map((f) =>
          f.nodeId === nodeId
            ? {
                ...f,
                severity,
                durationTicks,
                startTick: stillActive ? Math.min(f.startTick, targetStart) : targetStart,
                label: label ?? f.label,
              }
            : f
        );
      }
      return [
        ...prev,
        {
          nodeId,
          severity,
          startTick: targetStart,
          durationTicks,
          label: label ?? 'Manual Fault Injection',
        },
      ];
    });
    setSelectedNodeId(nodeId);
    setActiveWorkflowStage(6);
    showFeedback(
      `Triggered ${Math.round(severity * 100)}% fault on ${nodeId} at T+${startAtTick ?? 0}.`,
      'info'
    );
  };

  const handleInitiateNodeRecovery = (nodeId: string) => {
    const node = baseNodes.find((n) => n.id === nodeId);
    const duration = Math.max(1, node?.recoveryDuration ?? 3);
    if (currentTick + duration >= horizonTicks) {
      setHorizonTicks(currentTick + duration + 2);
    }
    setManualRepairs((prev) => [
      ...prev.filter((r) => r.nodeId !== nodeId),
      {
        nodeId,
        startTick: currentTick,
        endTick: currentTick + duration,
      },
    ]);
    showFeedback(
      `Initiated repair for ${node?.code ?? nodeId} (T+${currentTick} → T+${currentTick + duration}).`,
      'success'
    );
  };

  const handleRestoreNode = (nodeId: string) => {
    setManualRepairs((prev) => prev.filter((r) => r.nodeId !== nodeId));
    setFaults((prev) => prev.filter((f) => f.nodeId !== nodeId));
    showFeedback(`Removed fault on ${nodeId}.`, 'info');
  };

  const handleReset = () => {
    const activeDemo = findScenarioById(scenarioId) ?? WORKFLOW_SCENARIOS[1];
    setScenarioId(activeDemo.id);
    setFaults(activeDemo.faults.map((f) => ({ ...f })));
    setManualRepairs([]);
    setActiveGenerators([]);
    setHorizonTicks(activeDemo.defaultHorizon);
    setConstraints({
      ...DEFAULT_CONSTRAINTS,
      crewCount: activeDemo.recommendedCrews,
      sparePartsBudget: activeDemo.recommendedSpareParts,
      portableGenerators: activeDemo.recommendedPortableGenerators,
    });
    setCurrentTick(0);
    setIsPlaying(false);
    showFeedback(`Simulation reset to ${activeDemo.name} at T+0.`, 'info');
  };

  const handleInjectVulnerability = (nodeIds: string[]) => {
    setScenarioId('custom');
    setManualRepairs([]);
    setActiveGenerators([]);
    setFaults(
      nodeIds.map((id) => ({
        nodeId: id,
        severity: 0.95,
        startTick: 0,
        durationTicks: 0,
        label: 'Vulnerability Discovery Fault',
      }))
    );
    setSelectedNodeId(nodeIds[0] ?? 'E-01');
    setCurrentTick(6);
    navigateTo('twin', 6);
    showFeedback(
      `Simulated critical vulnerability fault on ${nodeIds.join(', ')}.`,
      'info'
    );
  };

  const handleInspectRecommendedFault = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    navigateTo('twin', 5);
    showFeedback(
      `Focused ${nodeId} in City Digital Twin for inspection and hypothetical preview.`,
      'info'
    );
  };

  const handleSaveRun = async () => {
    setSavingRun(true);
    try {
      const stratEval = optimization.strategies[activeStrategy];
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId,
          scenarioName: currentScenarioName,
          faultCount: faults.length,
          faultNodes: faults.map((f) => f.nodeId),
          avgAvailability: twinSim.metrics.avgAvailability,
          minAvailability: twinSim.metrics.minAvailability,
          totalServiceLoss: twinSim.metrics.totalServiceLoss,
          bestStrategy: optimization.bestStrategy,
          cascadeAdvantagePct: optimization.cascadeAdvantageVsFcfs,
          faults,
          repairs: manualRepairs,
          portableGenerators: activeGenerators,
          generatorStatusSummary: Object.values(currentSnap.generatorStates ?? {}),
          horizonTicks,
          currentTick,
          activeStrategy,
          constraints,
          selectedNodeId,
          restoredNodesCount: stratEval.nodesRestoredCount,
          totalRepairCost: stratEval.totalRepairCost,
          totalRecoveryTime: stratEval.totalRecoveryTime,
          unmetDemandPct: currentSnap.unmetDemandRatio,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          entry: SimulationHistoryEntry;
          history: SimulationHistoryEntry[];
        };
        setHistory(json.history);
        showFeedback(
          `Saved simulation "${json.entry.scenarioName}" (${json.entry.id}) to Simulation History.`,
          'success'
        );
      } else {
        showFeedback('Failed to save simulation to backend store.', 'error');
      }
    } catch {
      showFeedback('Network error while saving simulation.', 'error');
    } finally {
      setSavingRun(false);
    }
  };

  const handleReopenSimulation = (entry: SimulationHistoryEntry) => {
    const restoredFaults: FaultInjection[] =
      Array.isArray(entry.faults)
        ? entry.faults.map((f) => ({ ...f }))
        : entry.faultNodes.map((nid) => ({
            nodeId: nid,
            severity: 0.95,
            startTick: 0,
            durationTicks: 0,
            label: `Restored from ${entry.id}`,
          }));

    setScenarioId(entry.scenarioId ?? 'custom');
    setFaults(restoredFaults);
    setManualRepairs(
      Array.isArray(entry.repairs) ? entry.repairs.map((r) => ({ ...r })) : []
    );
    setActiveGenerators(
      Array.isArray(entry.portableGenerators)
        ? entry.portableGenerators.map((g) => ({ ...g }))
        : []
    );
    setHorizonTicks(entry.horizonTicks ?? 24);
    if (entry.constraints) {
      setConstraints({ ...DEFAULT_CONSTRAINTS, ...entry.constraints });
    }
    if (entry.activeStrategy) {
      setActiveStrategy(entry.activeStrategy);
    }
    setSelectedNodeId(
      entry.selectedNodeId ?? restoredFaults[0]?.nodeId ?? 'E-01'
    );
    setCurrentTick(entry.currentTick ?? 6);
    setIsPlaying(false);
    navigateTo('twin', 6);
    showFeedback(
      `Reopened saved simulation "${entry.scenarioName}" (${entry.id}).`,
      'success'
    );
  };

  const handleSelectWorkflowStage = (stageDef: WorkflowStageDef) => {
    navigateTo(stageDef.targetTab, stageDef.stage);
  };

  const highestRiskNode = vulnerability.topNodes[0];
  const failedNodesCount = Object.values(currentSnap.nodeStates).filter(
    (s) => s.status === 'FAILED'
  ).length;
  const currentModuleMeta =
    ALL_MODULE_ITEMS.find((m) => m.id === activeTab) ?? ALL_MODULE_ITEMS[0];

  const introOverlay = showIntro ? (
    <LandingIntro key={introRunId} onComplete={handleIntroComplete} />
  ) : null;

  if (showLanding) {
    return (
      <>
        {introOverlay}
        <LandingPage onEnterPlatform={handleEnterPlatform} />
      </>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen w-full max-w-full overflow-x-hidden lg:overflow-hidden bg-[#080E17] text-slate-100 flex flex-col lg:flex-row">
      {introOverlay}
      {/* Left Navigation Sidebar */}
      <aside className="w-full shrink-0 border-b border-slate-800/90 bg-[#0D1522] lg:w-[240px] xl:w-[264px] min-[1400px]:w-[286px] lg:border-b-0 lg:border-r lg:h-full lg:overflow-y-auto flex flex-col justify-between">
        <div className="p-4 space-y-4">
          {/* Brand Wordmark (serves as Home navigation to Landing Page) */}
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3 lg:block">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleReturnToLanding();
              }}
              aria-label="Return to CASCADE Landing Page"
              className="inline-block text-lg font-bold tracking-tight text-slate-50 transition-colors hover:text-[#E6E2D6] whitespace-nowrap"
            >
              CASCADE
            </a>
            <div className="text-[11px] text-slate-400">
              Navapur Infrastructure Twin
            </div>
          </div>

          {/* 4 Structured Sidebar Sections (10 Modules) */}
          <nav
            aria-label="Primary Modules"
            className="flex gap-3 overflow-x-auto lg:flex-col lg:gap-3.5"
          >
            {NAV_GROUPS.map((group) => (
              <div
                key={group.section}
                className="flex items-center gap-1 lg:flex-col lg:items-stretch lg:gap-1"
              >
                <div className="hidden lg:block px-2 text-[10px] font-semibold tracking-wider text-slate-500">
                  {group.section}
                </div>
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`flex items-center gap-2.5 rounded-md px-3 py-1.5 text-left transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-950/50 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
                      }`}
                    >
                      <NavIcon id={item.id} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold leading-tight">
                          {item.label}
                        </div>
                        <div className="hidden lg:block text-[10px] text-slate-500 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* City Resilience Footer Summary inside Sidebar */}
        <div className="hidden lg:block border-t border-slate-800/80 p-4 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-slate-300">
            <Activity className="h-3.5 w-3.5 text-cyan-400" />
            City Resilience Summary
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div>
              <span className="block text-slate-500">Resilience</span>
              <span className="text-emerald-400 font-semibold tabular-nums">
                {currentSnap.essentialServiceAvailability.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Failed Nodes</span>
              <span
                className={`font-semibold tabular-nums ${
                  failedNodesCount > 0 ? 'text-rose-400' : 'text-slate-300'
                }`}
              >
                {failedNodesCount} / {baseNodes.length}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Peak Risk</span>
              <span className="text-amber-400 font-semibold tabular-nums">
                {highestRiskNode.code} · {highestRiskNode.criticalityScore.toFixed(0)}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Strategy</span>
              <span className="text-cyan-400 font-semibold">
                {activeStrategy} (+{optimization.cascadeAdvantageVsFcfs.toFixed(0)}%)
              </span>
            </div>
          </div>
          <div className="text-[10px] text-slate-500">
            Synthetic model · 24 nodes · {baseEdges.length} edges
          </div>
        </div>
      </aside>

      {/* Main Command Viewport */}
      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden">
        {/* Top Context Header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0D1522]/90 px-4 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Navapur Operations</span>
            <span className="text-slate-600">/</span>
            <span className="font-semibold text-slate-100">
              {currentModuleMeta.label}
            </span>
            <span className="hidden sm:inline text-slate-600">·</span>
            <span className="hidden sm:inline text-slate-400">
              {currentScenarioName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigateTo('scenarios', 2)}
              className="rounded-md border border-slate-700 bg-[#0B111B] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
            >
              Switch Scenario
            </button>
            <button
              type="button"
              onClick={() =>
                setConfirmModal({
                  title: 'Reset Current Simulation?',
                  description: `Reset ${currentScenarioName} back to T+0 and discard applied manual repairs.`,
                  consequence:
                    'Active simulation tick returns to T+0 and manual crew dispatches will be cleared.',
                  confirmLabel: 'Reset Current Simulation',
                  tone: 'warning',
                  onConfirm: handleReset,
                })
              }
              className="rounded-md border border-slate-700 bg-[#0B111B] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
            >
              Reset Current Simulation
            </button>
          </div>
        </header>

        {/* Visible 8-Stage Workflow Stepper */}
        <WorkflowStepper
          activeStage={activeWorkflowStage}
          completedStages={completedStages}
          onSelectStage={handleSelectWorkflowStage}
        />

        {/* Truthful Post-Action Feedback Banner */}
        {feedbackNotice && (
          <div
            role="status"
            className={`shrink-0 flex items-center justify-between gap-3 border-b px-4 py-1.5 text-xs ${
              feedbackNotice.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                : feedbackNotice.tone === 'error'
                ? 'border-rose-500/30 bg-rose-950/30 text-rose-200'
                : 'border-cyan-500/30 bg-cyan-950/25 text-cyan-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {feedbackNotice.message}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackNotice(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main
          className={
            activeTab === 'twin'
              ? 'min-w-0 w-full flex-1 flex flex-col overflow-y-auto lg:overflow-hidden'
              : 'min-w-0 w-full flex-1 p-4 sm:p-5 overflow-y-auto overflow-x-hidden'
          }
        >
          {activeTab === 'overview' && (
            <OverviewDashboardModule
              nodes={baseNodes}
              simulation={twinSim}
              optimization={optimization}
              activeStrategy={activeStrategy}
              scenarioId={scenarioId}
              scenarioLabel={currentScenarioName}
              faults={faults}
              currentTick={currentTick}
              setCurrentTick={setCurrentTick}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              playbackSpeed={playbackSpeed}
              onSelectScenario={handleSelectScenario}
              onOpenDigitalTwin={(nodeId) => {
                if (nodeId) setSelectedNodeId(nodeId);
                navigateTo('twin', 3);
              }}
              onOpenRecoveryOpt={() => navigateTo('recovery', 7)}
              onApplyOptimizedSchedule={() =>
                setConfirmModal({
                  title: `Execute ${activeStrategy} Recovery Plan?`,
                  description: `Apply the ${activeStrategy} recovery crew dispatch schedule onto the live simulation.`,
                  consequence:
                    'Scheduled repairs will take effect from the current simulation tick.',
                  confirmLabel: `Execute ${activeStrategy} Recovery Plan`,
                  tone: 'primary',
                  onConfirm: handleApplyOptimizedSchedule,
                })
              }
              onResetScenario={() =>
                setConfirmModal({
                  title: 'Reset Current Simulation?',
                  description: `Reset ${currentScenarioName} back to T+0.`,
                  consequence: 'Manual repairs and timeline progress will be cleared.',
                  confirmLabel: 'Reset Current Simulation',
                  tone: 'warning',
                  onConfirm: handleReset,
                })
              }
              onStartNewSimulation={() => navigateTo('scenarios', 2)}
            />
          )}

          {activeTab === 'scenarios' && (
            <ScenarioSelectionModule
              nodes={baseNodes}
              activeScenarioId={scenarioId}
              activeFaults={faults}
              hasUnsavedProgress={
                manualRepairs.length > 0 ||
                activeGenerators.length > 0 ||
                currentTick > 0
              }
              onLoadScenario={handleSelectScenario}
              onContinueToTwin={() => navigateTo('twin', 3)}
              requestConfirm={setConfirmModal}
            />
          )}

          {activeTab === 'twin' && (
            <DigitalTwinModule
              nodes={baseNodes}
              edges={baseEdges}
              simulation={twinSim}
              scenarioLabel={currentScenarioName}
              currentTick={currentTick}
              setCurrentTick={(tick) => {
                setCurrentTick(tick);
                setActiveWorkflowStage(6);
              }}
              isPlaying={isPlaying}
              onTogglePlay={() => {
                setIsPlaying((p) => !p);
                setActiveWorkflowStage(6);
              }}
              playbackSpeed={playbackSpeed}
              onChangePlaybackSpeed={setPlaybackSpeed}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              faults={faults}
              onTriggerFault={(nid, sev, dur) =>
                handleTriggerFault(nid, sev, undefined, dur ?? 0, currentTick)
              }
              onRestoreNode={handleInitiateNodeRecovery}
              onResetScenario={handleReset}
              onSaveRun={() => void handleSaveRun()}
              savingRun={savingRun}
              history={history}
              repairingNodeIds={twinRepairingNodeIds}
              activeGeneratorNodeIds={activeGeneratorNodeIds}
              portableGenerators={activeGenerators}
              generatorLimit={constraints.portableGenerators}
              onToggleGenerator={handleToggleGenerator}
              criticalityScores={criticalityScores}
              activeWorkflowStage={activeWorkflowStage}
              onOpenFailureIntel={() => navigateTo('failure', 4)}
              onOpenRecoveryOpt={() => navigateTo('recovery', 7)}
              onOpenResults={() => navigateTo('results', 8)}
              requestConfirm={setConfirmModal}
            />
          )}

          {activeTab === 'failure' && (
            <FailureIntelModule
              nodes={baseNodes}
              unmitigatedSim={unmitigatedSim}
              mitigatedSim={optimization.strategies.CASCADE.simulation}
              vulnerability={vulnerability}
              faults={faults}
              onInjectVulnerability={handleInjectVulnerability}
              onInspectNodeInTwin={handleInspectRecommendedFault}
              onProceedToFaultInjection={() => navigateTo('twin', 5)}
              onJumpToTick={(tick) => {
                setCurrentTick(tick);
                navigateTo('twin', 6);
              }}
              horizonTicks={horizonTicks}
              onChangeHorizon={setHorizonTicks}
            />
          )}

          {activeTab === 'lab' && (
            <ResilienceLabModule
              nodes={baseNodes}
              edges={baseEdges}
              faults={faults}
              constraints={constraints}
              horizonTicks={horizonTicks}
              onOpenRecoveryOpt={() => navigateTo('recovery', 7)}
            />
          )}

          {activeTab === 'field' && (
            <FieldIntelModule
              nodes={baseNodes}
              onInjectConfirmedFault={(nid, label) => {
                handleTriggerFault(nid, 0.9, label);
                setCurrentTick(4);
                navigateTo('twin', 6);
              }}
              onOpenDigitalTwin={() => navigateTo('twin', 3)}
            />
          )}

          {activeTab === 'recovery' && (
            <RecoveryOptModule
              nodes={baseNodes}
              faults={faults}
              constraints={constraints}
              onChangeConstraints={handleChangeConstraints}
              optimization={optimization}
              counterfactuals={counterfactuals}
              activeStrategy={activeStrategy}
              onSelectStrategy={setActiveStrategy}
              onAddChallengeFault={(nid, sev) =>
                handleTriggerFault(nid, sev, 'Mid-Recovery Challenge Fault')
              }
              onRemoveFault={handleRestoreNode}
              onExecuteRecoveryPlan={handleApplyOptimizedSchedule}
              onOpenResults={() => navigateTo('results', 8)}
              appliedRepairsCount={manualRepairs.length}
              requestConfirm={setConfirmModal}
            />
          )}

          {activeTab === 'results' && (
            <SimulationResultsModule
              nodes={baseNodes}
              scenarioLabel={currentScenarioName}
              faults={faults}
              constraints={constraints}
              unmitigatedSim={unmitigatedSim}
              liveSim={twinSim}
              manualRepairs={manualRepairs}
              optimization={optimization}
              activeStrategy={activeStrategy}
              onSaveRun={() => void handleSaveRun()}
              savingRun={savingRun}
              onOpenHistory={() => navigateTo('history')}
              onOpenRecoveryOpt={() => navigateTo('recovery', 7)}
              onOpenDigitalTwin={() => navigateTo('twin', 6)}
            />
          )}

          {activeTab === 'history' && (
            <SimulationHistoryModule
              history={history}
              liveSimulation={twinSim}
              optimization={optimization}
              activeStrategy={activeStrategy}
              onReopenSimulation={handleReopenSimulation}
              onSaveCurrentRun={() => void handleSaveRun()}
              savingRun={savingRun}
              onStartNewSimulation={() => navigateTo('scenarios', 2)}
            />
          )}

          {activeTab === 'methodology' && (
            <MethodologyEvalModule
              nodeCount={baseNodes.length}
              edgeCount={baseEdges.length}
              onReturnToOverview={() => navigateTo('overview', 1)}
            />
          )}
        </main>
      </div>

      {/* Confirmation Modal */}
      <ConfirmActionModal
        config={confirmModal}
        onCancel={() => setConfirmModal(null)}
      />
    </div>
  );
}
