import React, { useState } from 'react';
import { BarChart3, BookOpen, CheckCircle2, Cpu } from 'lucide-react';
import type { RetrievalEvaluationSummary } from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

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
  const [evalSummary, setEvalSummary] = useState<RetrievalEvaluationSummary | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunEvaluation = async () => {
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/field/evaluate', { method: 'POST' });
      const json = (await res.json()) as {
        summary?: RetrievalEvaluationSummary;
        error?: string;
      };
      if (!res.ok || !json.summary) {
        setErrorMsg(json.error ?? 'Failed to execute retrieval evaluation.');
        return;
      }
      setEvalSummary(json.summary);
    } catch {
      setErrorMsg('Unable to reach backend retrieval evaluation endpoint.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="RECORDS · METHODOLOGY & EVALUATION"
        title="Mathematical Model, Assumptions & Retrieval Evaluation"
        whatItDoes="Documents the exact cascade equations, criticality scoring weights, optimisation constraints, synthetic boundaries, and multilingual retrieval accuracy."
        whyNeeded="Ensures engineering transparency, honest scientific disclosure, and verifiable benchmark evaluation for reviewers."
        whatToDo="Review the deterministic mathematical formulation below and optionally run the live 18-report EN/HI/GU retrieval benchmark."
        nextStepLabel="Return to Overview Dashboard"
        onNextStep={onReturnToOverview}
      />

      {/* Core Mathematical Formulation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <BookOpen className="h-4 w-4 text-cyan-400" />
            1. Dependency Cascade Equations
          </div>
          <p className="leading-relaxed text-slate-400">
            Directed graph G = (V, E) with |V| = {nodeCount} assets across 6 sectors and |E| = {edgeCount} weighted dependency links. For each dependency type d entering node v:
          </p>
          <div className="rounded border border-slate-800 bg-[#080D15] p-3 font-mono text-[11px] text-cyan-300">
            S_d(v, t) = min(1, Σ_(u→v ∈ d) w_uv · A(u, t-1)) + backup(v, t)
          </div>
          <p className="leading-relaxed text-slate-400">
            Node target availability combines physical health with multiplicative input satisfaction and temporal buffer inertia lag.
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Cpu className="h-4 w-4 text-emerald-400" />
            2. Recovery &amp; Criticality Scoring
          </div>
          <p className="leading-relaxed text-slate-400">
            Criticality weights single-node cascade loss (35%), peak population disruption (25%), impacted critical facilities (20%), Brandes betweenness centrality (10%), and path redundancy deficit (10%).
          </p>
          <div className="rounded border border-slate-800 bg-[#080D15] p-3 font-mono text-[11px] text-emerald-300">
            CASCADE = argmax_schedule Σ_t ESA(t) s.t. crews, spares, capex, road access
          </div>
          <p className="leading-relaxed text-slate-400">
            Evaluates marginal Essential Service Availability (ESA) delta at every crew dispatch decision rather than naive FCFS/HDF sorting.
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <CheckCircle2 className="h-4 w-4 text-amber-400" />
            3. Synthetic Scope &amp; Param 2 Role
          </div>
          <p className="leading-relaxed text-slate-400">
            Navapur (&ldquo;synthetic Indian city dataset&rdquo;) capacities, demand profiles, and repair costs are modeled benchmarks — not live utility SCADA feeds.
          </p>
          <p className="leading-relaxed text-slate-400">
            BharatGen Param 2 Embedding is scoped strictly to EN/HI/GU incident-to-node vector retrieval with mandatory human confirmation; simulation and optimization remain 100% deterministic.
          </p>
        </div>
      </div>

      {/* Live Multilingual Benchmark Verification */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <BarChart3 className="h-4 w-4 text-cyan-400" />
              Param 2 &amp; Lexical Retrieval Benchmark Evaluation
            </h2>
            <p className="text-xs text-slate-400">
              Measures Precision@1, Recall@3, MRR, and Error Rate across 18 English, Hindi, and Gujarati ground-truth incident reports
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunEvaluation()}
            disabled={evaluating}
            className="rounded-md bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {evaluating ? 'Running Benchmark...' : 'Run Benchmark Evaluation'}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {evalSummary ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            {(['en', 'hi', 'gu'] as const).map((lang) => {
              const m = evalSummary.byLanguage[lang];
              return (
                <div
                  key={lang}
                  className="rounded border border-slate-800 bg-[#0B111B] p-3 font-mono"
                >
                  <div className="font-semibold text-cyan-400">
                    {lang.toUpperCase()} ({m.count} samples)
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-slate-300 tabular-nums">
                    <div>P@1: {m.precisionAt1.toFixed(1)}%</div>
                    <div>R@3: {m.recallAt3.toFixed(1)}%</div>
                    <div>MRR: {m.mrr.toFixed(3)}</div>
                  </div>
                </div>
              );
            })}
            <div className="rounded border border-cyan-500/40 bg-[#0B111B] p-3 font-mono">
              <div className="font-semibold text-emerald-400">
                OVERALL ({evalSummary.totalSamples})
              </div>
              <div className="mt-1.5 space-y-0.5 text-slate-200 tabular-nums">
                <div>P@1: {evalSummary.overall.precisionAt1.toFixed(1)}%</div>
                <div>R@3: {evalSummary.overall.recallAt3.toFixed(1)}%</div>
                <div>MRR: {evalSummary.overall.mrr.toFixed(3)}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded border border-slate-800 bg-[#0B111B] px-4 py-6 text-center text-xs text-slate-400">
            Click &ldquo;Run Benchmark Evaluation&rdquo; to compute live Precision@1, Recall@3, and MRR metrics across EN, HI, and GU test reports.
          </div>
        )}
      </div>
    </div>
  );
};
