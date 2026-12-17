import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Globe2,
  Loader2,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import type { Param2Status } from '../../server/param2Adapter.ts';
import {
  computePreFailureImpactPreview,
  traceNodeDependencies,
} from '../engine/graphLayout.ts';
import {
  detectReportLanguage,
  ENGLISH_TESTING_LANGUAGE,
  INDIAN_SCHEDULED_LANGUAGES,
  LANGUAGE_BY_CODE,
} from '../engine/languages.ts';
import {
  formatFieldApiError,
  readFieldApiResponse,
} from '../engine/fieldIntelligence.ts';
import type {
  FaultInjection,
  FieldIncidentRecord,
  InfraEdge,
  InfraNode,
  Param2ErrorCode,
  RetrievalEvaluationSummary,
  SupportedLanguage,
} from '../engine/types.ts';
import {
  demoHighlightClass,
  PageDemoBar,
  usePageDemo,
  type PageDemoBeat,
} from './PageDemo.tsx';
import { DisclosureSection, PageHeader } from './WorkflowChrome.tsx';

interface FieldIntelModuleProps {
  nodes: InfraNode[];
  edges?: InfraEdge[];
  faults?: FaultInjection[];
  onInjectConfirmedFault: (nodeId: string, label: string) => void;
  onOpenDigitalTwin?: () => void;
}

const DEFAULT_DEMO_REPORT = LANGUAGE_BY_CODE.gu.sampleReport;

export const FieldIntelModule: React.FC<FieldIntelModuleProps> = ({
  nodes,
  edges = [],
  faults = [],
  onInjectConfirmedFault,
  onOpenDigitalTwin,
}) => {
  const [reportText, setReportText] = useState<string>(DEFAULT_DEMO_REPORT);
  const [param2Status, setParam2Status] = useState<Param2Status | null>(null);
  const [incidents, setIncidents] = useState<FieldIncidentRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<FieldIncidentRecord | null>(
    null
  );
  const [selectedConfirmNodeId, setSelectedConfirmNodeId] =
    useState<string>('');
  const [evalSummary, setEvalSummary] =
    useState<RetrievalEvaluationSummary | null>(null);
  const [evalNotice, setEvalNotice] = useState<string | null>(null);

  const [selectedSampleLang, setSelectedSampleLang] =
    useState<SupportedLanguage | ''>('gu');
  const [analyzing, setAnalyzing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshParam2Status = async () => {
    try {
      const stRes = await fetch('/api/param2/status', { cache: 'no-store' });
      const parsed = await readFieldApiResponse<Param2Status & { error?: string; errorCode?: Param2ErrorCode }>(
        stRes,
        '/api/param2/status'
      );
      if (!parsed.ok) {
        setErrorMsg(parsed.errorMessage);
        return;
      }
      setParam2Status(parsed.data);
    } catch (err) {
      setErrorMsg(
        formatFieldApiError({
          endpoint: '/api/param2/status',
          caughtError: err,
        })
      );
    }
  };

  useEffect(() => {
    void (async () => {
      try {
        const [stRes, incRes] = await Promise.all([
          fetch('/api/param2/status', { cache: 'no-store' }),
          fetch('/api/field/incidents', { cache: 'no-store' }),
        ]);
        let liveReady = false;
        const stParsed = await readFieldApiResponse<
          Param2Status & { error?: string; errorCode?: Param2ErrorCode }
        >(stRes, '/api/param2/status');
        if (stParsed.ok) {
          setParam2Status(stParsed.data);
          liveReady = Boolean(
            stParsed.data.liveVerified && stParsed.data.status === 'ready'
          );
        } else {
          setErrorMsg(stParsed.errorMessage);
        }
        const incParsed = await readFieldApiResponse<{
          incidents?: FieldIncidentRecord[];
          error?: string;
          errorCode?: Param2ErrorCode;
        }>(incRes, '/api/field/incidents');
        if (incParsed.ok && Array.isArray(incParsed.data.incidents)) {
          const fetchedIncidents = incParsed.data.incidents;
          setIncidents(fetchedIncidents);
          if (fetchedIncidents.length > 0) {
            const latest = fetchedIncidents[0];
            if (!liveReady || latest.provider === 'param2_live') {
              setActiveRecord(latest);
              setSelectedConfirmNodeId(
                latest.confirmedNodeId ?? latest.candidates[0]?.nodeId ?? 'W-02'
              );
            }
          }
        }
      } catch (err) {
        setErrorMsg(
          formatFieldApiError({
            endpoint: '/api/param2/status',
            caughtError: err,
          })
        );
      }
    })();
  }, []);

  const activeTopCandidate = activeRecord?.candidates[0];

  const demoBeats: PageDemoBeat[] = useMemo(
    () => [
      {
        id: 'field-compose',
        title: 'Any-Language Field Report Intake',
        description:
          'Field Intelligence lets operators submit incident reports in any of BharatGen Param 2’s 22 Indian languages or English—language and native script are detected automatically with no manual selector.',
        readout: '22 Indian languages + English · Auto-detect',
        highlightTarget: 'composer',
        placement: 'right',
      },
      {
        id: 'field-samples',
        title: 'Choose a Sample or Type Native Script',
        description:
          'Use the 23-language sample picker or paste your own regional field report, then submit to generate a live 2048-dimensional BharatGen Param 2 embedding on the server.',
        readout: param2Status?.liveVerified
          ? `Live BharatGen Param 2 Embeddings · ${param2Status.dimensions}d`
          : 'Server-side Param 2 retrieval ready',
        highlightTarget: 'composer',
        placement: 'right',
      },
      {
        id: 'field-match',
        title: 'Top 3 Candidates & Cascade Impact Preview',
        description:
          'Once analyzed, this panel ranks the top three matching infrastructure assets with cosine similarity scores and projects downstream cascading impact across Navapur.',
        readout: activeTopCandidate
          ? `Top match: ${activeTopCandidate.nodeCode} (${(
              activeTopCandidate.similarityScore * 100
            ).toFixed(1)}%)`
          : 'Submit a report to see Top 3 ranked matches',
        highlightTarget: 'results',
        placement: 'left',
      },
      {
        id: 'field-confirm',
        title: 'Human-in-the-Loop Fault Confirmation',
        description:
          'AI retrieval never auto-triggers failures blindly. Select the verified infrastructure node and click Confirm & Inject Fault to feed it directly into the live Digital Twin.',
        readout: 'Mandatory human approval gate',
        highlightTarget: activeRecord ? 'confirm' : 'results',
        placement: 'top',
      },
      {
        id: 'field-purpose',
        title: 'Bridging Citizen Reports to Deterministic Simulation',
        description:
          'By converting multilingual ground reports into verified graph faults, Field Intelligence connects real-world field observations directly to CASCADE’s cascade simulation and recovery planner.',
        readout: 'BharatGen Param 2 retrieval + deterministic physics',
        highlightTarget: 'composer',
        placement: 'bottom',
      },
    ],
    [param2Status?.liveVerified, param2Status?.dimensions, activeTopCandidate, activeRecord]
  );

  const demo = usePageDemo({
    pageId: 'field',
    beats: demoBeats,
  });

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo.isActive) demo.skipDemo();
    const cleaned = reportText.trim();
    if (cleaned.length < 3) {
      setErrorMsg('Please enter at least 3 characters describing the incident.');
      return;
    }
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/field/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportText: cleaned }),
      });
      const parsed = await readFieldApiResponse<{
        record?: FieldIncidentRecord;
        error?: string;
        errorCode?: Param2ErrorCode;
      }>(res, '/api/field/analyze');

      if (!parsed.ok) {
        setErrorMsg(parsed.errorMessage);
        return;
      }

      const record = parsed.data.record;
      if (
        !record ||
        !Array.isArray(record.candidates) ||
        typeof record.embeddingDimensions !== 'number'
      ) {
        setErrorMsg(
          formatFieldApiError({
            endpoint: '/api/field/analyze',
            status: res.status,
            errorCode: 'invalid_response',
            serverMessage: 'Missing record or candidate vectors in response payload.',
          })
        );
        return;
      }

      setActiveRecord(record);
      setSelectedConfirmNodeId(record.candidates[0]?.nodeId ?? 'W-02');
      setIncidents((prev) => [record, ...prev]);
      if (
        (record.provider === 'param2_live') !==
        Boolean(param2Status?.liveVerified)
      ) {
        void refreshParam2Status();
      }
    } catch (err) {
      setErrorMsg(
        formatFieldApiError({
          endpoint: '/api/field/analyze',
          caughtError: err,
        })
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = async (
    status: 'CONFIRMED' | 'REJECTED',
    injectSim: boolean
  ) => {
    if (!activeRecord || demo.isActive) return;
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
      const parsed = await readFieldApiResponse<{
        record?: FieldIncidentRecord;
        error?: string;
        errorCode?: Param2ErrorCode;
      }>(res, '/api/field/confirm');

      if (!parsed.ok) {
        setErrorMsg(parsed.errorMessage);
        return;
      }
      if (!parsed.data.record) {
        setErrorMsg(
          formatFieldApiError({
            endpoint: '/api/field/confirm',
            status: res.status,
            errorCode: 'invalid_response',
            serverMessage: 'Confirmation response did not contain a valid incident record.',
          })
        );
        return;
      }

      const confirmedRecord = parsed.data.record;
      setActiveRecord(confirmedRecord);
      setIncidents((prev) =>
        prev.map((item) => (item.id === confirmedRecord.id ? confirmedRecord : item))
      );
      if (status === 'CONFIRMED' && injectSim && confirmedRecord.confirmedNodeId) {
        onInjectConfirmedFault(
          confirmedRecord.confirmedNodeId,
          `Field Report (${confirmedRecord.language.toUpperCase()}): ${confirmedRecord.reportText.slice(0, 48)}`
        );
      }
    } catch (err) {
      setErrorMsg(
        formatFieldApiError({
          endpoint: '/api/field/confirm',
          caughtError: err,
        })
      );
    } finally {
      setConfirming(false);
    }
  };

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
        notice?: string;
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
            serverMessage: 'Evaluation response did not contain summary metrics.',
          })
        );
        return;
      }
      setEvalSummary(parsed.data.summary);
      setEvalNotice(parsed.data.notice ?? null);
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

  const isParam2Live = Boolean(
    param2Status?.liveVerified && param2Status?.status === 'ready'
  );

  // Always display authentic live composer & active analysis record
  const displayedReportText = reportText;
  const displayedRecord = activeRecord;
  const displayedConfirmNodeId = selectedConfirmNodeId;

  const isDisplayedLiveParam2 = displayedRecord?.provider === 'param2_live';

  // Automatic real-time language detection on composer input (zero manual selection required)
  const liveDetected = useMemo(
    () => detectReportLanguage(displayedReportText),
    [displayedReportText]
  );

  // Downstream dependency & cascade consequence preview for the selected matched asset
  const impactPreview = useMemo(() => {
    if (!displayedConfirmNodeId || edges.length === 0) return null;
    const traced = traceNodeDependencies(displayedConfirmNodeId, edges);
    const preview = computePreFailureImpactPreview(
      nodes,
      edges,
      faults,
      displayedConfirmNodeId,
      0.9,
      16,
      0
    );
    if (!preview) return null;
    const totalAffected =
      preview.directlyAffectedNodes.length +
      preview.indirectlyAffectedNodes.length;
    const severityLabel: 'Severe' | 'Elevated' | 'Localized' =
      preview.estimatedServiceDisruptionPct >= 12 || totalAffected >= 6
        ? 'Severe'
        : preview.estimatedServiceDisruptionPct >= 4 || totalAffected >= 3
        ? 'Elevated'
        : 'Localized';

    return {
      traced,
      preview,
      totalAffected,
      severityLabel,
    };
  }, [displayedConfirmNodeId, nodes, edges, faults]);

  const topThreeCandidates = displayedRecord
    ? displayedRecord.candidates.slice(0, 3)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Field Intelligence"
        description="Submit infrastructure field reports in any of 22 Indian languages or English—automatically detected and matched via BharatGen Param 2 embeddings."
        onReplayDemo={demo.replayDemo}
        demoActive={demo.isActive}
        actions={
          <>
            <div
              className={`inline-flex items-center gap-2 rounded border px-2.5 py-1.5 text-[11px] font-mono ${
                isParam2Live
                  ? 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]'
                  : 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  !param2Status
                    ? 'bg-[#929489]'
                    : isParam2Live
                    ? 'bg-[#3F6E4F]'
                    : param2Status.status === 'degraded'
                    ? 'bg-[#A83E3B]'
                    : 'bg-[#B66D50]'
                }`}
              />
              <span>
                {!param2Status
                  ? 'Checking Param 2...'
                  : isParam2Live
                  ? `Live BharatGen Param 2 Embeddings · ${param2Status.modelId ?? 'param2-embedding'}`
                  : param2Status.errorCode === 'auth_failed'
                  ? 'Param 2 Auth Failed · Offline Lexical Fallback'
                  : param2Status.errorCode === 'access_expired'
                  ? 'Param 2 Access Expired · Offline Lexical Fallback'
                  : param2Status.errorCode === 'timeout'
                  ? 'Param 2 Timeout · Offline Lexical Fallback'
                  : param2Status.errorCode === 'invalid_response'
                  ? 'Param 2 Invalid Response · Offline Lexical Fallback'
                  : param2Status.status === 'degraded'
                  ? 'Param 2 Unreachable · Offline Lexical Fallback'
                  : 'Param 2 Unconfigured · Offline Lexical Fallback'}
              </span>
              <button
                type="button"
                onClick={() => void refreshParam2Status()}
                title="Refresh Param 2 connection status"
                className="opacity-75 hover:opacity-100 transition-opacity"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
            {onOpenDigitalTwin && (
              <button
                type="button"
                onClick={onOpenDigitalTwin}
                className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] transition-colors whitespace-nowrap"
              >
                Open Digital Twin
                <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
              </button>
            )}
          </>
        }
      />

      <PageDemoBar
        pageTitle="Field Intelligence"
        purpose="Automatic 23-language field report intake powered exclusively by live BharatGen Param 2 embeddings with cascade impact preview."
        demo={demo}
        beats={demoBeats}
      />

      {errorMsg && (
        <div className="rounded-md border border-[#E4BEBC] bg-[#F9ECEB] px-4 py-2.5 text-xs text-[#A83E3B]">
          {errorMsg}
        </div>
      )}

      {/* Primary Workspace: Any-Language Composer + Top 3 Matches & Cascade Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Automatic-Language Report Composer */}
        <form
          onSubmit={handleAnalyze}
          data-demo-target="composer"
          className={`lg:col-span-5 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
            demo.isHighlighted('composer')
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[#292D25]">
              Submit Field Report
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-mono ${
                displayedReportText.trim().length < 3
                  ? 'border-[#DCD9CE] bg-[#F5F3EB] text-[#77796E]'
                  : liveDetected.supported
                  ? 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]'
                  : 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]'
              }`}
            >
              <Globe2 className="h-3 w-3 shrink-0" />
              {displayedReportText.trim().length < 3
                ? 'Auto-detect (22 Indian + EN)'
                : liveDetected.supported
                ? `${liveDetected.name} (${liveDetected.nativeName})${
                    liveDetected.isMixedLanguage ? ' · Mixed' : ''
                  }`
                : `${liveDetected.name}`}
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#77796E] mb-1.5">
              Native-Script or Mixed-Language Observation (no language selection required)
            </label>
            <textarea
              rows={4}
              value={displayedReportText}
              onChange={(e) => {
                if (demo.isActive) demo.skipDemo();
                setSelectedSampleLang('');
                setReportText(e.target.value);
              }}
              placeholder="Type or paste a field report in any of the 22 Indian languages or English..."
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3 text-sm text-[#292D25] placeholder:text-[#929489] focus:border-[#777B59] focus:bg-[#FFFEFA] focus:outline-none"
            />
          </div>

          {/* Multilingual Demo & Language Selector: 22 Scheduled Indian Languages + English (23rd) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sample-language-picker"
                className="block text-[11px] font-medium text-[#77796E]"
              >
                Multilingual Demo Selector — 22 Indian Languages + English
              </label>
              <span className="font-mono text-[10px] text-[#77796E] tabular-nums">
                {INDIAN_SCHEDULED_LANGUAGES.length} Indian + 1 EN
              </span>
            </div>
            <select
              id="sample-language-picker"
              value={selectedSampleLang}
              onChange={(e) => {
                const code = e.target.value as SupportedLanguage | '';
                setSelectedSampleLang(code);
                if (!code) return;
                const entry = LANGUAGE_BY_CODE[code];
                if (!entry) return;
                if (demo.isActive) demo.skipDemo();
                setReportText(entry.sampleReport);
              }}
              className="w-full rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-2 text-xs text-[#292D25] focus:border-[#777B59] focus:outline-none"
            >
              <option value="">
                Custom / Typed Field Report (auto-detected)
              </option>
              <optgroup
                label={`22 Scheduled Indian Languages (${INDIAN_SCHEDULED_LANGUAGES.length})`}
              >
                {INDIAN_SCHEDULED_LANGUAGES.map((lang, idx) => (
                  <option key={lang.code} value={lang.code}>
                    {idx + 1}. {lang.name} ({lang.nativeName}) — {lang.script}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Additional Testing Language (23rd)">
                <option value={ENGLISH_TESTING_LANGUAGE.code}>
                  {ENGLISH_TESTING_LANGUAGE.name} (
                  {ENGLISH_TESTING_LANGUAGE.nativeName}) —{' '}
                  {ENGLISH_TESTING_LANGUAGE.script}
                </option>
              </optgroup>
            </select>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[#77796E]">
              <span>
                Includes all 22 Scheduled Indian Languages (Assamese–Urdu); English
                is listed separately for cross-language testing.
              </span>
              <button
                type="button"
                onClick={() => {
                  if (demo.isActive) demo.skipDemo();
                  setSelectedSampleLang(ENGLISH_TESTING_LANGUAGE.code);
                  setReportText(ENGLISH_TESTING_LANGUAGE.sampleReport);
                }}
                className="font-medium text-[#777B59] hover:text-[#292D25] underline underline-offset-2 whitespace-nowrap"
              >
                Load English (23rd)
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={analyzing || displayedReportText.trim().length < 3}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#777B59] px-4 py-2.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors"
          >
            {analyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {analyzing
              ? 'Running BharatGen Param 2 Retrieval...'
              : isParam2Live
              ? 'Embed with Param 2 AI & Match'
              : 'Match via Offline Lexical Fallback'}
          </button>
        </form>

        {/* Right: Matched Infrastructure Candidates & Cascade Preview */}
        <section
          data-demo-target="results"
          className={`lg:col-span-7 rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${demoHighlightClass(
            demo.isHighlighted('results')
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE0] pb-3">
            <div>
              <h2 className="text-sm font-medium text-[#292D25]">
                Top 3 Matched Infrastructure Candidates
              </h2>
              <p className="text-xs text-[#77796E]">
                {displayedRecord
                  ? `Detected: ${displayedRecord.detectedLanguageName ?? displayedRecord.language.toUpperCase()}${
                      displayedRecord.detectedScript
                        ? ` (${displayedRecord.detectedScript})`
                        : ''
                    }${displayedRecord.isMixedLanguage ? ' · Mixed-language' : ''}`
                  : 'Ranked by semantic similarity with downstream cascade assessment'}
              </p>
            </div>
            {displayedRecord && (
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${
                  isDisplayedLiveParam2
                    ? 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]'
                    : 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]'
                }`}
              >
                {isDisplayedLiveParam2
                  ? `Live BharatGen Param 2 Embeddings · ${displayedRecord.embeddingDimensions}d`
                  : `Offline Lexical Fallback (Not Live AI) · ${displayedRecord.embeddingDimensions}d`}
              </span>
            )}
          </div>

          {!displayedRecord ? (
            <div className="py-12 text-center text-xs text-[#77796E]">
              Submit a report in any of the 22 Indian languages or English to retrieve ranked infrastructure assets.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Honest Provenance Banner */}
              {isDisplayedLiveParam2 ? (
                <div className="flex items-start gap-2 rounded border border-[#C6DBC9] bg-[#EEF4EF] px-3 py-2 text-xs text-[#2F533B]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Live BharatGen Param 2 Embeddings:</strong> Matched
                    via real {displayedRecord.embeddingDimensions}d neural vector
                    cosine similarity from the configured BharatGen Param 2 API.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded border border-[#E0C3B4] bg-[#F8EFEA] px-3 py-2 text-xs text-[#9D5B40]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Offline Lexical Fallback:</strong> This result used
                    local multilingual concept hashing because live BharatGen
                    Param 2 API access was unavailable when this record ran. It
                    is not a live neural embedding result.
                    {displayedRecord.param2Notice
                      ? ` (${displayedRecord.param2Notice})`
                      : ''}
                  </span>
                </div>
              )}

              {displayedRecord.languageSupported === false && (
                <div className="flex items-center gap-2 rounded border border-[#E0C3B4] bg-[#F8EFEA] px-3 py-2 text-xs text-[#9D5B40]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Detected script is outside the 22 Indian languages + English
                    supported by Param 2. Verify the matched asset before injecting.
                  </span>
                </div>
              )}

              {displayedRecord.uncertainMatch &&
                displayedRecord.languageSupported !== false && (
                  <div className="flex items-center gap-2 rounded border border-[#E0C3B4] bg-[#F8EFEA] px-3 py-2 text-xs text-[#9D5B40]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Close confidence margin between top candidates. Verify
                      asset code before confirming.
                    </span>
                  </div>
                )}

              {/* Top 3 Candidates */}
              <div className="divide-y divide-[#ECEAE0] rounded border border-[#DCD9CE] overflow-hidden">
                {topThreeCandidates.map((cand, idx) => {
                  const isChosen = displayedConfirmNodeId === cand.nodeId;
                  const whyMatched =
                    cand.matchedTerms.length > 0
                      ? `Matched concepts: ${cand.matchedTerms.join(', ')}`
                      : isDisplayedLiveParam2
                      ? `Cross-lingual semantic proximity in ${displayedRecord.embeddingDimensions}d Param 2 vector space (${cand.category} sector)`
                      : `Sector & keyword overlap (${cand.category})`;

                  return (
                    <button
                      key={cand.nodeId}
                      type="button"
                      onClick={() => {
                        if (!demo.isActive) setSelectedConfirmNodeId(cand.nodeId);
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors border-l-2 ${
                        isChosen
                          ? 'border-l-[#777B59] bg-[#ECEEE4]'
                          : 'border-l-transparent bg-[#FFFEFA] hover:bg-[#F8F6EF]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-medium text-[#292D25]">
                          <span className="font-mono text-[#929489] mr-2">
                            #{idx + 1}
                          </span>
                          <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                            {cand.nodeCode}
                          </span>
                          {cand.nodeName}
                        </div>
                        <div className="text-[11px] text-[#77796E]">
                          <span className="font-medium text-[#5C5F54]">
                            Why matched:{' '}
                          </span>
                          {whyMatched}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-[#3F6E4F]">
                          {(cand.similarityScore * 100).toFixed(1)}%
                        </div>
                        <div className="text-[10px] text-[#929489]">
                          {isDisplayedLiveParam2 ? 'cosine' : 'lexical'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Downstream Dependencies & Cascade Impact Preview (Real Simulation Engine) */}
              {impactPreview && (
                <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#292D25]">
                      Projected Cascade Impact —{' '}
                      <span className="font-mono text-[#777B59]">
                        {impactPreview.preview.targetNodeCode}
                      </span>{' '}
                      ({impactPreview.preview.targetNodeName})
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        impactPreview.severityLabel === 'Severe'
                          ? 'border-[#E4BEBC] bg-[#F9ECEB] text-[#A83E3B]'
                          : impactPreview.severityLabel === 'Elevated'
                          ? 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]'
                          : 'border-[#DCD9CE] bg-[#FFFEFA] text-[#5C5F54]'
                      }`}
                    >
                      {impactPreview.severityLabel} Cascade · -
                      {impactPreview.preview.estimatedServiceDisruptionPct.toFixed(1)}
                      % city service
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[#77796E]">Direct Impact</span>
                      <span className="font-medium text-[#292D25]">
                        {impactPreview.preview.directlyAffectedNodes.length} asset
                        {impactPreview.preview.directlyAffectedNodes.length === 1
                          ? ''
                          : 's'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#77796E]">Indirect Ripple</span>
                      <span className="font-medium text-[#292D25]">
                        {impactPreview.preview.indirectlyAffectedNodes.length}{' '}
                        asset
                        {impactPreview.preview.indirectlyAffectedNodes.length === 1
                          ? ''
                          : 's'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#77796E]">Avail Floor</span>
                      <span className="font-medium text-[#B66D50]">
                        {impactPreview.preview.baselineAvailabilityPct.toFixed(1)}% →{' '}
                        {impactPreview.preview.previewMinAvailabilityPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  {impactPreview.totalAffected > 0 ? (
                    <div className="text-[11px] text-[#5C5F54]">
                      <span className="text-[#77796E]">Affected downstream: </span>
                      <span className="font-mono text-[#292D25]">
                        {[
                          ...impactPreview.preview.directlyAffectedNodes,
                          ...impactPreview.preview.indirectlyAffectedNodes,
                        ]
                          .slice(0, 6)
                          .map((n) => `${n.code} (${n.name})`)
                          .join(', ')}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#77796E]">
                      Localized terminal service asset — no cascading downstream utility loss projected.
                    </div>
                  )}
                </div>
              )}

              {/* Confirmation Bar */}
              <div
                data-demo-target="confirm"
                className={`flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE0] pt-3 text-xs rounded ${demoHighlightClass(
                  demo.isHighlighted('confirm')
                )}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[#77796E]">Target</span>
                  <select
                    value={displayedConfirmNodeId}
                    disabled={demo.isActive}
                    onChange={(e) => setSelectedConfirmNodeId(e.target.value)}
                    className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2.5 py-1.5 font-mono text-xs text-[#292D25] focus:border-[#777B59] focus:outline-none disabled:opacity-70"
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
                    disabled={confirming || demo.isActive}
                    onClick={() => void handleConfirm('CONFIRMED', true)}
                    className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3 py-1.5 font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm &amp; Inject Fault
                  </button>
                  <button
                    type="button"
                    disabled={confirming || demo.isActive}
                    onClick={() => void handleConfirm('REJECTED', false)}
                    className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>

              {/* Technical embedding details collapsed by default */}
              <details className="text-[11px] text-[#77796E]">
                <summary className="cursor-pointer select-none font-mono hover:text-[#292D25]">
                  {demo.isActive
                    ? 'Demo preview (not persisted to incident log)'
                    : `Record status: ${displayedRecord.confirmationStatus}${
                        displayedRecord.confirmedNodeId
                          ? ` (${displayedRecord.confirmedNodeId})`
                          : ''
                      }`}{' '}
                  · Inspect vector metadata
                </summary>
                <div className="mt-2 rounded border border-[#DCD9CE] bg-[#F8F6EF] p-2.5 font-mono text-[11px] space-y-1">
                  <div>
                    Provider:{' '}
                    {isDisplayedLiveParam2
                      ? 'param2_live (Live BharatGen Param 2 Embeddings)'
                      : 'offline_lexical_baseline (local fallback)'}
                  </div>
                  <div>
                    Language: {displayedRecord.detectedLanguageName ?? displayedRecord.language} (
                    {displayedRecord.language.toUpperCase()}
                    {displayedRecord.detectedScript
                      ? `, ${displayedRecord.detectedScript}`
                      : ''}
                    )
                  </div>
                  <div>
                    Vector preview ({displayedRecord.embeddingDimensions}d): [
                    {displayedRecord.embeddingPreview.join(', ')}…]
                  </div>
                  {displayedRecord.param2Notice && (
                    <div className="text-[#77796E]">
                      {displayedRecord.param2Notice}
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}
        </section>
      </div>

      {/* Secondary Collapsible Sections */}
      <DisclosureSection
        title="Stored Incident Log"
        summary={`${incidents.length} record${incidents.length === 1 ? '' : 's'}`}
      >
        {incidents.length === 0 ? (
          <div className="text-xs text-[#77796E]">
            No field reports stored yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD9CE] text-[11px] text-[#77796E]">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 pr-3 font-medium">Lang</th>
                  <th className="py-2 pr-3 font-medium">Report</th>
                  <th className="py-2 pr-3 font-medium">Top Match</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Provider</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE0]">
                {incidents.slice(0, 10).map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => {
                      if (demo.isActive) demo.skipDemo();
                      setActiveRecord(inc);
                      setSelectedConfirmNodeId(
                        inc.confirmedNodeId ?? inc.candidates[0]?.nodeId ?? ''
                      );
                    }}
                    className="cursor-pointer hover:bg-[#F8F6EF]"
                  >
                    <td className="py-2 pr-3 font-mono text-[#777B59]">
                      {inc.id}
                    </td>
                    <td className="py-2 pr-3 font-mono uppercase text-[#77796E]">
                      {inc.language}
                    </td>
                    <td className="py-2 pr-3 max-w-xs truncate text-[#292D25]">
                      {inc.reportText}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[#292D25] tabular-nums">
                      {inc.candidates[0]?.nodeCode} (
                      {((inc.candidates[0]?.similarityScore ?? 0) * 100).toFixed(
                        0
                      )}
                      %)
                    </td>
                    <td className="py-2 pr-3 font-mono text-[#77796E]">
                      {inc.confirmationStatus}
                    </td>
                    <td className="py-2 text-right font-mono">
                      <span
                        className={
                          inc.provider === 'param2_live'
                            ? 'text-[#3F6E4F]'
                            : 'text-[#B66D50]'
                        }
                      >
                        {inc.provider === 'param2_live'
                          ? 'Param 2 Live'
                          : 'Offline Fallback'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DisclosureSection>

      <DisclosureSection
        title="Multilingual Retrieval Benchmark"
        summary="All 22 Indian Languages + English · 23 Native-Script Reports"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#77796E]">
              Evaluates live Precision@1, Recall@3, and Mean Reciprocal Rank
              across all 22 Indian languages supported by Param 2 plus English.
            </p>
            <button
              type="button"
              onClick={() => void handleRunEvaluation()}
              disabled={evaluating}
              className="rounded border border-[#777B59] bg-[#ECEEE4] px-3 py-1.5 text-xs font-medium text-[#292D25] hover:bg-[#E2E5D6] disabled:opacity-50 whitespace-nowrap"
            >
              {evaluating ? 'Evaluating 23 Languages...' : 'Run 23-Language Benchmark'}
            </button>
          </div>

          {evalNotice && (
            <div className="text-xs text-[#B66D50]">{evalNotice}</div>
          )}

          {evalSummary && (
            <div className="space-y-2.5">
              <div
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-medium ${
                  evalSummary.provider === 'param2_live'
                    ? 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]'
                    : 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]'
                }`}
              >
                {evalSummary.provider === 'param2_live'
                  ? 'Live BharatGen Param 2 Embeddings'
                  : 'Offline Lexical Fallback (Not Live AI)'}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-[#DCD9CE] font-sans text-[11px] text-[#77796E]">
                      <th className="py-2 pr-3 font-medium">Language</th>
                      <th className="py-2 pr-3 text-right font-medium">Expected</th>
                      <th className="py-2 pr-3 text-right font-medium">Predicted</th>
                      <th className="py-2 pr-3 text-right font-medium">Score</th>
                      <th className="py-2 pr-3 text-right font-medium">Top-1</th>
                      <th className="py-2 text-right font-medium">Top-3</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE0]">
                    {evalSummary.sampleResults.map((row) => {
                      const langMeta = LANGUAGE_BY_CODE[row.language];
                      return (
                        <tr key={row.sampleId}>
                          <td className="py-1.5 pr-3 font-sans text-[#292D25]">
                            <span className="font-mono font-semibold text-[#777B59] mr-1.5">
                              {row.language.toUpperCase()}
                            </span>
                            {langMeta?.name ?? row.language}{' '}
                            <span className="text-[#77796E]">
                              ({langMeta?.nativeName})
                            </span>
                          </td>
                          <td className="py-1.5 pr-3 text-right text-[#77796E]">
                            {row.expectedNodeId}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-[#292D25]">
                            {row.predictedTop1}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-[#77796E]">
                            {(row.top1Score * 100).toFixed(1)}%
                          </td>
                          <td
                            className={`py-1.5 pr-3 text-right font-semibold ${
                              row.correctAt1 ? 'text-[#3F6E4F]' : 'text-[#A83E3B]'
                            }`}
                          >
                            {row.correctAt1 ? 'PASS' : 'MISS'}
                          </td>
                          <td
                            className={`py-1.5 text-right font-semibold ${
                              row.correctAt3 ? 'text-[#3F6E4F]' : 'text-[#A83E3B]'
                            }`}
                          >
                            {row.correctAt3 ? 'PASS' : 'MISS'}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#ECEEE4] font-semibold">
                      <td className="py-2 pr-3 text-[#292D25]" colSpan={3}>
                        OVERALL ({evalSummary.totalSamples} samples)
                      </td>
                      <td className="py-2 pr-3 text-right text-[#292D25]">
                        MRR {evalSummary.overall.mrr.toFixed(3)}
                      </td>
                      <td className="py-2 pr-3 text-right text-[#3F6E4F]">
                        P@1 {evalSummary.overall.precisionAt1.toFixed(1)}%
                      </td>
                      <td className="py-2 text-right text-[#3F6E4F]">
                        R@3 {evalSummary.overall.recallAt3.toFixed(1)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </DisclosureSection>
    </div>
  );
};
