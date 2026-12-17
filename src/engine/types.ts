export type InfraCategory =
  | 'electricity'
  | 'water'
  | 'healthcare'
  | 'transport'
  | 'communication'
  | 'emergency';

export type NodeStatus =
  | 'OPERATIONAL'
  | 'DEGRADED'
  | 'CRITICAL'
  | 'FAILED'
  | 'RECOVERING';

export type DependencyType =
  | 'power'
  | 'water'
  | 'comms'
  | 'access'
  | 'dispatch'
  | 'cooling';

export type CrewSkill =
  | 'electrical'
  | 'hydraulic'
  | 'civil'
  | 'telecom'
  | 'multi';

export interface InfraNode {
  id: string;
  code: string;
  name: string;
  category: InfraCategory;
  status: NodeStatus;
  capacity: number;
  unit: string;
  currentDemand: number;
  baseHealth: number; // 0..1 intrinsic physical health
  serviceLevel: number; // 0..1 effective operational output
  degradedThreshold: number;
  criticalThreshold: number;
  failureThreshold: number;
  recoveryDuration: number; // ticks required to repair
  criticalityScore: number; // 0..100 computed score
  backupCapacity: number; // 0..1 fraction of utility deficit covered by backup
  backupDurationTicks: number;
  backupRemainingTicks: number;
  bufferInertia: number; // 0..0.85 temporal lag factor
  position: { x: number; y: number };
  populationWeight: number;
  repairCost: number; // INR Lakhs
  requiredCrewSkill: CrewSkill;
  sparePartsRequired: number;
  roadAccessNodeId?: string;
  description: string;
  multilingualAliases: {
    en: string[];
    hi: string[];
    gu: string[];
  };
}

export interface InfraEdge {
  id: string;
  sourceId: string;
  targetId: string;
  dependencyType: DependencyType;
  weight: number; // 0..1 fraction of target's requirement for dependencyType
  redundancyGroup: string;
  critical: boolean;
  description: string;
}

export interface FaultInjection {
  nodeId: string;
  severity: number; // 0..1 (1.0 = complete physical failure)
  startTick: number;
  durationTicks: number; // 0 means persistent until repaired
  label?: string;
}

export interface TimelineEvent {
  id: string;
  tick: number;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  category: InfraCategory;
  prevStatus: NodeStatus;
  newStatus: NodeStatus;
  triggeringNodeId?: string;
  triggeringNodeCode?: string;
  triggeringDependency?: DependencyType;
  cause: string;
  serviceImpactPct: number;
}

export type EdgeOperationalState =
  | 'NORMAL'
  | 'STRESSED'
  | 'FAILED'
  | 'RECOVERING';

export interface EdgeTickState {
  operationalState: EdgeOperationalState;
  isCriticalPath: boolean;
  criticalityImpact: number; // 0..1 graph dependency & downstream essential-service impact
  deliveredContribution: number; // edge.weight * srcLevel
  requiredContribution: number; // edge.weight
  groupEffectiveSupply: number; // 0..1 effective supply for (targetId, dependencyType)
  reserveMargin: number; // groupEffectiveSupply - target criticalThreshold
  loadRatio: number; // source demand / (source capacity * max(0.01, srcLevel))
}

export interface NodeTickState {
  status: NodeStatus;
  serviceLevel: number;
  baseHealth: number;
  backupRemaining: number;
  powerSatisfaction: number;
  waterSatisfaction: number;
}

export type GeneratorTickStatus =
  | 'ACTIVE'
  | 'NO_LONGER_REQUIRED'
  | 'UNAVAILABLE';

export interface GeneratorTickState {
  nodeId: string;
  nodeCode: string;
  status: GeneratorTickStatus;
  boostApplied: number;
  startTick: number;
  endTick: number;
  reason: string;
}

export interface SimulationTickSnapshot {
  tick: number;
  essentialServiceAvailability: number; // 0..100
  populationWeightedDisruption: number; // 0..100
  unmetDemandRatio: number; // 0..100
  counts: Record<NodeStatus, number>;
  nodeStates: Record<string, NodeTickState>;
  edgeStates: Record<string, EdgeTickState>;
  generatorStates: Record<string, GeneratorTickState>;
}

export interface SimulationMetrics {
  finalAvailability: number;
  minAvailability: number;
  avgAvailability: number;
  totalServiceLoss: number; // integrated over horizon (ticks * disruption%)
  totalUnmetDemand: number;
  peakDisruptionPct: number;
  failedOrCriticalCount: number;
  recoveryCompletionTick: number | null;
}

export interface SimulationResult {
  scenarioId: string;
  scenarioName: string;
  horizonTicks: number;
  ticks: SimulationTickSnapshot[];
  timeline: TimelineEvent[];
  finalNodes: InfraNode[];
  metrics: SimulationMetrics;
}

export interface DemoScenario {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  faults: FaultInjection[];
  defaultHorizon: number;
  recommendedCrews: number;
  recommendedSpareParts: number;
  recommendedPortableGenerators: number;
}

export interface VulnerabilityNodeReport {
  nodeId: string;
  code: string;
  name: string;
  category: InfraCategory;
  criticalityScore: number;
  singlePointOfFailure: boolean;
  isBottleneck: boolean;
  downstreamAffectedCount: number;
  criticalFacilitiesAffected: number;
  populationImpactedPct: number;
  weightedServiceLoss: number;
  dependencyCentrality: number;
  redundancyIndex: number;
  recoveryDifficulty: number;
  criticalPath: string[];
  explanation: string;
}

export interface VulnerabilityPairReport {
  nodeAId: string;
  nodeACode: string;
  nodeAName: string;
  nodeBId: string;
  nodeBCode: string;
  nodeBName: string;
  combinedServiceLoss: number;
  minAvailabilityPct: number;
  criticalFacilitiesAffected: number;
  synergyAmplification: number; // > 1.0 means combined loss exceeds sum of individual losses
  explanation: string;
}

export interface VulnerabilityDiscoveryResult {
  topNodes: VulnerabilityNodeReport[];
  dangerousPairs: VulnerabilityPairReport[];
  singlePointsOfFailure: VulnerabilityNodeReport[];
  bottlenecks: VulnerabilityNodeReport[];
  formulaSummary: string;
  computedAt: string;
}

export type RecoveryStrategyId = 'FCFS' | 'HDF' | 'CASCADE';

export interface ResourceConstraints {
  crewCount: number;
  crewSkills: Record<CrewSkill, number>;
  sparePartsBudget: number;
  portableGenerators: number;
  maxRepairBudget: number; // INR Lakhs
  enforceRoadAccess: boolean;
}

export interface ScheduledRepairTask {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  category: InfraCategory;
  crewIndex: number;
  startTick: number;
  endTick: number;
  duration: number;
  repairCost: number;
  sparePartsUsed: number;
  requiredSkill: CrewSkill;
  roadPenaltyApplied: boolean;
  portableGeneratorAssigned: boolean;
  unlockedDependencies: string[];
  marginalBenefitScore: number;
}

export interface DecisionAlternative {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  projectedAvailabilityGain: number;
  repairDuration: number;
  unlockedCount: number;
  reasonNotSelected: string;
}

export interface DecisionExplanation {
  stepIndex: number;
  decisionTick: number;
  selectedNodeId: string;
  selectedNodeCode: string;
  selectedNodeName: string;
  reasons: string[];
  calculatedServiceBenefit: number;
  repairDuration: number;
  resourceConsumption: string;
  dependenciesUnlocked: string[];
  tradeOffs: string;
  alternativesConsidered: DecisionAlternative[];
}

export interface UnscheduledTaskReport {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  requiredSkill: CrewSkill;
  reason: 'NO_ELIGIBLE_CREW' | 'INSUFFICIENT_SPARES' | 'EXCEEDS_BUDGET';
  explanation: string;
}

export interface StrategyEvaluation {
  strategyId: RecoveryStrategyId;
  strategyName: string;
  tasks: ScheduledRepairTask[];
  unscheduledTasks: UnscheduledTaskReport[];
  simulation: SimulationResult;
  essentialServiceAvailability: number; // avg over horizon
  finalAvailability: number;
  totalRecoveryTime: number;
  unmetDemandPct: number;
  populationWeightedDisruption: number;
  totalRepairCost: number;
  nodesRestoredCount: number;
  totalServiceLoss: number;
  generatorAssignments: Array<{
    nodeId: string;
    nodeCode: string;
    tick: number;
    capacityBoost: number;
    durationTicks: number;
  }>;
  explanations: DecisionExplanation[];
}

export interface OptimizationComparisonResult {
  strategies: Record<RecoveryStrategyId, StrategyEvaluation>;
  bestStrategy: RecoveryStrategyId;
  cascadeAdvantageVsFcfs: number; // percentage point gain in avg availability or loss reduction %
  cascadeAdvantageVsHdf: number;
  constraintsUsed: ResourceConstraints;
  computedAt: string;
}

export interface CounterfactualScenarioResult {
  id: string;
  title: string;
  description: string;
  parameterChanged: string;
  estimatedInvestmentCost: number; // INR Lakhs
  baselineLoss: number;
  counterfactualLoss: number;
  serviceLossAvoidedPct: number;
  baselineMinAvailability: number;
  counterfactualMinAvailability: number;
  availabilityGainPct: number;
  recoveryTicksSaved: number;
  summary: string;
}

export interface UncertaintyConfig {
  trials: number;
  seed: number;
  horizonTicks: number;
  failureSeveritySpread: number; // +/- fraction e.g. 0.2
  repairDurationSpread: number; // +/- fraction e.g. 0.3
  capacityVariance: number; // +/- fraction e.g. 0.15
  backupReliability: number; // 0..1 probability local backup activates cleanly
  maxResourceArrivalDelay: number; // 0..5 ticks
}

export interface MonteCarloSummary {
  config: UncertaintyConfig;
  bestCaseAvailability: number; // P95 availability
  medianAvailability: number; // P50 availability
  worstCaseAvailability: number; // P5 availability
  bestCaseServiceLoss: number; // P5 loss
  medianServiceLoss: number; // P50 loss
  worstCaseServiceLoss: number; // P95 loss
  expectedRecoveryTime: number;
  p95RecoveryTime: number;
  serviceLossHistogram: Array<{ binLabel: string; count: number; min: number; max: number }>;
  recoveryTimeHistogram: Array<{ binLabel: string; count: number; min: number; max: number }>;
  sensitivityRankings: Array<{
    parameter: string;
    correlationWithLoss: number;
    impactLabel: string;
  }>;
  vulnerableComponentFrequency: Array<{
    nodeId: string;
    nodeCode: string;
    nodeName: string;
    failureFrequencyPct: number;
  }>;
  assumptionsNote: string;
}

export interface ResilienceExperimentConfig {
  id: string;
  name: string;
  description: string;
  extraBackupNodeIds: string[];
  dualPowerNodeIds: string[];
  reservoirBoostFactor: number;
  crewCount: number;
  sparePartsBudget: number;
  portableGenerators: number;
  createdAt?: string;
}

export interface ResilienceExperimentOutcome {
  config: ResilienceExperimentConfig;
  essentialServiceAvailability: number;
  recoveryTime: number;
  unmetDemandPct: number;
  totalServiceLoss: number;
  recoveryCost: number;
  improvementOverBaselinePct: number;
}

export type SupportedLanguage =
  | 'en'
  | 'as'
  | 'bn'
  | 'brx'
  | 'doi'
  | 'gu'
  | 'hi'
  | 'kn'
  | 'ks'
  | 'kok'
  | 'mai'
  | 'ml'
  | 'mni'
  | 'mr'
  | 'ne'
  | 'or'
  | 'pa'
  | 'sa'
  | 'sat'
  | 'sd'
  | 'ta'
  | 'te'
  | 'ur';

export type DetectedLanguageCode = SupportedLanguage | 'unknown';

export interface FieldCandidateMatch {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  category: InfraCategory;
  similarityScore: number; // 0..1
  matchedTerms: string[];
}

export type Param2ErrorCode =
  | 'unconfigured'
  | 'auth_failed'
  | 'access_expired'
  | 'timeout'
  | 'http_4xx'
  | 'http_5xx'
  | 'invalid_response'
  | 'network_unreachable'
  | 'semantic_matching_failed';

export interface FieldIncidentRecord {
  id: string;
  reportText: string;
  language: DetectedLanguageCode;
  detectedLanguageName?: string;
  detectedScript?: string;
  languageConfidence?: 'high' | 'medium' | 'low';
  isMixedLanguage?: boolean;
  languageSupported?: boolean;
  timestamp: string;
  provider: 'param2_live' | 'offline_lexical_baseline';
  param2Available: boolean;
  param2ErrorCode?: Param2ErrorCode;
  param2Notice?: string;
  embeddingDimensions: number;
  embeddingPreview: number[];
  candidates: FieldCandidateMatch[];
  uncertainMatch: boolean;
  confirmedNodeId: string | null;
  confirmationStatus: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
  injectedIntoSimulation: boolean;
}

export interface EvaluationBenchmarkSample {
  id: string;
  language: SupportedLanguage;
  reportText: string;
  expectedNodeId: string;
  categoryHint: InfraCategory;
}

export interface LanguageEvalMetrics {
  count: number;
  precisionAt1: number;
  recallAt3: number;
  mrr: number;
  incorrectMatchRate: number;
}

export interface RetrievalEvaluationSummary {
  totalSamples: number;
  byLanguage: Partial<Record<SupportedLanguage, LanguageEvalMetrics>>;
  overall: {
    precisionAt1: number;
    recallAt3: number;
    mrr: number;
    incorrectMatchRate: number;
  };
  provider: 'param2_live' | 'offline_lexical_baseline';
  sampleResults: Array<{
    sampleId: string;
    language: SupportedLanguage;
    expectedNodeId: string;
    predictedTop1: string;
    top3: string[];
    top1Score: number;
    correctAt1: boolean;
    correctAt3: boolean;
    reciprocalRank: number;
  }>;
}
