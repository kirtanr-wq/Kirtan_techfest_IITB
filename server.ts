import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createInitialCityNodes } from './src/engine/cityNetwork.ts';
import {
  MULTILINGUAL_BENCHMARK,
  buildNodeIndexingText,
  computeDeterministicLexicalVector,
  computeRetrievalEvaluationMetrics,
  rankCandidateNodesFromVectors,
} from './src/engine/fieldIntelligence.ts';
import type {
  FieldCandidateMatch,
  FieldIncidentRecord,
  SupportedLanguage,
} from './src/engine/types.ts';
import {
  checkParam2LiveStatus,
  generateParam2Embeddings,
  getParam2Status,
} from './server/param2Adapter.ts';
import {
  readStore,
  writeStore,
  type SavedExperimentRecord,
  type SimulationHistoryEntry,
} from './server/store.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const cityNodes = createInitialCityNodes();

  // Precompute deterministic lexical vectors for baseline fallback
  const lexicalNodeVectors = new Map<string, { vector: number[]; concepts: string[] }>();
  for (const node of cityNodes) {
    const lex = computeDeterministicLexicalVector(buildNodeIndexingText(node));
    lexicalNodeVectors.set(node.id, {
      vector: lex.vector,
      concepts: lex.matchedConcepts,
    });
  }

  // Health & Param 2 Status
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'cascade-v2' });
  });

  app.get('/api/param2/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = await checkParam2LiveStatus();
    res.json(status);
  });

  // Multilingual Field Intelligence: Analyze report via Param 2 (or explicit offline baseline)
  app.post('/api/field/analyze', async (req, res) => {
    const body = req.body as { reportText?: unknown; language?: unknown };
    const reportText = typeof body.reportText === 'string' ? body.reportText.trim() : '';
    const language: SupportedLanguage =
      body.language === 'hi' || body.language === 'gu' || body.language === 'en'
        ? body.language
        : 'en';

    if (reportText.length < 3 || reportText.length > 1000) {
      res.status(400).json({
        error: 'Report text must be between 3 and 1000 characters.',
      });
      return;
    }

    const param2Status = getParam2Status();
    let provider: 'param2_live' | 'offline_lexical_baseline' = 'offline_lexical_baseline';
    let param2Available = false;
    let param2Notice: string | undefined;
    let embeddingVector: number[] = [];
    let candidates: FieldCandidateMatch[] = [];
    let uncertainMatch = true;

    if (param2Status.configured) {
      const textsToEmbed = [reportText, ...cityNodes.map((n) => buildNodeIndexingText(n))];
      const p2Result = await generateParam2Embeddings(textsToEmbed);

      if (p2Result.success) {
        provider = 'param2_live';
        param2Available = true;
        embeddingVector = p2Result.embeddings[0];
        const liveNodeMap = new Map<string, { vector: number[]; concepts: string[] }>();
        cityNodes.forEach((n, idx) => {
          liveNodeMap.set(n.id, {
            vector: p2Result.embeddings[idx + 1],
            concepts: [],
          });
        });
        const ranked = rankCandidateNodesFromVectors(
          embeddingVector,
          [],
          cityNodes,
          liveNodeMap
        );
        candidates = ranked.candidates;
        uncertainMatch = ranked.uncertainMatch;
      } else {
        param2Notice = p2Result.error;
      }
    } else {
      param2Notice = param2Status.notice;
    }

    // Explicit fallback ONLY when Param 2 is unavailable/unconfigured
    if (!param2Available) {
      const lex = computeDeterministicLexicalVector(reportText);
      embeddingVector = lex.vector;
      const ranked = rankCandidateNodesFromVectors(
        lex.vector,
        lex.matchedConcepts,
        cityNodes,
        lexicalNodeVectors
      );
      candidates = ranked.candidates;
      uncertainMatch = ranked.uncertainMatch;
    }

    const record: FieldIncidentRecord = {
      id: `INC-${Date.now().toString(36).toUpperCase()}`,
      reportText,
      language,
      timestamp: new Date().toISOString(),
      provider,
      param2Available,
      param2Notice,
      embeddingDimensions: embeddingVector.length,
      embeddingPreview: embeddingVector.slice(0, 8),
      candidates,
      uncertainMatch,
      confirmedNodeId: null,
      confirmationStatus: 'PENDING_CONFIRMATION',
      injectedIntoSimulation: false,
    };

    const store = readStore();
    store.incidents = [record, ...store.incidents].slice(0, 40);
    writeStore(store);

    res.json({ record });
  });

  app.post('/api/field/confirm', (req, res) => {
    const body = req.body as {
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
      res.status(404).json({ error: 'Incident record not found.' });
      return;
    }

    if (
      confirmedNodeId !== null &&
      !cityNodes.some((n) => n.id === confirmedNodeId)
    ) {
      res.status(400).json({ error: 'Invalid infrastructure node ID.' });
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

  app.post('/api/field/evaluate', async (_req, res) => {
    const param2Status = getParam2Status();
    const rankingsBySampleId = new Map<string, FieldCandidateMatch[]>();
    let provider: 'param2_live' | 'offline_lexical_baseline' = 'offline_lexical_baseline';
    let notice: string | undefined = param2Status.notice;

    if (param2Status.configured) {
      const texts = [
        ...MULTILINGUAL_BENCHMARK.map((s) => s.reportText),
        ...cityNodes.map((n) => buildNodeIndexingText(n)),
      ];
      const p2 = await generateParam2Embeddings(texts);
      if (p2.success) {
        provider = 'param2_live';
        notice = undefined;
        const liveNodeMap = new Map<string, { vector: number[]; concepts: string[] }>();
        const offset = MULTILINGUAL_BENCHMARK.length;
        cityNodes.forEach((n, idx) => {
          liveNodeMap.set(n.id, { vector: p2.embeddings[offset + idx], concepts: [] });
        });
        MULTILINGUAL_BENCHMARK.forEach((sample, idx) => {
          const ranked = rankCandidateNodesFromVectors(
            p2.embeddings[idx],
            [],
            cityNodes,
            liveNodeMap
          );
          rankingsBySampleId.set(sample.id, ranked.candidates);
        });
      } else {
        notice = p2.error;
      }
    }

    if (provider === 'offline_lexical_baseline') {
      for (const sample of MULTILINGUAL_BENCHMARK) {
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
      MULTILINGUAL_BENCHMARK,
      rankingsBySampleId,
      provider
    );
    res.json({ summary, notice });
  });

  // Simulation History Persistence
  app.get('/api/history', (_req, res) => {
    const store = readStore();
    res.json({ history: store.simulationHistory });
  });

  app.post('/api/history', (req, res) => {
    const entry = req.body as Partial<SimulationHistoryEntry>;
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
    const body = req.body as Partial<SavedExperimentRecord>;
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

  // Frontend Vite Dev Middleware or Static Production Build
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CASCADE V2 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CASCADE server:', err);
  process.exit(1);
});
