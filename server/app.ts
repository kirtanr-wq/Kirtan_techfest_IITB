import express from 'express';
import { createInitialCityNodes } from '../src/engine/cityNetwork.ts';
import {
  ALL_23_LANGUAGE_BENCHMARK,
  MULTILINGUAL_BENCHMARK,
  buildNodeIndexingText,
  buildParam2NodeProfileText,
  computeDeterministicLexicalVector,
  computeRetrievalEvaluationMetrics,
  rankCandidateNodesFromVectors,
} from '../src/engine/fieldIntelligence.ts';
import { detectReportLanguage } from '../src/engine/languages.ts';
import type {
  FieldCandidateMatch,
  FieldIncidentRecord,
  Param2ErrorCode,
} from '../src/engine/types.ts';
import {
  readSavedAuditReport,
  runParam2MultilingualAudit,
} from './multilingualAudit.ts';
import {
  checkParam2LiveStatus,
  generateParam2Embeddings,
  getParam2Status,
} from './param2Adapter.ts';
import {
  getStorePersistenceInfo,
  readStore,
  writeStore,
  type SavedExperimentRecord,
  type SimulationHistoryEntry,
} from './store.ts';

export interface CreateApiAppOptions {
  /** Local server port for self-invoking audit Phase 4 when running as a standalone Node server. */
  localPort?: number;
  /** True when mounted inside a serverless runtime (e.g. Vercel). */
  serverless?: boolean;
}

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const app = express();
  const isServerless =
    options.serverless ??
    Boolean(
      process.env.VERCEL ||
        process.env.VERCEL_ENV ||
        process.env.AWS_LAMBDA_FUNCTION_NAME
    );

  // Guard against serverless runtimes that eagerly pre-parse req.body before Express middleware
  app.use((req, _res, next) => {
    const maybeParsed = req as express.Request & { _body?: boolean };
    if (
      Object.prototype.hasOwnProperty.call(maybeParsed, 'body') &&
      maybeParsed.body !== undefined &&
      !maybeParsed._body
    ) {
      maybeParsed._body = true;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const cityNodes = createInitialCityNodes();

  // Precompute deterministic lexical vectors for explicit offline fallback ONLY
  const lexicalNodeVectors = new Map<string, { vector: number[]; concepts: string[] }>();
  for (const node of cityNodes) {
    const lex = computeDeterministicLexicalVector(buildNodeIndexingText(node));
    lexicalNodeVectors.set(node.id, {
      vector: lex.vector,
      concepts: lex.matchedConcepts,
    });
  }

  // Cache genuine live Param 2 embeddings for the 24 static city nodes (keyed by endpoint + model).
  // Never caches offline lexical vectors or failed API calls.
  let cachedLiveNodeEmbeddings: {
    cacheKey: string;
    dimensions: number;
    vectors: Map<string, { vector: number[]; concepts: string[] }>;
  } | null = null;

  const getOrFetchLiveCityNodeEmbeddings = async (
    cacheKey: string
  ): Promise<
    | { ok: true; vectors: Map<string, { vector: number[]; concepts: string[] }> }
    | { ok: false; error: string; errorCode?: Param2ErrorCode }
  > => {
    if (cachedLiveNodeEmbeddings && cachedLiveNodeEmbeddings.cacheKey === cacheKey) {
      return { ok: true, vectors: cachedLiveNodeEmbeddings.vectors };
    }
    const nodeTexts = cityNodes.map((n) => buildParam2NodeProfileText(n));
    const nodeResult = await generateParam2Embeddings(nodeTexts);
    if (!nodeResult.success) {
      return {
        ok: false,
        errorCode: nodeResult.errorCode,
        error: nodeResult.error ?? 'Failed to fetch live Param 2 node embeddings.',
      };
    }
    const vectors = new Map<string, { vector: number[]; concepts: string[] }>();
    cityNodes.forEach((n, idx) => {
      vectors.set(n.id, {
        vector: nodeResult.embeddings[idx],
        concepts: lexicalNodeVectors.get(n.id)?.concepts ?? [],
      });
    });
    cachedLiveNodeEmbeddings = {
      cacheKey,
      dimensions: nodeResult.dimensions,
      vectors,
    };
    return { ok: true, vectors };
  };

  // Health & Param 2 Status
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'cascade-v2',
      runtime: isServerless ? 'vercel-serverless' : 'node-server',
      persistence: getStorePersistenceInfo(),
    });
  });

  app.get('/api/param2/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const status = await checkParam2LiveStatus();
      console.info(
        `[api/param2/status] configured=${status.configured} liveVerified=${status.liveVerified} status=${status.status} errorCode=${status.errorCode ?? 'none'} httpStatus=${status.httpStatus ?? 'none'}`
      );
      res.json(status);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to check Param 2 status.';
      console.error(`[api/param2/status] Unexpected failure: ${message}`);
      res.status(500).json({
        errorCode: 'http_5xx' satisfies Param2ErrorCode,
        error: message,
      });
    }
  });

  // Multilingual Field Intelligence: Analyze report in ANY of 22 Indian languages + English via live Param 2
  app.post('/api/field/analyze', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        reportText?: unknown;
        previewOnly?: unknown;
      };
      const rawReportText = typeof body.reportText === 'string' ? body.reportText : '';
      const trimmed = rawReportText.trim();
      const previewOnly = body.previewOnly === true;

      if (trimmed.length < 3 || trimmed.length > 1000) {
        res.status(400).json({
          errorCode: 'http_4xx' satisfies Param2ErrorCode,
          error: 'Report text must be between 3 and 1000 characters.',
        });
        return;
      }

      // Preserve the exact original Unicode text (punctuation, native scripts, mixed language)
      const reportText = rawReportText.trim();
      const detected = detectReportLanguage(reportText);

      const param2Status = getParam2Status();
      let provider: 'param2_live' | 'offline_lexical_baseline' = 'offline_lexical_baseline';
      let param2Available = false;
      let param2ErrorCode: Param2ErrorCode | undefined;
      let param2Notice: string | undefined;
      let embeddingVector: number[] = [];
      let candidates: FieldCandidateMatch[] = [];
      let uncertainMatch = true;

      // Extract domain concept terms strictly for human-readable "why matched" explanations
      const queryConcepts = computeDeterministicLexicalVector(reportText).matchedConcepts;

      if (param2Status.configured) {
        const cacheKey = `${param2Status.endpointHost ?? ''}|${param2Status.modelId ?? ''}|v2-semantic`;
        const [queryResult, nodeEmbeddingsResult] = await Promise.all([
          generateParam2Embeddings([reportText]),
          getOrFetchLiveCityNodeEmbeddings(cacheKey),
        ]);

        if (queryResult.success && nodeEmbeddingsResult.ok) {
          provider = 'param2_live';
          param2Available = true;
          embeddingVector = queryResult.embeddings[0];
          try {
            const ranked = rankCandidateNodesFromVectors(
              embeddingVector,
              queryConcepts,
              cityNodes,
              nodeEmbeddingsResult.vectors
            );
            candidates = ranked.candidates;
            uncertainMatch = ranked.uncertainMatch || !detected.supported;
          } catch (matchErr) {
            const matchMessage =
              matchErr instanceof Error
                ? matchErr.message
                : 'Semantic matching failed against Param 2 vectors.';
            console.error(
              `[api/field/analyze] Semantic matching failure (live): ${matchMessage}`
            );
            res.status(500).json({
              errorCode: 'semantic_matching_failed' satisfies Param2ErrorCode,
              error: matchMessage,
            });
            return;
          }
        } else {
          param2ErrorCode = !queryResult.success
            ? queryResult.errorCode ?? 'network_unreachable'
            : nodeEmbeddingsResult.ok
            ? undefined
            : nodeEmbeddingsResult.errorCode ?? 'network_unreachable';
          param2Notice = !queryResult.success
            ? queryResult.error
            : nodeEmbeddingsResult.ok
            ? undefined
            : nodeEmbeddingsResult.error;
        }
      } else {
        param2ErrorCode = param2Status.errorCode ?? 'unconfigured';
        param2Notice = param2Status.notice;
      }

      // Explicit fallback ONLY when Param 2 is unavailable/unconfigured
      if (!param2Available) {
        const lex = computeDeterministicLexicalVector(reportText);
        embeddingVector = lex.vector;
        try {
          const ranked = rankCandidateNodesFromVectors(
            lex.vector,
            lex.matchedConcepts,
            cityNodes,
            lexicalNodeVectors
          );
          candidates = ranked.candidates;
          uncertainMatch = ranked.uncertainMatch || !detected.supported;
        } catch (matchErr) {
          const matchMessage =
            matchErr instanceof Error
              ? matchErr.message
              : 'Semantic matching failed on lexical fallback vectors.';
          console.error(
            `[api/field/analyze] Semantic matching failure (fallback): ${matchMessage}`
          );
          res.status(500).json({
            errorCode: 'semantic_matching_failed' satisfies Param2ErrorCode,
            error: matchMessage,
          });
          return;
        }
      }

      if (!detected.supported) {
        const langNote = `Detected script (${detected.script}) is outside the 22 supported Indian languages + English; verify match carefully.`;
        param2Notice = param2Notice ? `${param2Notice} ${langNote}` : langNote;
      }

      const record: FieldIncidentRecord = {
        id: `${previewOnly ? 'DEMO' : 'INC'}-${Date.now().toString(36).toUpperCase()}`,
        reportText,
        language: detected.code,
        detectedLanguageName: detected.name,
        detectedScript: detected.script,
        languageConfidence: detected.confidence,
        isMixedLanguage: detected.isMixedLanguage,
        languageSupported: detected.supported,
        timestamp: new Date().toISOString(),
        provider,
        param2Available,
        param2ErrorCode,
        param2Notice,
        embeddingDimensions: embeddingVector.length,
        embeddingPreview: embeddingVector.slice(0, 8),
        candidates,
        uncertainMatch,
        confirmedNodeId: null,
        confirmationStatus: 'PENDING_CONFIRMATION',
        injectedIntoSimulation: false,
      };

      if (!previewOnly) {
        try {
          const store = readStore();
          store.incidents = [record, ...store.incidents].slice(0, 40);
          writeStore(store);
        } catch (storeErr) {
          console.warn(
            `[api/field/analyze] Failed to persist incident ${record.id}: ${storeErr instanceof Error ? storeErr.message : 'unknown store error'}`
          );
        }
      }

      console.info(
        `[api/field/analyze] id=${record.id} lang=${record.language} len=${reportText.length} provider=${provider} dim=${record.embeddingDimensions} top=${candidates[0]?.nodeCode ?? 'none'} errorCode=${param2ErrorCode ?? 'none'}`
      );

      res.json({ record });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error analyzing field report.';
      console.error(`[api/field/analyze] Unhandled error: ${message}`);
      res.status(500).json({
        errorCode: 'http_5xx' satisfies Param2ErrorCode,
        error: message,
      });
    }
  });

  app.post('/api/field/confirm', (req, res) => {
    const body = (req.body ?? {}) as {
      incidentId?: unknown;
      confirmedNodeId?: unknown;
      status?: unknown;
      injectedIntoSimulation?: unknown;
    };
    const incidentId = typeof body.incidentId === 'string' ? body.incidentId : '';
    const confirmedNodeId =
      typeof body.confirmedNodeId === 'string' ? body.confirmedNodeId : null;
    const status =
      body.status === 'CONFIRMED' || body.status === 'REJECTED'
        ? body.status
        : 'CONFIRMED';

    const store = readStore();
    const target = store.incidents.find((i) => i.id === incidentId);
    if (!target) {
      res.status(404).json({
        errorCode: 'http_4xx' satisfies Param2ErrorCode,
        error: isServerless
          ? 'Incident record not found in this serverless instance (ephemeral storage).'
          : 'Incident record not found.',
      });
      return;
    }

    if (
      confirmedNodeId !== null &&
      !cityNodes.some((n) => n.id === confirmedNodeId)
    ) {
      res.status(400).json({
        errorCode: 'http_4xx' satisfies Param2ErrorCode,
        error: 'Invalid infrastructure node ID.',
      });
      return;
    }

    target.confirmedNodeId = status === 'CONFIRMED' ? confirmedNodeId : null;
    target.confirmationStatus = status;
    if (typeof body.injectedIntoSimulation === 'boolean') {
      target.injectedIntoSimulation = body.injectedIntoSimulation;
    }
    writeStore(store);

    res.json({ record: target });
  });

  app.get('/api/field/incidents', (_req, res) => {
    const store = readStore();
    res.json({ incidents: store.incidents });
  });

  app.post('/api/field/evaluate', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { scope?: unknown };
      const samples =
        body.scope === 'core' ? MULTILINGUAL_BENCHMARK : ALL_23_LANGUAGE_BENCHMARK;
      const param2Status = getParam2Status();
      const rankingsBySampleId = new Map<string, FieldCandidateMatch[]>();
      let provider: 'param2_live' | 'offline_lexical_baseline' = 'offline_lexical_baseline';
      let notice: string | undefined = param2Status.notice;
      let errorCode: Param2ErrorCode | undefined = param2Status.errorCode;

      if (param2Status.configured) {
        const cacheKey = `${param2Status.endpointHost ?? ''}|${param2Status.modelId ?? ''}|v2-semantic`;
        const [sampleResult, nodeEmbeddingsResult] = await Promise.all([
          generateParam2Embeddings(samples.map((s) => s.reportText)),
          getOrFetchLiveCityNodeEmbeddings(cacheKey),
        ]);
        if (sampleResult.success && nodeEmbeddingsResult.ok) {
          provider = 'param2_live';
          notice = undefined;
          errorCode = undefined;
          try {
            samples.forEach((sample, idx) => {
              const ranked = rankCandidateNodesFromVectors(
                sampleResult.embeddings[idx],
                [],
                cityNodes,
                nodeEmbeddingsResult.vectors
              );
              rankingsBySampleId.set(sample.id, ranked.candidates);
            });
          } catch (matchErr) {
            const matchMessage =
              matchErr instanceof Error
                ? matchErr.message
                : 'Semantic matching failed during benchmark evaluation.';
            console.error(`[api/field/evaluate] Semantic matching failure: ${matchMessage}`);
            res.status(500).json({
              errorCode: 'semantic_matching_failed' satisfies Param2ErrorCode,
              error: matchMessage,
            });
            return;
          }
        } else {
          errorCode = !sampleResult.success
            ? sampleResult.errorCode ?? 'network_unreachable'
            : nodeEmbeddingsResult.ok
            ? undefined
            : nodeEmbeddingsResult.errorCode ?? 'network_unreachable';
          notice = !sampleResult.success
            ? sampleResult.error
            : nodeEmbeddingsResult.ok
            ? undefined
            : nodeEmbeddingsResult.error;
        }
      }

      if (provider === 'offline_lexical_baseline') {
        for (const sample of samples) {
          const lex = computeDeterministicLexicalVector(sample.reportText);
          const ranked = rankCandidateNodesFromVectors(
            lex.vector,
            lex.matchedConcepts,
            cityNodes,
            lexicalNodeVectors
          );
          rankingsBySampleId.set(sample.id, ranked.candidates);
        }
      }

      const summary = computeRetrievalEvaluationMetrics(
        samples,
        rankingsBySampleId,
        provider
      );
      console.info(
        `[api/field/evaluate] scope=${body.scope === 'core' ? 'core' : 'all23'} samples=${samples.length} provider=${provider} errorCode=${errorCode ?? 'none'} P@1=${summary.overall.precisionAt1}%`
      );
      res.json({ summary, notice, errorCode });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error evaluating retrieval.';
      console.error(`[api/field/evaluate] Unhandled error: ${message}`);
      res.status(500).json({
        errorCode: 'http_5xx' satisfies Param2ErrorCode,
        error: message,
      });
    }
  });

  // 23-Language BharatGen Param 2 Compatibility Audit (Phases 1-5)
  app.get('/api/field/audit', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const report = readSavedAuditReport();
    res.json({ report });
  });

  app.post('/api/field/audit/run', async (_req, res) => {
    try {
      const fieldApiBaseUrl =
        !isServerless && options.localPort
          ? `http://127.0.0.1:${options.localPort}`
          : undefined;
      const report = await runParam2MultilingualAudit({
        fieldApiBaseUrl,
        persist: true,
      });
      res.json({ report });
    } catch (err) {
      res.status(500).json({
        errorCode: 'http_5xx' satisfies Param2ErrorCode,
        error:
          err instanceof Error
            ? err.message
            : 'Failed to execute live 23-language Param 2 audit.',
      });
    }
  });

  // Simulation History Persistence
  app.get('/api/history', (_req, res) => {
    const store = readStore();
    res.json({ history: store.simulationHistory });
  });

  app.post('/api/history', (req, res) => {
    const entry = (req.body ?? {}) as Partial<SimulationHistoryEntry>;
    if (!entry.scenarioName || typeof entry.avgAvailability !== 'number') {
      res.status(400).json({ error: 'Invalid simulation history payload.' });
      return;
    }
    const saved: SimulationHistoryEntry = {
      id: entry.id || `SIM-${Date.now().toString(36).toUpperCase()}`,
      timestamp: entry.timestamp || new Date().toISOString(),
      scenarioName: String(entry.scenarioName).slice(0, 120),
      scenarioId: typeof entry.scenarioId === 'string' ? entry.scenarioId : undefined,
      faultCount: Number(entry.faultCount ?? 0),
      faultNodes: Array.isArray(entry.faultNodes) ? entry.faultNodes.map(String) : [],
      avgAvailability: Number(entry.avgAvailability),
      minAvailability: Number(entry.minAvailability ?? entry.avgAvailability),
      totalServiceLoss: Number(entry.totalServiceLoss ?? 0),
      bestStrategy: String(entry.bestStrategy ?? 'CASCADE'),
      cascadeAdvantagePct: Number(entry.cascadeAdvantagePct ?? 0),
      faults: Array.isArray(entry.faults) ? entry.faults : undefined,
      repairs: Array.isArray(entry.repairs) ? entry.repairs : undefined,
      portableGenerators: Array.isArray(entry.portableGenerators)
        ? entry.portableGenerators
            .filter(
              (g) =>
                g &&
                typeof g.nodeId === 'string' &&
                typeof g.startTick === 'number' &&
                typeof g.capacityBoost === 'number' &&
                typeof g.durationTicks === 'number'
            )
            .map((g) => ({
              nodeId: String(g.nodeId),
              startTick: Number(g.startTick),
              capacityBoost: Number(g.capacityBoost),
              durationTicks: Number(g.durationTicks),
            }))
        : undefined,
      generatorStatusSummary: Array.isArray(entry.generatorStatusSummary)
        ? entry.generatorStatusSummary.filter(
            (g) =>
              g &&
              typeof g.nodeId === 'string' &&
              typeof g.nodeCode === 'string' &&
              (g.status === 'ACTIVE' ||
                g.status === 'NO_LONGER_REQUIRED' ||
                g.status === 'UNAVAILABLE')
          )
        : undefined,
      horizonTicks: typeof entry.horizonTicks === 'number' ? entry.horizonTicks : undefined,
      currentTick: typeof entry.currentTick === 'number' ? entry.currentTick : undefined,
      activeStrategy:
        entry.activeStrategy === 'FCFS' ||
        entry.activeStrategy === 'HDF' ||
        entry.activeStrategy === 'CASCADE'
          ? entry.activeStrategy
          : undefined,
      constraints:
        entry.constraints && typeof entry.constraints === 'object'
          ? entry.constraints
          : undefined,
      selectedNodeId:
        typeof entry.selectedNodeId === 'string' ? entry.selectedNodeId : undefined,
      restoredNodesCount:
        typeof entry.restoredNodesCount === 'number'
          ? entry.restoredNodesCount
          : undefined,
      totalRepairCost:
        typeof entry.totalRepairCost === 'number' ? entry.totalRepairCost : undefined,
      totalRecoveryTime:
        typeof entry.totalRecoveryTime === 'number'
          ? entry.totalRecoveryTime
          : undefined,
      unmetDemandPct:
        typeof entry.unmetDemandPct === 'number' ? entry.unmetDemandPct : undefined,
    };
    const store = readStore();
    store.simulationHistory = [saved, ...store.simulationHistory].slice(0, 30);
    writeStore(store);
    res.json({ entry: saved, history: store.simulationHistory });
  });

  // Resilience Lab Saved Experiments
  app.get('/api/experiments', (_req, res) => {
    const store = readStore();
    res.json({ experiments: store.experiments });
  });

  app.post('/api/experiments', (req, res) => {
    const body = (req.body ?? {}) as Partial<SavedExperimentRecord>;
    if (!body.config || !body.outcome) {
      res.status(400).json({ error: 'Experiment config and outcome are required.' });
      return;
    }
    const record: SavedExperimentRecord = {
      config: body.config,
      outcome: body.outcome,
      savedAt: new Date().toISOString(),
    };
    const store = readStore();
    store.experiments = [record, ...store.experiments].slice(0, 20);
    writeStore(store);
    res.json({ experiments: store.experiments });
  });

  app.delete('/api/experiments/:id', (req, res) => {
    const targetId = req.params.id;
    const store = readStore();
    store.experiments = store.experiments.filter((e) => e.config.id !== targetId);
    writeStore(store);
    res.json({ experiments: store.experiments });
  });

  // Ensure /api routes always return structured JSON errors (never Express HTML error pages)
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (
        err instanceof SyntaxError &&
        'status' in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({
          errorCode: 'http_4xx' satisfies Param2ErrorCode,
          error: 'Invalid JSON payload in API request body.',
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unexpected internal API error.';
      console.error(`[api] Express error middleware: ${message}`);
      res.status(500).json({
        errorCode: 'http_5xx' satisfies Param2ErrorCode,
        error: message,
      });
    }
  );

  // Catch-all JSON 404 for unknown /api/* paths so API requests never fall through to SPA HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      errorCode: 'http_4xx' satisfies Param2ErrorCode,
      error: `API route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  return app;
}
