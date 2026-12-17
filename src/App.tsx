import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cpu,
  History,
  Languages,
  Layers,
  LayoutDashboard,
  Network,
  RotateCcw,
  X,
} from 'lucide-react';
import type { SimulationHistoryEntry } from '../server/store.ts';
import {
  DigitalTwinModule,
  type PlaybackSpeed,
} from './components/DigitalTwinModule.tsx';
import { FieldIntelModule } from './components/FieldIntelModule.tsx';
import { LandingIntro } from './components/LandingIntro.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { MethodologyEvalModule } from './components/MethodologyEvalModule.tsx';
import { OverviewDashboardModule } from './components/OverviewDashboardModule.tsx';
import { RecoveryOptModule } from './components/RecoveryOptModule.tsx';
import { ScenarioSelectionModule } from './components/ScenarioSelectionModule.tsx';
import { SimulationHistoryModule } from './components/SimulationHistoryModule.tsx';
import { SimulationResultsModule } from './components/SimulationResultsModule.tsx';
import {
  ConfirmActionModal,
  type ConfirmActionConfig,
  type ModuleTab,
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
  }>;
}

const NAV_GROUPS: NavSectionGroup[] = [
  {
    section: 'WORKSPACE',
    items: [
      { id: 'twin', label: 'Digital Twin' },
      { id: 'overview', label: 'City Overview' },
      { id: 'scenarios', label: 'Scenario Simulation' },
      { id: 'field', label: 'Field Intelligence' },
      { id: 'recovery', label: 'Recovery Optimisation' },
      { id: 'results', label: 'Simulation Results' },
      { id: 'history', label: 'Simulation History' },
      { id: 'methodology', label: 'Methodology & Evaluation' },
    ],
  },
];

const ALL_MODULE_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const PERSIST_STORAGE_KEY = 'cascade_twin_state_v1';

interface PersistedAppState {
  activeTab: ModuleTab;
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
    const normalizeTab = (tab: unknown): ModuleTab | undefined => {
      if (tab === 'failure') return 'scenarios';
      if (tab === 'lab') return 'recovery';
      const validTabs: ModuleTab[] = [
        'twin',
        'overview',
        'scenarios',
        'field',
        'recovery',
        'results',
        'history',
        'methodology',
      ];
      return validTabs.includes(tab as ModuleTab) ? (tab as ModuleTab) : undefined;
    };
    return {
      activeTab: normalizeTab(parsed.activeTab),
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

function NavIcon({ id, active }: { id: ModuleTab; active: boolean }) {
  const cls = `h-4 w-4 shrink-0 ${active ? 'text-[#777B59]' : 'text-[#77796E]'}`;
  switch (id) {
    case 'twin':
      return <Network className={cls} />;
    case 'overview':
      return <LayoutDashboard className={cls} />;
    case 'scenarios':
      return <Layers className={cls} />;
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
    default:
      return <Network className={cls} />;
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
    initialPersisted.activeTab ?? 'twin'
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

  const navigateTo = (tab: ModuleTab) => {
    setActiveTab(tab);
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

  const handleEnterPlatform = (targetTab: ModuleTab = 'twin') => {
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
    document.documentElement.classList.remove('dark');
    document.body.style.backgroundColor = '#F5F3EB';
    document.body.style.color = '#292D25';
  }, [showLanding]);

  // Persist active simulation & navigation state across page refreshes
  useEffect(() => {
    try {
      const payload: PersistedAppState = {
        activeTab,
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

  const currentSnap =
    twinSim.ticks[Math.min(currentTick, twinSim.ticks.length - 1)];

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
      `Executed ${strategyEval.strategyName} plan (${scheduled.length} repair task${scheduled.length === 1 ? '' : 's'}${genSummary}).`,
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
    showFeedback(`Loaded "${found.name}" (${found.faults.length} fault(s)).`, 'success');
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
    showFeedback(`Reset ${activeDemo.name} to T+0.`, 'info');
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
    navigateTo('twin');
    showFeedback(`Simulated fault on ${nodeIds.join(', ')}.`, 'info');
  };

  const handleInspectRecommendedFault = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    navigateTo('twin');
    showFeedback(`Focused ${nodeId} in City Digital Twin.`, 'info');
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
          `Saved "${json.entry.scenarioName}" (${json.entry.id}) to history.`,
          'success'
        );
      } else {
        showFeedback('Failed to save simulation.', 'error');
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
    navigateTo('twin');
    showFeedback(
      `Reopened "${entry.scenarioName}" (${entry.id}).`,
      'success'
    );
  };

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
    <div className="min-h-screen lg:h-screen w-full max-w-full overflow-x-hidden lg:overflow-hidden bg-[#F5F3EB] text-[#292D25] flex flex-col lg:flex-row">
      {introOverlay}

      {/* Clean Left Navigation Sidebar */}
      <aside className="w-full shrink-0 border-b border-[#DCD9CE] bg-[#FFFEFA] lg:w-[236px] xl:w-[248px] lg:border-b-0 lg:border-r lg:h-full lg:overflow-y-auto flex flex-col justify-between">
        <div className="p-4 space-y-5">
          {/* Brand Wordmark (Home navigation to Landing Page) */}
          <div className="flex items-center justify-between border-b border-[#DCD9CE] pb-3.5 lg:block">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleReturnToLanding();
              }}
              aria-label="Return to CASCADE Landing Page"
              className="inline-block font-display text-lg font-semibold tracking-tight text-[#292D25] transition-colors hover:text-[#777B59] whitespace-nowrap"
            >
              CASCADE
            </a>
            <div className="text-[11px] text-[#77796E]">
              Navapur Infrastructure
            </div>
          </div>

          {/* 4 Navigation Groups (10 Modules) */}
          <nav
            aria-label="Primary Modules"
            className="flex gap-3 overflow-x-auto lg:flex-col lg:gap-4"
          >
            {NAV_GROUPS.map((group) => (
              <div
                key={group.section}
                className="flex items-center gap-1 lg:flex-col lg:items-stretch lg:gap-0.5"
              >
                <div className="hidden lg:block px-2.5 pb-1 text-[10px] font-medium tracking-[0.08em] text-[#77796E]">
                  {group.section}
                </div>
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`flex items-center gap-2.5 rounded px-2.5 py-2 text-left text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#ECEEE4] text-[#292D25] font-medium'
                          : 'text-[#5C5F54] hover:bg-[#F5F3EB] hover:text-[#292D25]'
                      }`}
                    >
                      <NavIcon id={item.id} active={active} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Minimal City Condition Footer */}
        <div className="hidden lg:flex items-center justify-between border-t border-[#DCD9CE] px-4 py-3 font-mono text-[11px] tabular-nums">
          <div>
            <span className="block text-[10px] text-[#77796E]">Resilience</span>
            <span
              className={`font-medium ${
                currentSnap.essentialServiceAvailability >= 85
                  ? 'text-[#3F6E4F]'
                  : currentSnap.essentialServiceAvailability >= 60
                  ? 'text-[#B66D50]'
                  : 'text-[#A83E3B]'
              }`}
            >
              {currentSnap.essentialServiceAvailability.toFixed(1)}%
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[10px] text-[#77796E]">Failed</span>
            <span
              className={`font-medium ${
                failedNodesCount > 0 ? 'text-[#A83E3B]' : 'text-[#292D25]'
              }`}
            >
              {failedNodesCount} / {baseNodes.length}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="min-w-0 flex-1 flex flex-col lg:h-full lg:overflow-hidden">
        {/* Compact Top Bar */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-4 border-b border-[#DCD9CE] bg-[#FFFEFA] px-5 py-2.5">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="text-[#77796E] whitespace-nowrap">Navapur</span>
            <span className="text-[#BDB9AA]">/</span>
            <span className="font-medium text-[#292D25] whitespace-nowrap">
              {currentModuleMeta.label}
            </span>
            <span className="hidden sm:inline text-[#BDB9AA]">·</span>
            <span className="hidden sm:inline text-[#77796E] truncate max-w-[260px]">
              {currentScenarioName}
            </span>
            <span className="hidden md:inline text-[#BDB9AA]">·</span>
            <span className="hidden md:inline font-mono text-[11px] text-[#77796E] tabular-nums whitespace-nowrap">
              T+{Math.min(currentTick, horizonTicks)}/{horizonTicks}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('scenarios')}
              className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#777B59] hover:bg-[#F5F3EB] transition-colors whitespace-nowrap"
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
                  confirmLabel: 'Reset Simulation',
                  tone: 'warning',
                  onConfirm: handleReset,
                })
              }
              className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#B66D50] hover:text-[#292D25] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </header>

        {/* Quiet Post-Action Feedback Notice */}
        {feedbackNotice && (
          <div
            role="status"
            className={`shrink-0 flex items-center justify-between gap-3 border-b px-5 py-2 text-xs ${
              feedbackNotice.tone === 'success'
                ? 'border-[#C9DBC9] bg-[#EEF4EF] text-[#2F533B]'
                : feedbackNotice.tone === 'error'
                ? 'border-[#E6C5C3] bg-[#F9ECEB] text-[#8E3230]'
                : 'border-[#DCD9CE] bg-[#EFECE2] text-[#292D25]'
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
              className="text-[#77796E] hover:text-[#292D25]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main
          className={
            activeTab === 'twin'
              ? 'min-w-0 w-full flex-1 flex flex-col overflow-y-auto lg:overflow-hidden'
              : 'min-w-0 w-full flex-1 px-6 py-6 overflow-y-auto overflow-x-hidden'
          }
        >
          <div className={activeTab === 'twin' ? 'h-full w-full flex flex-col' : 'mx-auto max-w-[1260px]'}>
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
                  navigateTo('twin');
                }}
                onOpenRecoveryOpt={() => navigateTo('recovery')}
                onOpenResults={() => navigateTo('results')}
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
                    confirmLabel: 'Reset Simulation',
                    tone: 'warning',
                    onConfirm: handleReset,
                  })
                }
                onStartNewSimulation={() => navigateTo('scenarios')}
              />
            )}

            {activeTab === 'scenarios' && (
              <ScenarioSelectionModule
                nodes={baseNodes}
                edges={baseEdges}
                activeScenarioId={scenarioId}
                activeFaults={faults}
                hasUnsavedProgress={
                  manualRepairs.length > 0 ||
                  activeGenerators.length > 0 ||
                  currentTick > 0
                }
                vulnerability={vulnerability}
                horizonTicks={horizonTicks}
                onChangeHorizon={setHorizonTicks}
                onLoadScenario={handleSelectScenario}
                onContinueToTwin={() => navigateTo('twin')}
                onInspectNodeInTwin={handleInspectRecommendedFault}
                onInjectVulnerability={handleInjectVulnerability}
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
                setCurrentTick={setCurrentTick}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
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
                onOpenFailureIntel={() => navigateTo('scenarios')}
                onOpenRecoveryOpt={() => navigateTo('recovery')}
                onOpenResults={() => navigateTo('results')}
                requestConfirm={setConfirmModal}
              />
            )}

            {activeTab === 'field' && (
              <FieldIntelModule
                nodes={baseNodes}
                edges={baseEdges}
                faults={faults}
                onInjectConfirmedFault={(nid, label) => {
                  handleTriggerFault(nid, 0.9, label);
                  setCurrentTick(4);
                  navigateTo('twin');
                }}
                onOpenDigitalTwin={() => navigateTo('twin')}
              />
            )}

            {activeTab === 'recovery' && (
              <RecoveryOptModule
                nodes={baseNodes}
                edges={baseEdges}
                scenarioLabel={currentScenarioName}
                faults={faults}
                constraints={constraints}
                onChangeConstraints={handleChangeConstraints}
                unmitigatedSim={unmitigatedSim}
                liveSim={twinSim}
                manualRepairs={manualRepairs}
                horizonTicks={horizonTicks}
                optimization={optimization}
                counterfactuals={counterfactuals}
                activeStrategy={activeStrategy}
                onSelectStrategy={setActiveStrategy}
                onAddChallengeFault={(nid, sev) =>
                  handleTriggerFault(nid, sev, 'Mid-Recovery Challenge Fault')
                }
                onRemoveFault={handleRestoreNode}
                onExecuteRecoveryPlan={handleApplyOptimizedSchedule}
                onSaveRun={() => void handleSaveRun()}
                savingRun={savingRun}
                onOpenResults={() => navigateTo('results')}
                onOpenHistory={() => navigateTo('history')}
                onOpenDigitalTwin={() => navigateTo('twin')}
                appliedRepairsCount={manualRepairs.length}
                requestConfirm={setConfirmModal}
              />
            )}

            {activeTab === 'results' && (
              <SimulationResultsModule
                nodes={baseNodes}
                edges={baseEdges}
                scenarioLabel={currentScenarioName}
                faults={faults}
                constraints={constraints}
                unmitigatedSim={unmitigatedSim}
                liveSim={twinSim}
                manualRepairs={manualRepairs}
                portableGenerators={activeGenerators}
                optimization={optimization}
                activeStrategy={activeStrategy}
                onSaveRun={() => void handleSaveRun()}
                savingRun={savingRun}
                onOpenHistory={() => navigateTo('history')}
                onOpenRecoveryOpt={() => navigateTo('recovery')}
                onOpenDigitalTwin={(nodeId) => {
                  if (nodeId) setSelectedNodeId(nodeId);
                  navigateTo('twin');
                }}
                onOpenScenarios={() => navigateTo('scenarios')}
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
                onStartNewSimulation={() => navigateTo('scenarios')}
              />
            )}

            {activeTab === 'methodology' && (
              <MethodologyEvalModule
                nodeCount={baseNodes.length}
                edgeCount={baseEdges.length}
                onReturnToOverview={() => navigateTo('overview')}
              />
            )}
          </div>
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
