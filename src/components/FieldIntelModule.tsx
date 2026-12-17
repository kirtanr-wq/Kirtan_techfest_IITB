import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Languages,
  Send,
  XCircle,
} from 'lucide-react';
import type { Param2Status } from '../../server/param2Adapter.ts';
import type {
  FieldIncidentRecord,
  InfraNode,
  RetrievalEvaluationSummary,
  SupportedLanguage,
} from '../engine/types.ts';
import { ModuleContextBanner } from './WorkflowChrome.tsx';

interface FieldIntelModuleProps {
  nodes: InfraNode[];
  onInjectConfirmedFault: (nodeId: string, label: string) => void;
  onOpenDigitalTwin?: () => void;
}

const SAMPLE_REPORTS: Record<SupportedLanguage, string[]> = {
  en: [
    'The water pumping station near the central hospital has stopped receiving electricity.',
    'North grid 220kV substation main transformer tripped and transmission failed.',
    'Riverfront arterial bridge approach is flooded and closed to ambulances.',
  ],
  hi: [
    'केंद्रीय अस्पताल के पास पानी के पंपिंग स्टेशन को बिजली नहीं मिल रही है।',
    'उत्तरी ग्रिड सबस्टेशन के मुख्य ट्रांसफार्मर में खराबी से बिजली आपूर्ति बंद है।',
    'नदी के मुख्य पुल पर दरार आने से एम्बुलेंस का रास्ता बंद है।',
  ],
  gu: [
    'મધ્ય હોસ્પિટલ પાસેના પાણીના પમ્પિંગ સ્ટેશનને વીજળી મળી રહી નથી.',
    'ઉત્તર ગ્રીડ સબસ્ટેશનના મુખ્ય ટ્રાન્સફોર્મરમાં ખામી સર્જાતા વીજ પુરવઠો બંધ થયો છે.',
    'નદીનો મુખ્ય પુલ ક્ષતિગ્રસ્ત થવાથી એમ્બ્યુલન્સ વ્યવહાર બંધ છે.',
  ],
};

export const FieldIntelModule: React.FC<FieldIntelModuleProps> = ({
  nodes,
  onInjectConfirmedFault,
  onOpenDigitalTwin,
}) => {
  const [language, setLanguage] = useState<SupportedLanguage>('gu');
  const [reportText, setReportText] = useState<string>(SAMPLE_REPORTS.gu[0]);
  const [param2Status, setParam2Status] = useState<Param2Status | null>(null);
  const [incidents, setIncidents] = useState<FieldIncidentRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<FieldIncidentRecord | null>(null);
  const [selectedConfirmNodeId, setSelectedConfirmNodeId] = useState<string>('');
  const [evalSummary, setEvalSummary] = useState<RetrievalEvaluationSummary | null>(null);
  const [evalNotice, setEvalNotice] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshParam2Status = async () => {
    try {
      const stRes = await fetch('/api/param2/status', { cache: 'no-store' });
      if (stRes.ok) {
        setParam2Status((await stRes.json()) as Param2Status);
      }
    } catch {
      setErrorMsg('Unable to reach backend Param 2 status endpoint.');
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const [stRes, incRes] = await Promise.all([
          fetch('/api/param2/status', { cache: 'no-store' }),
          fetch('/api/field/incidents', { cache: 'no-store' }),
        ]);
        if (stRes.ok) {
          setParam2Status((await stRes.json()) as Param2Status);
        }
        if (incRes.ok) {
          const data = (await incRes.json()) as { incidents: FieldIncidentRecord[] };
          setIncidents(data.incidents);
          if (data.incidents.length > 0) {
            setActiveRecord(data.incidents[0]);
            setSelectedConfirmNodeId(
              data.incidents[0].confirmedNodeId ??
                data.incidents[0].candidates[0]?.nodeId ??
                'W-02'
            );
          }
        }
      } catch {
        setErrorMsg('Unable to reach backend field intelligence endpoints.');
      }
    })();
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/field/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportText, language }),
      });
      const json = (await res.json()) as {
        record?: FieldIncidentRecord;
        error?: string;
      };
      if (!res.ok || !json.record) {
        setErrorMsg(json.error ?? 'Failed to analyze field report.');
        return;
      }
      setActiveRecord(json.record);
      setSelectedConfirmNodeId(json.record.candidates[0]?.nodeId ?? 'W-02');
      setIncidents((prev) => [json.record!, ...prev]);
      if (
        (json.record.provider === 'param2_live') !==
        Boolean(param2Status?.liveVerified)
      ) {
        void refreshParam2Status();
      }
    } catch {
      setErrorMsg('Network error submitting report to Param 2 adapter.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = async (
    status: 'CONFIRMED' | 'REJECTED',
    injectSim: boolean
  ) => {
    if (!activeRecord) return;
    setConfirming(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/field/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incidentId: activeRecord.id,
          confirmedNodeId: status === 'CONFIRMED' ? selectedConfirmNodeId : null,
          status,
          injectedIntoSimulation: injectSim,
        }),
      });
      const json = (await res.json()) as {
        record?: FieldIncidentRecord;
        error?: string;
      };
      if (!res.ok || !json.record) {
        setErrorMsg(json.error ?? 'Failed to save confirmation.');
        return;
      }
      setActiveRecord(json.record);
      setIncidents((prev) =>
        prev.map((item) => (item.id === json.record!.id ? json.record! : item))
      );
      if (status === 'CONFIRMED' && injectSim && json.record.confirmedNodeId) {
        onInjectConfirmedFault(
          json.record.confirmedNodeId,
          `Field Report (${json.record.language.toUpperCase()}): ${json.record.reportText.slice(0, 48)}`
        );
      }
    } catch {
      setErrorMsg('Failed to persist human confirmation.');
    } finally {
      setConfirming(false);
    }
  };

  const handleRunEvaluation = async () => {
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/field/evaluate', { method: 'POST' });
      const json = (await res.json()) as {
        summary?: RetrievalEvaluationSummary;
        notice?: string;
        error?: string;
      };
      if (!res.ok || !json.summary) {
        setErrorMsg(json.error ?? 'Evaluation failed.');
        return;
      }
      setEvalSummary(json.summary);
      setEvalNotice(json.notice ?? null);
    } catch {
      setErrorMsg('Failed to execute retrieval benchmark.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="ANALYSIS · FIELD INTELLIGENCE"
        title="Multilingual Field Intelligence (Param 2)"
        whatItDoes="Maps incoming English, Hindi, and Gujarati field observations to exact Navapur infrastructure assets via semantic vector retrieval."
        whyNeeded="Allows operators to convert messy multilingual field reports into confirmed simulation faults without guessing node IDs."
        whatToDo="Submit or select a field report, inspect ranked candidates, and explicitly confirm before injecting into the Digital Twin."
        nextStepLabel={onOpenDigitalTwin ? 'Open City Digital Twin' : undefined}
        onNextStep={onOpenDigitalTwin}
      />

      {/* Param 2 Integration Status Notice */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-medium text-slate-200">
            BharatGen Param 2 Embedding Integration:{' '}
            <span
              className={`font-mono ${
                !param2Status
                  ? 'text-slate-400'
                  : param2Status.liveVerified && param2Status.status === 'ready'
                  ? 'text-emerald-400'
                  : param2Status.status === 'degraded'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {!param2Status
                ? 'CHECKING LIVE STATUS...'
                : param2Status.liveVerified && param2Status.status === 'ready'
                ? `Param 2 Connected (${param2Status.endpointHost} · ${param2Status.modelId ?? 'param2-embedding'})`
                : param2Status.status === 'degraded'
                ? 'Connection Error (Offline Lexical Baseline Active)'
                : 'Configuration Required (Offline Lexical Baseline Active)'}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-slate-400">
            <button
              type="button"
              onClick={() => void refreshParam2Status()}
              className="text-cyan-400 hover:text-cyan-300 underline-offset-2 hover:underline"
            >
              Refresh Status
            </button>
            <span>Backend-only · Zero LLM / Zero Gemini calls</span>
          </div>
        </div>
        {param2Status?.notice && (
          <p className="mt-1 text-slate-400">{param2Status.notice}</p>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Composer & Retrieval Results */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Field Report Submission */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <Languages className="h-4 w-4 text-cyan-400" />
              Multilingual Field Report
            </h2>
            <div className="flex items-center gap-1 rounded bg-[#0B111B] p-1">
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'hi', label: 'हिन्दी' },
                  { id: 'gu', label: 'ગુજરાતી' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => {
                    setLanguage(lang.id);
                    setReportText(SAMPLE_REPORTS[lang.id][0]);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    language === lang.id
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Field Observation ({language.toUpperCase()})
            </label>
            <textarea
              rows={4}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder="Enter infrastructure incident report in English, Hindi, or Gujarati..."
              className="w-full rounded-md border border-slate-700 bg-[#0B111B] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-400">
              Sample Field Reports ({language.toUpperCase()}):
            </div>
            <div className="space-y-1">
              {SAMPLE_REPORTS[language].map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setReportText(sample)}
                  className="block w-full truncate rounded border border-slate-800 bg-[#080D15] px-2.5 py-1.5 text-left text-xs text-slate-300 hover:border-slate-700 hover:text-slate-100"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={analyzing || reportText.trim().length < 3}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {analyzing
              ? 'Generating Vector & Matching...'
              : param2Status?.liveVerified
              ? 'Embed with Param 2 & Match Nodes'
              : param2Status?.status === 'degraded'
              ? 'Analyze Report (Connection Error — Offline Fallback)'
              : 'Analyze via Offline Baseline (Configuration Required)'}
          </button>
        </form>

        {/* Right: Matched Candidates & Human Confirmation */}
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Retrieved Infrastructure Candidates &amp; Confirmation
              </h3>
              <p className="text-xs text-slate-400">
                Semantic vector similarity ranking — human confirmation required before fault injection
              </p>
            </div>
            {activeRecord && (
              <span className="font-mono text-xs text-slate-400">
                {activeRecord.provider === 'param2_live'
                  ? 'Provider: Param 2 Live'
                  : 'Provider: Offline Lexical Baseline'}{' '}
                · {activeRecord.embeddingDimensions}d
              </span>
            )}
          </div>

          {!activeRecord ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Submit a report in English, Hindi, or Gujarati on the left to retrieve matching infrastructure assets.
            </div>
          ) : (
            <div className="space-y-4">
              {activeRecord.param2Notice && (
                <div
                  className={`rounded border px-3 py-2 text-xs ${
                    activeRecord.provider === 'offline_lexical_baseline' &&
                    param2Status?.liveVerified
                      ? 'border-slate-700 bg-[#0B111B] text-slate-300'
                      : 'border-amber-500/30 bg-amber-950/20 text-amber-200'
                  }`}
                >
                  {activeRecord.provider === 'offline_lexical_baseline' &&
                  param2Status?.liveVerified
                    ? `Historical record analyzed via Offline Lexical Baseline (${new Date(
                        activeRecord.timestamp
                      ).toLocaleString()}). Live Param 2 is now connected — submit a report to embed with Param 2.`
                    : activeRecord.param2Notice}
                </div>
              )}

              {activeRecord.uncertainMatch && (
                <div className="flex items-center gap-2 rounded border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Low confidence margin between top candidates. Verify asset code manually before confirming simulation fault.
                  </span>
                </div>
              )}

              <div className="space-y-2">
                {activeRecord.candidates.map((cand, idx) => {
                  const isChosen = selectedConfirmNodeId === cand.nodeId;
                  return (
                    <button
                      key={cand.nodeId}
                      type="button"
                      onClick={() => setSelectedConfirmNodeId(cand.nodeId)}
                      className={`flex w-full items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isChosen
                          ? 'border-cyan-500 bg-cyan-950/25'
                          : 'border-slate-800 bg-[#0B111B] hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-100">
                          <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                          <span className="font-mono text-cyan-400 mr-1.5">
                            {cand.nodeCode}
                          </span>
                          {cand.nodeName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {cand.category}
                          {cand.matchedTerms.length > 0
                            ? ` · concepts: ${cand.matchedTerms.join(', ')}`
                            : ''}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <div className="text-sm font-semibold text-emerald-400 tabular-nums">
                          {(cand.similarityScore * 100).toFixed(1)}%
                        </div>
                        <div className="text-[10px] text-slate-500">cosine sim</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Human Confirmation Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Target Node:</span>
                  <select
                    value={selectedConfirmNodeId}
                    onChange={(e) => setSelectedConfirmNodeId(e.target.value)}
                    className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1.5 font-mono text-slate-200"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.code} — {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={() => void handleConfirm('CONFIRMED', true)}
                    className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm &amp; Inject Fault
                  </button>
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={() => void handleConfirm('REJECTED', false)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>

              <div className="font-mono text-[11px] text-slate-400">
                Status: {activeRecord.confirmationStatus}
                {activeRecord.confirmedNodeId ? ` (${activeRecord.confirmedNodeId})` : ''} · Vector preview: [{activeRecord.embeddingPreview.join(', ')}…]
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multilingual Evaluation Dataset Benchmark */}
      <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <BarChart3 className="h-4 w-4 text-cyan-400" />
              Multilingual Retrieval Benchmark (EN / HI / GU — 18 Ground-Truth Reports)
            </h3>
            <p className="text-xs text-slate-400">
              Measures real Precision@1, Recall@3, Mean Reciprocal Rank, and Incorrect Match Rate across English, Hindi, and Gujarati
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunEvaluation()}
            disabled={evaluating}
            className="rounded-md bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
          >
            {evaluating ? 'Evaluating...' : 'Run Benchmark Evaluation'}
          </button>
        </div>

        {evalNotice && (
          <div className="text-xs text-amber-300">{evalNotice}</div>
        )}

        {evalSummary && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(['en', 'hi', 'gu'] as const).map((lang) => {
                const m = evalSummary.byLanguage[lang];
                return (
                  <div
                    key={lang}
                    className="rounded border border-slate-800 bg-[#0B111B] p-3 text-xs"
                  >
                    <div className="font-mono font-semibold text-cyan-400">
                      {lang.toUpperCase()} ({m.count} samples)
                    </div>
                    <div className="mt-1.5 space-y-0.5 font-mono text-slate-300 tabular-nums">
                      <div>P@1: {m.precisionAt1.toFixed(1)}%</div>
                      <div>R@3: {m.recallAt3.toFixed(1)}%</div>
                      <div>MRR: {m.mrr.toFixed(3)}</div>
                      <div className="text-rose-400">
                        Err: {m.incorrectMatchRate.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="rounded border border-cyan-500/30 bg-[#0B111B] p-3 text-xs">
                <div className="font-mono font-semibold text-emerald-400">
                  OVERALL ({evalSummary.totalSamples})
                </div>
                <div className="mt-1.5 space-y-0.5 font-mono text-slate-200 tabular-nums">
                  <div>P@1: {evalSummary.overall.precisionAt1.toFixed(1)}%</div>
                  <div>R@3: {evalSummary.overall.recallAt3.toFixed(1)}%</div>
                  <div>MRR: {evalSummary.overall.mrr.toFixed(3)}</div>
                  <div className="text-rose-400">
                    Err: {evalSummary.overall.incorrectMatchRate.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Incident Log */}
        {incidents.length > 0 && (
          <div className="border-t border-slate-800 pt-4">
            <div className="mb-2 text-xs font-medium text-slate-300">
              Stored Incident Log ({incidents.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">ID</th>
                    <th className="py-2 pr-3 font-medium">Lang</th>
                    <th className="py-2 pr-3 font-medium">Report</th>
                    <th className="py-2 pr-3 font-medium">Top Candidate</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Provider</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {incidents.slice(0, 6).map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-mono text-cyan-400">{inc.id}</td>
                      <td className="py-2 pr-3 font-mono uppercase text-slate-300">
                        {inc.language}
                      </td>
                      <td className="py-2 pr-3 max-w-xs truncate text-slate-200">
                        {inc.reportText}
                      </td>
                      <td className="py-2 pr-3 font-mono text-slate-300">
                        {inc.candidates[0]?.nodeCode} ({((inc.candidates[0]?.similarityScore ?? 0) * 100).toFixed(0)}%)
                      </td>
                      <td className="py-2 pr-3 font-mono text-slate-300">
                        {inc.confirmationStatus}
                      </td>
                      <td className="py-2 text-right font-mono text-slate-400">
                        {inc.provider === 'param2_live' ? 'Param 2' : 'Lexical Baseline'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
