import { SUPPORTED_LANGUAGES } from './languages.ts';
import type {
  EvaluationBenchmarkSample,
  FieldCandidateMatch,
  InfraNode,
  Param2ErrorCode,
  RetrievalEvaluationSummary,
  SupportedLanguage,
} from './types.ts';

/**
 * 23-language Multilingual Evaluation Benchmark (all 22 Indian languages supported by Param 2 + English).
 * Ground-truth native-script field reports mapped to real Navapur infrastructure nodes.
 */
export const ALL_23_LANGUAGE_BENCHMARK: EvaluationBenchmarkSample[] =
  SUPPORTED_LANGUAGES.map((lang) => ({
    id: `EVAL23-${lang.code.toUpperCase()}`,
    language: lang.code,
    reportText: lang.sampleReport,
    expectedNodeId: lang.sampleExpectedNodeId,
    categoryHint: lang.sampleCategoryHint,
  }));

/**
 * 18-sample Multilingual Evaluation Benchmark (6 EN, 6 HI, 6 GU)
 * Ground-truth mappings to Navapur synthetic infrastructure nodes.
 */
export const MULTILINGUAL_BENCHMARK: EvaluationBenchmarkSample[] = [
  // ENGLISH (6)
  {
    id: 'EVAL-EN-01',
    language: 'en',
    reportText:
      'The water pumping station near the central hospital has stopped receiving electricity.',
    expectedNodeId: 'W-02',
    categoryHint: 'water',
  },
  {
    id: 'EVAL-EN-02',
    language: 'en',
    reportText:
      'North grid 220kV substation main transformer caught fire and tripped transmission.',
    expectedNodeId: 'E-01',
    categoryHint: 'electricity',
  },
  {
    id: 'EVAL-EN-03',
    language: 'en',
    reportText:
      'Civil general hospital ICU backup generator running low while water pressure drops.',
    expectedNodeId: 'H-01',
    categoryHint: 'healthcare',
  },
  {
    id: 'EVAL-EN-04',
    language: 'en',
    reportText:
      'Riverfront arterial bridge approach road cracked and closed to ambulance traffic.',
    expectedNodeId: 'T-01',
    categoryHint: 'transport',
  },
  {
    id: 'EVAL-EN-05',
    language: 'en',
    reportText:
      'Core fiber telecom exchange vault flooded causing SCADA telemetry blackout.',
    expectedNodeId: 'C-01',
    categoryHint: 'communication',
  },
  {
    id: 'EVAL-EN-06',
    language: 'en',
    reportText:
      'Central fire station hydrant pressure collapsed during warehouse blaze.',
    expectedNodeId: 'R-02',
    categoryHint: 'emergency',
  },

  // HINDI (6)
  {
    id: 'EVAL-HI-01',
    language: 'hi',
    reportText:
      'केंद्रीय अस्पताल के पास पानी के पंपिंग स्टेशन को बिजली नहीं मिल रही है।',
    expectedNodeId: 'W-02',
    categoryHint: 'water',
  },
  {
    id: 'EVAL-HI-02',
    language: 'hi',
    reportText:
      'उत्तरी ग्रिड 220kV सबस्टेशन के मुख्य ट्रांसफार्मर में खराबी से बिजली आपूर्ति बंद है।',
    expectedNodeId: 'E-01',
    categoryHint: 'electricity',
  },
  {
    id: 'EVAL-HI-03',
    language: 'hi',
    reportText:
      'सिविल अस्पताल के आईसीयू वार्ड में पानी का दबाव और बिजली दोनों कम हो रहे हैं।',
    expectedNodeId: 'H-01',
    categoryHint: 'healthcare',
  },
  {
    id: 'EVAL-HI-04',
    language: 'hi',
    reportText:
      'नदी के मुख्य पुल पर दरार आने से एम्बुलेंस और मरम्मत वाहनों का रास्ता बंद है।',
    expectedNodeId: 'T-01',
    categoryHint: 'transport',
  },
  {
    id: 'EVAL-HI-05',
    language: 'hi',
    reportText:
      'मुख्य फाइबर टेलीकॉम एक्सचेंज हब में नेटवर्क सिग्नल पूरी तरह ठप हो गया है।',
    expectedNodeId: 'C-01',
    categoryHint: 'communication',
  },
  {
    id: 'EVAL-HI-06',
    language: 'hi',
    reportText:
      'फायर स्टेशन दमकल केंद्र में पानी के हाइड्रेंट का दबाव बहुत कम है।',
    expectedNodeId: 'R-02',
    categoryHint: 'emergency',
  },

  // GUJARATI (6)
  {
    id: 'EVAL-GU-01',
    language: 'gu',
    reportText:
      'મધ્ય હોસ્પિટલ પાસેના પાણીના પમ્પિંગ સ્ટેશનને વીજળી મળી રહી નથી.',
    expectedNodeId: 'W-02',
    categoryHint: 'water',
  },
  {
    id: 'EVAL-GU-02',
    language: 'gu',
    reportText:
      'ઉત્તર ગ્રીડ સબસ્ટેશનના મુખ્ય ટ્રાન્સફોર્મરમાં ખામી સર્જાતા વીજ પુરવઠો બંધ થયો છે.',
    expectedNodeId: 'E-01',
    categoryHint: 'electricity',
  },
  {
    id: 'EVAL-GU-03',
    language: 'gu',
    reportText:
      'સિવિલ હોસ્પિટલના આઈસીયુ વિભાગમાં બેકઅપ જનરેટર અને પાણીનું દબાણ ઘટી રહ્યું છે.',
    expectedNodeId: 'H-01',
    categoryHint: 'healthcare',
  },
  {
    id: 'EVAL-GU-04',
    language: 'gu',
    reportText:
      'નદીનો મુખ્ય પુલ ક્ષતિગ્રસ્ત થવાથી એમ્બ્યુલન્સ અને વાહન વ્યવહાર બંધ છે.',
    expectedNodeId: 'T-01',
    categoryHint: 'transport',
  },
  {
    id: 'EVAL-GU-05',
    language: 'gu',
    reportText:
      'મુખ્ય ફાઇબર ટેલિકોમ એક્સચેન્જ હબમાં પાણી ભરાતા નેટવર્ક બંધ થઈ ગયું છે.',
    expectedNodeId: 'C-01',
    categoryHint: 'communication',
  },
  {
    id: 'EVAL-GU-06',
    language: 'gu',
    reportText:
      'ફાયર સ્ટેશન અગ્નિશામક કેન્દ્રમાં પાણીની ટાંકી અને હાઇડ્રન્ટનું દબાણ ઘટ્યું છે.',
    expectedNodeId: 'R-02',
    categoryHint: 'emergency',
  },
];

/**
 * Cross-lingual concept dictionary used ONLY by the deterministic offline lexical baseline
 * when BharatGen Param 2 Embedding credentials are not yet configured.
 */
const CROSS_LINGUAL_CONCEPTS: Array<{ concept: string; patterns: string[] }> = [
  { concept: 'pump_station', patterns: ['pump', 'pumping', 'p-04', 'booster', 'पंप', 'पंपिंग', 'बूस्टर', 'પમ્પ', 'પમ્પિંગ', 'બૂસ્ટર'] },
  { concept: 'water', patterns: ['water', 'mld', 'hydrant', 'intake', 'पानी', 'जल', 'हाइड्रेंट', 'પાણી', 'જળ', 'હાઇડ્રન્ટ'] },
  { concept: 'treatment', patterns: ['treatment', 'narmada', 'filtration', 'शोधन', 'ट्रीटमेंट', 'नर्मदा', 'શુદ્ધિકરણ', 'ટ્રીટમેન્ટ', 'નર્મદા'] },
  { concept: 'reservoir', patterns: ['reservoir', 'overhead tank', 'storage', 'जलाशय', 'टंकी', 'ओवरहेड', 'જળાશય', 'ટાંકી', 'ઓવરહેડ'] },
  { concept: 'substation', patterns: ['substation', '220kv', '132kv', 'transformer', 'grid', 'सबस्टेशन', 'ग्रिड', 'ट्रांसफार्मर', 'સબસ્ટેશન', 'ગ્રીડ', 'ટ્રાન્સફોર્મર'] },
  { concept: 'electricity', patterns: ['electricity', 'power', 'feeder', 'breaker', 'switchgear', 'बिजली', 'फीडर', 'वीज', 'વીજળી', 'વીજ', 'ફીડર'] },
  { concept: 'diesel_backup', patterns: ['diesel', 'backup', 'generator', 'डीजल', 'बैकअप', 'जनरेटर', 'ડીઝલ', 'બેકઅપ', 'જનરેટર'] },
  { concept: 'hospital', patterns: ['hospital', 'civil', 'icu', 'medical', 'ward', 'अस्पताल', 'सिविल', 'आईसीयू', 'હોસ્પિટલ', 'સિવિલ', 'આઈસીયુ'] },
  { concept: 'trauma', patterns: ['trauma', 'casualty', 'ट्रॉमा', 'ટ્રોમા'] },
  { concept: 'dialysis', patterns: ['dialysis', 'maternity', 'डायलिसिस', 'प्रसूति', 'ડાયાલિસિસ', 'પ્રસૂતિ'] },
  { concept: 'cold_chain', patterns: ['blood', 'vaccine', 'cold', 'refrigerated', 'ब्लड', 'कोल्ड', 'બ્લડ', 'કોલ્ડ', 'વેક્સિન'] },
  { concept: 'bridge', patterns: ['bridge', 'riverfront', 'river', 'पुल', 'नदी', 'પુલ', 'નદી'] },
  { concept: 'road', patterns: ['road', 'ring road', 'highway', 'overpass', 'flyover', 'सड़क', 'रिंग रोड', 'फ्लाईओवर', 'રસ્તો', 'રિંગ રોડ', 'ફ્લાયઓવર'] },
  { concept: 'traffic', patterns: ['traffic', 'signal', 'junction', 'ट्रैफिक', 'सिग्नल', 'यातायात', 'ટ્રાફિક', 'સિગ્નલ'] },
  { concept: 'telecom_exchange', patterns: ['fiber', 'exchange', 'scada', 'core', 'फाइबर', 'एक्सचेंज', 'ફાઇબર', 'એક્સચેન્જ'] },
  { concept: 'telecom_tower', patterns: ['tower', 'relay', '5g', 'radio', 'cellular', 'टावर', 'रेडियो', 'ટાવર', 'રેડિયો'] },
  { concept: 'emergency_center', patterns: ['112', 'dispatch', 'command', 'response center', 'नियंत्रण कक्ष', 'इमरजेंसी', 'નિયંત્રણ કેન્દ્ર', 'કટોકટી'] },
  { concept: 'fire_station', patterns: ['fire', 'brigade', 'rescue', 'फायर', 'दमकल', 'ફાયર', 'અગ્નિશામક'] },
  { concept: 'repair_depot', patterns: ['depot', 'repair', 'squad', 'maintenance', 'मरम्मत', 'डिपो', 'સમારકામ', 'ડેપો'] },
  { concept: 'north', patterns: ['north', 'northern', 'e-01', 'उत्तरी', 'उत्तर', 'ઉત્તર'] },
  { concept: 'central', patterns: ['central', 'near', 'e-02', 'w-02', 'केंद्रीय', 'पास', 'મધ્ય', 'પાસે'] },
  { concept: 'east', patterns: ['east', 'eastern', 'industrial', 'e-03', 'पूर्वी', 'પૂર્વ'] },
  { concept: 'south', patterns: ['south', 'southern', 'e-04', 'दक्षिण', 'दक्षिणी', 'દક્ષિણ'] },
  { concept: 'west', patterns: ['west', 'western', 'w-03', 'पश्चिम', 'પશ્ચિમ'] },
];

const VECTOR_DIM = 128;

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic cross-lingual lexical embedding (offline baseline ONLY).
 * Never claims to be Param 2.
 */
export function computeDeterministicLexicalVector(text: string): {
  vector: number[];
  matchedConcepts: string[];
} {
  const normalized = text.normalize('NFC').toLowerCase();
  const vec = new Float64Array(VECTOR_DIM);
  const matchedConcepts: string[] = [];

  // 1. Cross-lingual concept projection (first 64 dims)
  for (let i = 0; i < CROSS_LINGUAL_CONCEPTS.length; i++) {
    const entry = CROSS_LINGUAL_CONCEPTS[i];
    let hits = 0;
    for (const pat of entry.patterns) {
      if (normalized.includes(pat)) hits++;
    }
    if (hits > 0) {
      matchedConcepts.push(entry.concept);
      const isPrimaryAssetConcept = [
        'pump_station',
        'treatment',
        'reservoir',
        'substation',
        'diesel_backup',
        'hospital',
        'trauma',
        'dialysis',
        'cold_chain',
        'bridge',
        'road',
        'traffic',
        'telecom_exchange',
        'telecom_tower',
        'emergency_center',
        'fire_station',
        'repair_depot',
      ].includes(entry.concept);
      const weight = isPrimaryAssetConcept ? 3.2 : 1.6;
      const dimA = (i * 2) % 64;
      const dimB = (i * 2 + 17) % 64;
      vec[dimA] += weight * Math.min(2, hits);
      vec[dimB] += weight * 0.65;
    }
  }

  // 2. Token + char trigram hashing (dims 64..127)
  const tokens = normalized
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const tok of tokens) {
    const bucket = 64 + (fnv1aHash(tok) % 64);
    vec[bucket] += 0.6;
    for (let i = 0; i <= tok.length - 3; i++) {
      const gram = tok.slice(i, i + 3);
      const gBucket = 64 + (fnv1aHash(gram) % 64);
      vec[gBucket] += 0.2;
    }
  }

  // L2 Normalize
  let norm = 0;
  for (let i = 0; i < VECTOR_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const result = Array.from(vec, (v) => Number((v / norm).toFixed(5)));

  return { vector: result, matchedConcepts };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-9) return 0;
  return Number(Math.max(0, Math.min(1, dot / denom)).toFixed(4));
}

export function buildNodeIndexingText(node: InfraNode): string {
  return [
    node.code,
    node.name,
    node.category,
    ...node.multilingualAliases.en,
    ...node.multilingualAliases.hi,
    ...node.multilingualAliases.gu,
  ].join(' | ');
}

/**
 * Canonical rich semantic profile embedded by live BharatGen Param 2 (2048d) for fair cross-lingual
 * retrieval across all 22 Indian languages + English without biasing toward only 2 Indic aliases.
 */
export function buildParam2NodeProfileText(node: InfraNode): string {
  return `${node.name} (${node.code}, ${node.category} infrastructure). ${node.description} Key facility terms: ${node.multilingualAliases.en.join(', ')}.`;
}

export function rankCandidateNodesFromVectors(
  queryVector: number[],
  queryConcepts: string[],
  nodes: InfraNode[],
  nodeVectors: Map<string, { vector: number[]; concepts: string[] }>
): { candidates: FieldCandidateMatch[]; uncertainMatch: boolean } {
  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new Error('Semantic matching failed: query embedding vector is empty.');
  }

  const scored: FieldCandidateMatch[] = nodes.map((node) => {
    const ref = nodeVectors.get(node.id);
    if (!ref || !Array.isArray(ref.vector) || ref.vector.length === 0) {
      throw new Error(
        `Semantic matching failed: missing reference embedding vector for node ${node.id}.`
      );
    }
    if (ref.vector.length !== queryVector.length) {
      throw new Error(
        `Semantic matching failed: dimension mismatch for node ${node.id} (query ${queryVector.length}d vs reference ${ref.vector.length}d).`
      );
    }
    const sim = cosineSimilarity(queryVector, ref.vector);
    const sharedConcepts = queryConcepts.filter((c) => ref.concepts.includes(c));
    return {
      nodeId: node.id,
      nodeCode: node.code,
      nodeName: node.name,
      category: node.category,
      similarityScore: sim,
      matchedTerms: sharedConcepts,
    };
  });

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  const top1 = scored[0]?.similarityScore ?? 0;
  const top2 = scored[1]?.similarityScore ?? 0;
  const uncertainMatch = top1 < 0.35 || top1 - top2 < 0.045;

  return {
    candidates: scored.slice(0, 5),
    uncertainMatch,
  };
}

export interface ApiErrorPayload {
  error?: string;
  errorCode?: Param2ErrorCode;
}

export function formatFieldApiError(params: {
  endpoint: string;
  status?: number;
  errorCode?: Param2ErrorCode;
  serverMessage?: string;
  caughtError?: unknown;
  nonJsonBody?: boolean;
}): string {
  const { endpoint, status, errorCode, serverMessage, caughtError, nonJsonBody } = params;
  const detail = serverMessage ? ` (${serverMessage})` : '';

  if (caughtError !== undefined) {
    if (caughtError instanceof DOMException && caughtError.name === 'AbortError') {
      return `API timeout while calling ${endpoint}: request exceeded client timeout.`;
    }
    if (caughtError instanceof Error) {
      const lowerName = caughtError.name.toLowerCase();
      const lowerMsg = caughtError.message.toLowerCase();
      if (lowerName === 'aborterror' || lowerMsg.includes('timeout')) {
        return `API timeout while calling ${endpoint}: ${caughtError.message}`;
      }
      if (
        caughtError instanceof TypeError ||
        lowerMsg.includes('failed to fetch') ||
        lowerMsg.includes('networkerror') ||
        lowerMsg.includes('load failed') ||
        lowerMsg.includes('fetch')
      ) {
        return `Backend unavailable: could not connect to CASCADE server (${endpoint}). Verify the backend server is running.`;
      }
      return `Unexpected client error calling ${endpoint}: ${caughtError.message}`;
    }
    return `Backend unavailable: could not reach ${endpoint}.`;
  }

  switch (errorCode) {
    case 'auth_failed':
      return `Param 2 authentication failure${status ? ` (HTTP ${status})` : ''}: server API credentials were rejected${detail}.`;
    case 'access_expired':
      return `Param 2 API access expired or unavailable${status ? ` (HTTP ${status})` : ''}: the configured key or event access window is no longer active${detail}.`;
    case 'timeout':
      return `API timeout${status ? ` (HTTP ${status})` : ''}: Param 2 embedding endpoint did not respond in time${detail}.`;
    case 'invalid_response':
      return `Invalid embedding response${status ? ` (HTTP ${status})` : ''}: endpoint returned a malformed or mismatched embedding payload${detail}.`;
    case 'semantic_matching_failed':
      return `Semantic matching failure${status ? ` (HTTP ${status})` : ''}: could not score infrastructure candidates from embeddings${detail}.`;
    case 'unconfigured':
      return `Param 2 credentials are not configured on the server${detail}.`;
    case 'network_unreachable':
      return `Param 2 endpoint unreachable from backend${detail}.`;
    case 'http_4xx':
      return `HTTP ${status ?? 400} client error from ${endpoint}${detail}.`;
    case 'http_5xx':
      return `HTTP ${status ?? 500} server error from ${endpoint}${detail}.`;
    default:
      break;
  }

  if (nonJsonBody) {
    if (status === 504 || status === 408) {
      return `API timeout (HTTP ${status}): gateway timed out waiting for ${endpoint}.`;
    }
    if (status === 502 || status === 503) {
      return `Backend unavailable (HTTP ${status}): CASCADE server or upstream gateway is unavailable at ${endpoint}.`;
    }
    if (status === 401) {
      return `Param 2 authentication failure (HTTP 401) at ${endpoint}.`;
    }
    if (status === 403 || status === 410) {
      return `Param 2 API access expired or unavailable (HTTP ${status}) at ${endpoint}.`;
    }
    if (status !== undefined && status >= 400 && status < 500) {
      return `HTTP ${status} client error from ${endpoint} (non-JSON response).`;
    }
    if (status !== undefined && status >= 500) {
      return `HTTP ${status} server error from ${endpoint} (non-JSON response).`;
    }
    return `Invalid embedding response: ${endpoint} returned a non-JSON payload.`;
  }

  if (status !== undefined) {
    if (status === 401) {
      return `Param 2 authentication failure (HTTP 401)${detail}.`;
    }
    if (status === 403 || status === 410) {
      return `Param 2 API access expired or unavailable (HTTP ${status})${detail}.`;
    }
    if (status === 408 || status === 504) {
      return `API timeout (HTTP ${status})${detail}.`;
    }
    if (status >= 400 && status < 500) {
      return `HTTP ${status} client error from ${endpoint}${detail}.`;
    }
    if (status >= 500) {
      return `HTTP ${status} server error from ${endpoint}${detail}.`;
    }
  }

  return serverMessage ?? `Request to ${endpoint} failed.`;
}

export async function readFieldApiResponse<T extends ApiErrorPayload>(
  res: Response,
  endpoint: string
): Promise<{ ok: true; data: T } | { ok: false; errorMessage: string; errorCode?: Param2ErrorCode }> {
  const rawText = await res.text();
  let parsed: T | null = null;
  if (rawText.trim().length > 0) {
    try {
      const candidate = JSON.parse(rawText) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as T;
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    return {
      ok: false,
      errorMessage: formatFieldApiError({
        endpoint,
        status: res.status,
        nonJsonBody: true,
      }),
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      errorCode: parsed.errorCode,
      errorMessage: formatFieldApiError({
        endpoint,
        status: res.status,
        errorCode: parsed.errorCode,
        serverMessage: parsed.error,
      }),
    };
  }

  return { ok: true, data: parsed };
}

export function computeRetrievalEvaluationMetrics(
  samples: EvaluationBenchmarkSample[],
  rankingsBySampleId: Map<string, FieldCandidateMatch[]>,
  provider: 'param2_live' | 'offline_lexical_baseline'
): RetrievalEvaluationSummary {
  const languages = Array.from(
    new Set<SupportedLanguage>(samples.map((s) => s.language))
  );
  const sampleResults = samples.map((s) => {
    const ranked = rankingsBySampleId.get(s.id) ?? [];
    const top1 = ranked[0]?.nodeId ?? '';
    const top3 = ranked.slice(0, 3).map((r) => r.nodeId);
    const rankIdx = ranked.findIndex((r) => r.nodeId === s.expectedNodeId);
    const rr = rankIdx >= 0 ? 1 / (rankIdx + 1) : 0;

    return {
      sampleId: s.id,
      language: s.language,
      expectedNodeId: s.expectedNodeId,
      predictedTop1: top1,
      top3,
      top1Score: ranked[0]?.similarityScore ?? 0,
      correctAt1: top1 === s.expectedNodeId,
      correctAt3: top3.includes(s.expectedNodeId),
      reciprocalRank: Number(rr.toFixed(3)),
    };
  });

  const summarize = (items: typeof sampleResults) => {
    const n = Math.max(1, items.length);
    const p1 = items.filter((x) => x.correctAt1).length / n;
    const r3 = items.filter((x) => x.correctAt3).length / n;
    const mrr = items.reduce((s, x) => s + x.reciprocalRank, 0) / n;
    return {
      count: items.length,
      precisionAt1: Number((p1 * 100).toFixed(1)),
      recallAt3: Number((r3 * 100).toFixed(1)),
      mrr: Number(mrr.toFixed(3)),
      incorrectMatchRate: Number(((1 - p1) * 100).toFixed(1)),
    };
  };

  const byLanguage: RetrievalEvaluationSummary['byLanguage'] = {};
  for (const lang of languages) {
    byLanguage[lang] = summarize(sampleResults.filter((x) => x.language === lang));
  }

  return {
    totalSamples: sampleResults.length,
    byLanguage,
    overall: summarize(sampleResults),
    provider,
    sampleResults,
  };
}
