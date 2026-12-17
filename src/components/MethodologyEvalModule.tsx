import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  formatFieldApiError,
  readFieldApiResponse,
} from '../engine/fieldIntelligence.ts';
import type {
  Param2ErrorCode,
  RetrievalEvaluationSummary,
} from '../engine/types.ts';
import {
  demoHighlightClass,
  PageDemoBar,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import { PageHeader } from './WorkflowChrome.tsx';
import { Param2AuditDashboard } from './Param2AuditDashboard.tsx';

interface MethodologyEvalModuleProps {
  nodeCount: number;
  edgeCount: number;
  onReturnToOverview: () => void;
}

export const MethodologyEvalModule: React.FC<MethodologyEvalModuleProps> = ({
  nodeCount,
  edgeCount,
  onReturnToOverview,
}) => {
  const [evalSummary, setEvalSummary] =
    useState<RetrievalEvaluationSummary | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunEvaluation = async () => {
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/field/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'all23' }),
      });
      const parsed = await readFieldApiResponse<{
        summary?: RetrievalEvaluationSummary;
        error?: string;
        errorCode?: Param2ErrorCode;
      }>(res, '/api/field/evaluate');
      if (!parsed.ok) {
        setErrorMsg(parsed.errorMessage);
        return;
      }
      if (!parsed.data.summary) {
        setErrorMsg(
          formatFieldApiError({
            endpoint: '/api/field/evaluate',
            status: res.status,
            errorCode: 'invalid_response',
            serverMessage: 'Missing evaluation summary in response payload.',
          })
        );
        return;
      }
      setEvalSummary(parsed.data.summary);
    } catch (err) {
      setErrorMsg(
        formatFieldApiError({
          endpoint: '/api/field/evaluate',
          caughtError: err,
        })
      );
    } finally {
      setEvaluating(false);
    }
  };

  const demoBeats: PageDemoBeat[] = useMemo(
    () => [
      {
        id: 'meth-purpose',
        title: 'Transparent Engineering Methodology',
        description:
          'Methodology & Evaluation documents the exact deterministic equations, optimization objectives, and synthetic data boundaries behind every CASCADE calculation.',
        readout: `${nodeCount} assets · ${edgeCount} directed links`,
        highlightTarget: 'equations',
        placement: 'bottom',
      },
      {
        id: 'meth-optimization',
        title: 'Recovery & Criticality Formulation',
        description:
          'Review how CASCADE weights single-node cascade loss, population impact, Brandes centrality, and marginal Essential Service Availability when sequencing repairs.',
        readout: '100% deterministic simulation & optimization',
        highlightTarget: 'equations',
        placement: 'bottom',
      },
      {
        id: 'meth-benchmark',
        title: 'Live Multilingual Retrieval Evaluation',
        description:
          'Click Run Benchmark Evaluation to execute a real server-side BharatGen Param 2 retrieval benchmark across all 22 Indian languages plus English and inspect Precision@1, Recall@3, and MRR.',
        readout: evalSummary
          ? `P@1 ${evalSummary.overall.precisionAt1.toFixed(1)}% · R@3 ${evalSummary.overall.recallAt3.toFixed(1)}%`
          : '23-language live benchmark ready',
        highlightTarget: 'benchmark',
        placement: 'top',
      },
      {
        id: 'meth-trust',
        title: 'Auditable Decision Support',
        description:
          'By separating deterministic infrastructure physics from strictly scoped Param 2 field retrieval, CASCADE keeps every urban recovery recommendation explainable and verifiable.',
        readout: 'No black-box simulation predictions',
        highlightTarget: 'header',
        placement: 'bottom',
      },
    ],
    [nodeCount, edgeCount, evalSummary]
  );

  const demo = usePageDemo({
    pageId: 'methodology',
    beats: demoBeats,
  });

  return (
    <div className="space-y-6">
      <div
        data-demo-target="header"
        className={`rounded-md ${demoHighlightClass(
          demo.isHighlighted('header')
        )}`}
      >
        <PageHeader
          title="Methodology & Evaluation"
          description="Deterministic cascade equations, recovery scoring formulation, synthetic dataset boundaries, and live multilingual retrieval benchmarks."
          onReplayDemo={demo.replayDemo}
          demoActive={demo.isActive}
          actions={
            <button
              type="button"
              onClick={onReturnToOverview}
              className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#77796E]" />
              Overview
            </button>
          }
        />
      </div>

      <PageDemoBar
        pageTitle="Methodology & Evaluation"
        purpose="Inspect the mathematical equations and live retrieval benchmarks that govern CASCADE."
        demo={demo}
        beats={demoBeats}
      />

      {/* Core Mathematical Formulation */}
      <section
        data-demo-target="equations"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#ECEAE0] ${demoHighlightClass(
          demo.isHighlighted('equations')
        )}`}
      >
        <div className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-medium text-[#292D25]">
            Dependency Cascade Equations
          </h2>
          <p className="leading-relaxed text-[#77796E]">
            Directed graph G = (V, E) with |V| = {nodeCount} assets across 6
            sectors and |E| = {edgeCount} weighted dependency links. For each
            dependency type d entering node v:
          </p>
          <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3 font-mono text-[11px] text-[#292D25]">
            S_d(v, t) = min(1, Σ_(u→v ∈ d) w_uv · A(u, t-1)) + backup(v, t)
          </div>
          <p className="leading-relaxed text-[#77796E]">
            Node availability combines physical health with multiplicative input
            satisfaction and temporal buffer inertia lag.
          </p>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-medium text-[#292D25]">
            Recovery &amp; Criticality Scoring
          </h2>
          <p className="leading-relaxed text-[#77796E]">
            Criticality weights single-node cascade loss (35%), peak population
            disruption (25%), critical facilities impacted (20%), Brandes
            betweenness centrality (10%), and path redundancy deficit (10%).
          </p>
          <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3 font-mono text-[11px] text-[#3F6E4F]">
            CASCADE = argmax_schedule Σ_t ESA(t) s.t. crews, spares, capex, road
            access
          </div>
          <p className="leading-relaxed text-[#77796E]">
            Evaluates marginal Essential Service Availability (ESA) delta at
            every dispatch decision rather than naive FCFS or HDF sorting.
          </p>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-medium text-[#292D25]">
            Synthetic Scope &amp; Param 2 Role
          </h2>
          <p className="leading-relaxed text-[#77796E]">
            Navapur (&ldquo;synthetic Indian city dataset&rdquo;) capacities,
            demand profiles, and repair costs are modeled benchmarks — not live
            utility SCADA feeds.
          </p>
          <p className="leading-relaxed text-[#77796E]">
            BharatGen Param 2 Embedding is scoped strictly to 22 Indian
            languages + English incident-to-node vector retrieval with mandatory
            human confirmation; simulation and optimisation remain 100%
            deterministic.
          </p>
        </div>
      </section>

      {/* Multilingual Retrieval Benchmark */}
      <section
        data-demo-target="benchmark"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
          demo.isHighlighted('benchmark')
        )}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-[#292D25]">
              Multilingual Retrieval Benchmark
            </h2>
            <p className="text-xs text-[#77796E]">
              Precision@1, Recall@3, and MRR across all 22 Indian languages plus
              English ground-truth incident reports via BharatGen Param 2
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunEvaluation()}
            disabled={evaluating}
            className="rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {evaluating ? 'Running Benchmark...' : 'Run Benchmark Evaluation'}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded border border-[#E4BEBC] bg-[#F9ECEB] px-3 py-2 text-xs text-[#A83E3B]">
            {errorMsg}
          </div>
        )}

        {evalSummary ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#DCD9CE] font-sans text-[11px] text-[#77796E]">
                  <th className="py-2 pr-3 font-medium">Language Slice</th>
                  <th className="py-2 pr-3 text-right font-medium">Samples</th>
                  <th className="py-2 pr-3 text-right font-medium">P@1</th>
                  <th className="py-2 pr-3 text-right font-medium">R@3</th>
                  <th className="py-2 text-right font-medium">MRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {Object.entries(evalSummary.byLanguage).map(([lang, m]) => {
                  if (!m) return null;
                  return (
                    <tr key={lang}>
                      <td className="py-2 pr-3 font-semibold text-[#292D25]">
                        {lang.toUpperCase()}
                      </td>
                      <td className="py-2 pr-3 text-right text-[#77796E]">
                        {m.count}
                      </td>
                      <td className="py-2 pr-3 text-right text-[#3F6E4F]">
                        {m.precisionAt1.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-3 text-right text-[#292D25]">
                        {m.recallAt3.toFixed(1)}%
                      </td>
                      <td className="py-2 text-right text-[#292D25]">
                        {m.mrr.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#ECEEE4] font-semibold">
                  <td className="py-2 pr-3 text-[#292D25]">OVERALL</td>
                  <td className="py-2 pr-3 text-right text-[#292D25]">
                    {evalSummary.totalSamples}
                  </td>
                  <td className="py-2 pr-3 text-right text-[#3F6E4F]">
                    {evalSummary.overall.precisionAt1.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 text-right text-[#292D25]">
                    {evalSummary.overall.recallAt3.toFixed(1)}%
                  </td>
                  <td className="py-2 text-right text-[#292D25]">
                    {evalSummary.overall.mrr.toFixed(3)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-4 py-6 text-center text-xs text-[#77796E]">
            Run the benchmark to compute live Precision@1, Recall@3, and MRR
            across all 22 Indian languages plus English.
          </div>
        )}
      </section>

      {/* BharatGen Param 2 — 23-Language Live Compatibility Audit */}
      <Param2AuditDashboard />
    </div>
  );
};
