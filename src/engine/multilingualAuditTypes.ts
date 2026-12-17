import type { SupportedLanguage } from './types.ts';

export type AuditConceptId =
  | 'substation_failure'
  | 'water_pumping_failure'
  | 'hospital_power_disruption'
  | 'road_blockage'
  | 'telecom_outage'
  | 'emergency_access'
  | 'backup_generator';

export interface AuditConceptDefinition {
  id: AuditConceptId;
  label: string;
  expectedNodeId: string;
  expectedNodeCode: string;
  expectedNodeName: string;
}

export interface ConceptTopMatch {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  similarityScore: number;
}

export interface ConceptEvaluationResult {
  conceptId: AuditConceptId;
  conceptLabel: string;
  inputText: string;
  expectedNodeId: string;
  expectedNodeCode: string;
  top3: ConceptTopMatch[];
  predictedTop1Id: string | null;
  predictedTop1Code: string | null;
  predictedTop1Name: string | null;
  top1Similarity: number;
  expectedNodeRank: number | null;
  rank1Match: boolean;
  top3Match: boolean;
  crossLingualEnConceptSim: number | null;
}

export type LanguageSupportTier = 'supported' | 'partial' | 'failed';

export interface LanguageAuditRecord {
  index: number;
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  script: string;
  linguisticReviewNote: string | null;

  // Phase 1: Live API Acceptance (fresh single live call, no cache)
  phase1: {
    inputText: string;
    expectedNodeId: string;
    expectedNodeCode: string;
    liveApiAccepted: boolean;
    provider: 'param2_live' | 'unavailable';
    httpStatus: number | null;
    dimensions: number;
    allFinite: boolean;
    nonZeroNorm: boolean;
    vectorNorm: number;
    latencyMs: number;
    attempts: number;
    initialError: string | null;
    retrySucceeded: boolean;
    error: string | null;
  };

  // Phase 2 & 3: 7-concept semantic matching + cross-language vs English infrastructure profiles
  phase2And3: {
    batchSuccess: boolean;
    batchHttpStatus: number | null;
    batchLatencyMs: number;
    batchError: string | null;
    conceptsTested: number;
    rank1CorrectCount: number;
    top3CorrectCount: number;
    rank1AccuracyPct: number;
    top3AccuracyPct: number;
    meanTop1Similarity: number;
    meanCrossLingualSameConceptSim: number | null;
    meanCrossLingualDiffConceptSim: number | null;
    crossLingualMargin: number | null;
    semanticMatchingPassed: boolean;
    crossLanguagePassed: boolean;
    concepts: ConceptEvaluationResult[];
  };

  // Phase 4: Actual Field Intelligence API -> Dependency Graph -> Simulation Engine
  phase4: {
    attempted: boolean;
    fieldApiHttpStatus: number | null;
    fieldApiProvider: 'param2_live' | 'offline_lexical_baseline' | 'error';
    detectedLanguageCode: string | null;
    detectedLanguageName: string | null;
    embeddingDimensions: number;
    expectedNodeId: string;
    expectedNodeCode: string;
    topMatchNodeId: string | null;
    topMatchNodeCode: string | null;
    topMatchNodeName: string | null;
    topMatchScore: number;
    rank1Correct: boolean;
    inTop3: boolean;
    incorrectMatchDetail: string | null;
    graphNodeConnected: boolean;
    connectedEdgeCount: number;
    simulationProcessed: boolean;
    simulatedDownstreamAffected: number;
    simulatedMinAvailabilityPct: number | null;
    e2ePassed: boolean;
    error: string | null;
  };

  supportTier: LanguageSupportTier;
  summaryReason: string;
}

export interface Param2MultilingualAuditReport {
  auditVersion: string;
  generatedAt: string;
  endpointHost: string | null;
  modelId: string | null;
  nodeProfileLanguage: 'en';
  nodeEmbeddingFetchLatencyMs: number;
  nodeEmbeddingDimensions: number;
  concepts: AuditConceptDefinition[];

  overall: {
    totalLanguagesTested: number;
    liveApiAcceptedCount: number;
    liveApiFailedCount: number;
    semanticMatchingPassedCount: number;
    crossLanguagePassedCount: number;
    cascadeEndToEndPassedCount: number;
    totalConceptQueries: number;
    overallConceptRank1Pct: number;
    overallConceptTop3Pct: number;
    avgPhase1LatencyMs: number;
    passingCriteria: {
      liveApi: string;
      semanticMatching: string;
      cascadeEndToEnd: string;
    };
    headlineCounts: {
      apiAcceptance: string;
      semanticMatching: string;
      cascadeEndToEnd: string;
    };
  };

  crossLanguageSpotlight: {
    gujaratiToEnglish: {
      rank1Correct: number;
      top3Correct: number;
      total: number;
      meanSameConceptSim: number | null;
      passed: boolean;
    };
    hindiToEnglish: {
      rank1Correct: number;
      top3Correct: number;
      total: number;
      meanSameConceptSim: number | null;
      passed: boolean;
    };
    tamilToEnglish: {
      rank1Correct: number;
      top3Correct: number;
      total: number;
      meanSameConceptSim: number | null;
      passed: boolean;
    };
  };

  languages: LanguageAuditRecord[];

  summary: {
    fullySupportedLanguages: string[];
    partiallySupportedLanguages: string[];
    failedLanguages: string[];
    exactFailureReasons: Array<{
      language: string;
      phase: string;
      reason: string;
    }>;
    incorrectInfrastructureMatches: Array<{
      language: string;
      concept: string;
      expectedNode: string;
      predictedTop1: string;
      expectedRank: number | null;
      top1Score: number;
    }>;
    languagesRequiringFurtherEvaluation: Array<{
      language: string;
      reason: string;
    }>;
  };
}
