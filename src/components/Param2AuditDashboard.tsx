import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  formatFieldApiError,
  readFieldApiResponse,
} from '../engine/fieldIntelligence.ts';
import type { Param2ErrorCode } from '../engine/types.ts';
import type {
  LanguageAuditRecord,
  Param2MultilingualAuditReport,
} from '../engine/multilingualAuditTypes.ts';

interface Param2AuditDashboardProps {
  initialReport?: Param2MultilingualAuditReport | null;
}

export const Param2AuditDashboard: React.FC<Param2AuditDashboardProps> = ({
  initialReport = null,
}) => {
  const [report, setReport] = useState<Param2MultilingualAuditReport | null>(
    initialReport
  );
  const [loadingInitial, setLoadingInitial] = useState<boolean>(!initialReport);
  const [runningLive, setRunningLive] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);

  useEffect(() => {
    if (initialReport) return;
    let active = true;
    fetch('/api/field/audit')
      .then((res) => res.json() as Promise<{ report?: Param2MultilingualAuditReport | null }>)
      .then((json) => {
        if (!active) return;
        if (json.report) {
          setReport(json.report);
        }
      })
      .catch(() => {
        // Keep clean empty state if server is unreachable during offline preview
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, [initialReport]);

  const handleRunLiveAudit = async () => {
    setRunningLive(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/field/audit/run', { method: 'POST' });
      const parsed = await readFieldApiResponse<{
        report?: Param2MultilingualAuditReport;
        error?: string;
        errorCode?: Param2ErrorCode;
      }>(res, '/api/field/audit/run');
      if (!parsed.ok) {
        setErrorMsg(parsed.errorMessage);
        return;
      }
      if (!parsed.data.report) {
        setErrorMsg(
          formatFieldApiError({
            endpoint: '/api/field/audit/run',
            status: res.status,
            errorCode: 'invalid_response',
            serverMessage: 'Audit response did not contain a report.',
          })
        );
        return;
      }
      setReport(parsed.data.report);
    } catch (err) {
      setErrorMsg(
        formatFieldApiError({
          endpoint: '/api/field/audit/run',
          caughtError: err,
        })
      );
    } finally {
      setRunningLive(false);
    }
  };

  const renderTierBadge = (row: LanguageAuditRecord) => {
    if (row.supportTier === 'supported') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#C6D9CB] bg-[#EEF5F0] px-1.5 py-0.5 text-[10px] font-medium text-[#3F6E4F]">
          <CheckCircle2 className="h-3 w-3" />
          E2E Pass
        </span>
      );
    }
    if (row.supportTier === 'partial') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#E3C8AF] bg-[#FAF2EA] px-1.5 py-0.5 text-[10px] font-medium text-[#9E5A3C]">
          <AlertTriangle className="h-3 w-3" />
          Partial
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#E4BEBC] bg-[#F9ECEB] px-1.5 py-0.5 text-[10px] font-medium text-[#A83E3B]">
        <XCircle className="h-3 w-3" />
        Failed
      </span>
    );
  };

  return (
    <section
      data-demo-target="param2-audit"
      className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-medium text-[#292D25]">
            BharatGen Param 2 — 23-Language Live Compatibility Audit
          </h2>
          <p className="text-xs text-[#77796E]">
            Live verification across all 22 Scheduled Indian languages + English
            (Phases 1–4: fresh 2048d API acceptance, 7-concept semantic
            matching, cross-language matching vs. English profiles, and real
            Field API → Graph → Simulation integration).
          </p>
          {report && (
            <div className="font-mono text-[11px] text-[#77796E] pt-0.5">
              Host: <span className="text-[#292D25]">{report.endpointHost ?? 'Unconfigured'}</span> · Model:{' '}
              <span className="text-[#292D25]">{report.modelId ?? '—'}</span> · Verified:{' '}
              <span className="text-[#292D25]">
                {new Date(report.generatedAt).toLocaleString()}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleRunLiveAudit()}
          disabled={runningLive}
          className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-1.5 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${runningLive ? 'animate-spin' : ''}`}
          />
          {runningLive
            ? 'Running Live 23-Language Audit...'
            : 'Run Live 23-Language Audit'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded border border-[#E4BEBC] bg-[#F9ECEB] px-3 py-2 text-xs text-[#A83E3B]">
          {errorMsg}
        </div>
      )}

      {loadingInitial ? (
        <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-4 py-6 text-center text-xs text-[#77796E]">
          Loading saved Param 2 compatibility audit report...
        </div>
      ) : !report ? (
        <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] px-4 py-6 text-center text-xs text-[#77796E]">
          No saved audit report found. Click &ldquo;Run Live 23-Language
          Audit&rdquo; to execute Phases 1–4 against the live BharatGen Param 2
          endpoint.
        </div>
      ) : (
        <div className="space-y-6">
          {/* A. Overall Results */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#77796E]">
              A. Overall Measured Results
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                <div className="text-[11px] text-[#77796E]">Languages Tested</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#292D25] tabular-nums">
                  {report.overall.totalLanguagesTested}
                </div>
                <div className="text-[11px] text-[#77796E]">22 Indic + English</div>
              </div>

              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                <div className="text-[11px] text-[#77796E]">Live API Accepted</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#3F6E4F] tabular-nums">
                  {report.overall.liveApiAcceptedCount}/{report.overall.totalLanguagesTested}
                </div>
                <div className="text-[11px] text-[#77796E]">
                  {report.overall.liveApiFailedCount} failed · avg {report.overall.avgPhase1LatencyMs} ms
                </div>
              </div>

              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                <div className="text-[11px] text-[#77796E]">Semantic Matching</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#3F6E4F] tabular-nums">
                  {report.overall.semanticMatchingPassedCount}/{report.overall.totalLanguagesTested}
                </div>
                <div className="text-[11px] text-[#77796E]">
                  R@1 {report.overall.overallConceptRank1Pct.toFixed(1)}% · R@3 {report.overall.overallConceptTop3Pct.toFixed(1)}%
                </div>
              </div>

              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                <div className="text-[11px] text-[#77796E]">Cross-Language (→ EN)</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#292D25] tabular-nums">
                  {report.overall.crossLanguagePassedCount}/{report.overall.totalLanguagesTested}
                </div>
                <div className="text-[11px] text-[#77796E]">
                  {report.overall.totalConceptQueries} live concept queries
                </div>
              </div>

              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3">
                <div className="text-[11px] text-[#77796E]">CASCADE End-to-End</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#292D25] tabular-nums">
                  {report.overall.cascadeEndToEndPassedCount}/{report.overall.totalLanguagesTested}
                </div>
                <div className="text-[11px] text-[#77796E]">
                  Strict Rank-1 + Graph + Sim
                </div>
              </div>
            </div>

            {/* Phase 3 Cross-Language Spotlight */}
            <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3.5">
              <div className="text-xs font-medium text-[#292D25] mb-2">
                Phase 3 Cross-Language Spotlight (Native Script → English Infrastructure Profiles)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                {[
                  {
                    label: 'Gujarati → English',
                    data: report.crossLanguageSpotlight.gujaratiToEnglish,
                  },
                  {
                    label: 'Hindi → English',
                    data: report.crossLanguageSpotlight.hindiToEnglish,
                  },
                  {
                    label: 'Tamil → English',
                    data: report.crossLanguageSpotlight.tamilToEnglish,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-sans text-xs font-medium text-[#292D25]">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#77796E]">
                        R@1 {item.data.rank1Correct}/{item.data.total} · R@3{' '}
                        {item.data.top3Correct}/{item.data.total} · EN sim{' '}
                        {item.data.meanSameConceptSim?.toFixed(3) ?? '—'}
                      </div>
                    </div>
                    <span
                      className={`font-sans text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                        item.data.passed
                          ? 'border-[#C6D9CB] bg-[#EEF5F0] text-[#3F6E4F]'
                          : 'border-[#E3C8AF] bg-[#FAF2EA] text-[#9E5A3C]'
                      }`}
                    >
                      {item.data.passed ? 'PASS' : 'PARTIAL'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* B. Language-by-Language Table */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#77796E]">
                B. Language-by-Language Audit Table (23 Languages)
              </h3>
              <span className="text-[11px] text-[#77796E]">
                Click any language row to inspect all 7 infrastructure concepts &amp; cosine scores
              </span>
            </div>

            <div className="overflow-x-auto rounded border border-[#DCD9CE]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCD9CE] bg-[#F8F6EF] text-[11px] text-[#77796E]">
                    <th className="py-2 px-2.5 font-medium">Language</th>
                    <th className="py-2 px-2.5 font-medium min-w-[240px]">
                      Native-Script Test Input
                    </th>
                    <th className="py-2 px-2 font-medium whitespace-nowrap">Live API</th>
                    <th className="py-2 px-2 text-right font-medium">HTTP</th>
                    <th className="py-2 px-2 text-right font-medium">Dim</th>
                    <th className="py-2 px-2 text-right font-medium">Latency</th>
                    <th className="py-2 px-2 font-medium whitespace-nowrap">
                      Top Match
                    </th>
                    <th className="py-2 px-2 text-right font-medium whitespace-nowrap">
                      7-Concept R@1 / R@3
                    </th>
                    <th className="py-2 px-2.5 text-right font-medium whitespace-nowrap">
                      End-to-End
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE0]">
                  {report.languages.map((row) => {
                    const isExpanded = expandedCode === row.code;
                    return (
                      <React.Fragment key={row.code}>
                        <tr
                          onClick={() =>
                            setExpandedCode(isExpanded ? null : row.code)
                          }
                          className="cursor-pointer hover:bg-[#F8F6EF] transition-colors align-top"
                        >
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[#77796E] shrink-0" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[#77796E] shrink-0" />
                              )}
                              <div>
                                <div className="font-medium text-[#292D25]">
                                  {row.index}. {row.name}
                                </div>
                                <div className="text-[11px] text-[#77796E]">
                                  {row.nativeName} · {row.script}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-[11px] leading-relaxed text-[#292D25]">
                            {row.phase1.inputText}
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] whitespace-nowrap">
                            {row.phase1.liveApiAccepted ? (
                              <span className="text-[#3F6E4F] font-medium">
                                param2_live
                              </span>
                            ) : (
                              <span className="text-[#A83E3B] font-medium">
                                FAILED
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-[11px] text-[#292D25] tabular-nums">
                            {row.phase1.httpStatus ?? '—'}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-[11px] text-[#292D25] tabular-nums">
                            {row.phase1.dimensions}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-[11px] text-[#77796E] tabular-nums whitespace-nowrap">
                            {row.phase1.latencyMs} ms
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] whitespace-nowrap">
                            {row.phase4.topMatchNodeCode ? (
                              <span
                                className={
                                  row.phase4.rank1Correct
                                    ? 'text-[#3F6E4F] font-medium'
                                    : 'text-[#9E5A3C] font-medium'
                                }
                              >
                                {row.phase4.topMatchNodeCode} (
                                {row.phase4.topMatchScore.toFixed(3)}){' '}
                                {row.phase4.rank1Correct
                                  ? 'R1'
                                  : row.phase4.inTop3
                                  ? 'Top-3'
                                  : 'Miss'}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                            <span
                              className={
                                row.phase2And3.rank1CorrectCount === 7
                                  ? 'text-[#3F6E4F] font-medium'
                                  : 'text-[#292D25]'
                              }
                            >
                              {row.phase2And3.rank1CorrectCount}/7 ·{' '}
                              {row.phase2And3.top3CorrectCount}/7
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {renderTierBadge(row)}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#F8F6EF]">
                            <td colSpan={9} className="p-3.5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#77796E]">
                                <span>
                                  <strong className="text-[#292D25]">Phase 4 Verification:</strong>{' '}
                                  Field API provider <code className="font-mono">{row.phase4.fieldApiProvider}</code> ·
                                  Detected: {row.phase4.detectedLanguageName ?? '—'} ·
                                  Connected graph edges: {row.phase4.connectedEdgeCount} ·
                                  Simulated min availability:{' '}
                                  {row.phase4.simulatedMinAvailabilityPct !== null
                                    ? `${row.phase4.simulatedMinAvailabilityPct}%`
                                    : '—'}
                                </span>
                                <span className="font-mono">
                                  Cross-lang EN sim:{' '}
                                  {row.phase2And3.meanCrossLingualSameConceptSim?.toFixed(3) ?? '—'}{' '}
                                  (margin +{row.phase2And3.crossLingualMargin?.toFixed(3) ?? '—'})
                                </span>
                              </div>

                              {row.phase4.incorrectMatchDetail && (
                                <div className="rounded border border-[#E3C8AF] bg-[#FAF2EA] px-2.5 py-1.5 text-[11px] text-[#9E5A3C]">
                                  {row.phase4.incorrectMatchDetail}
                                </div>
                              )}

                              {row.linguisticReviewNote && (
                                <div className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-[11px] text-[#77796E]">
                                  Linguistic note: {row.linguisticReviewNote}
                                </div>
                              )}

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {row.phase2And3.concepts.map((c) => (
                                  <div
                                    key={c.conceptId}
                                    className="rounded border border-[#DCD9CE] bg-[#FFFEFA] p-2.5 space-y-1 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium text-[#292D25]">
                                        {c.conceptLabel}
                                      </span>
                                      <span
                                        className={`font-mono ${
                                          c.rank1Match
                                            ? 'text-[#3F6E4F] font-semibold'
                                            : c.top3Match
                                            ? 'text-[#9E5A3C] font-semibold'
                                            : 'text-[#A83E3B] font-semibold'
                                        }`}
                                      >
                                        {c.rank1Match
                                          ? 'Rank #1'
                                          : `Expected #${c.expectedNodeRank ?? '?'}`}
                                      </span>
                                    </div>
                                    <p className="text-[#292D25]/90 leading-snug">
                                      {c.inputText}
                                    </p>
                                    <div className="font-mono text-[10px] text-[#77796E]">
                                      Expected {c.expectedNodeCode} · Top 3:{' '}
                                      {c.top3
                                        .map(
                                          (m) =>
                                            `${m.nodeCode} (${m.similarityScore.toFixed(3)})`
                                        )
                                        .join(', ')}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* C. Final Summary */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#77796E]">
              C. Final Compatibility Summary &amp; Limitations
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
              <div className="rounded border border-[#C6D9CB] bg-[#EEF5F0]/60 p-3.5 space-y-1.5">
                <div className="font-medium text-[#3F6E4F]">
                  Successfully Supported ({report.summary.fullySupportedLanguages.length}/23)
                </div>
                <p className="leading-relaxed text-[#292D25]">
                  {report.summary.fullySupportedLanguages.join(', ') || 'None'}
                </p>
              </div>

              <div className="rounded border border-[#E3C8AF] bg-[#FAF2EA]/70 p-3.5 space-y-1.5">
                <div className="font-medium text-[#9E5A3C]">
                  Partially Supported ({report.summary.partiallySupportedLanguages.length}/23)
                </div>
                <p className="leading-relaxed text-[#292D25]">
                  {report.summary.partiallySupportedLanguages.join(', ') || 'None'}
                </p>
                {report.summary.exactFailureReasons.length > 0 && (
                  <ul className="space-y-1 pt-1 text-[11px] text-[#77796E]">
                    {report.summary.exactFailureReasons.map((f, idx) => (
                      <li key={`${f.language}-${idx}`}>
                        <strong className="text-[#292D25]">{f.language}</strong> ({f.phase}):{' '}
                        {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3.5 space-y-1.5">
                <div className="font-medium text-[#292D25]">
                  Failed API Languages ({report.summary.failedLanguages.length}/23)
                </div>
                <p className="leading-relaxed text-[#77796E]">
                  {report.summary.failedLanguages.length > 0
                    ? report.summary.failedLanguages.join(', ')
                    : 'None — all 23 languages generated valid 2048d live embeddings.'}
                </p>
              </div>
            </div>

            {report.summary.incorrectInfrastructureMatches.length > 0 && (
              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3.5 space-y-2">
                <div className="text-xs font-medium text-[#292D25]">
                  Incorrect Rank-1 Infrastructure Matches Recorded Separately (
                  {report.summary.incorrectInfrastructureMatches.length} of{' '}
                  {report.overall.totalConceptQueries} live concept queries)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-[#DCD9CE] font-sans text-[#77796E]">
                        <th className="py-1 pr-3 font-medium">Language</th>
                        <th className="py-1 pr-3 font-medium">Concept</th>
                        <th className="py-1 pr-3 font-medium">Expected</th>
                        <th className="py-1 pr-3 font-medium">Predicted #1</th>
                        <th className="py-1 pr-3 text-right font-medium">Expected Rank</th>
                        <th className="py-1 text-right font-medium">Top-1 Sim</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE0]">
                      {report.summary.incorrectInfrastructureMatches.map((m, i) => (
                        <tr key={`${m.language}-${m.concept}-${i}`}>
                          <td className="py-1 pr-3 font-sans font-medium text-[#292D25]">
                            {m.language}
                          </td>
                          <td className="py-1 pr-3 font-sans text-[#77796E]">
                            {m.concept}
                          </td>
                          <td className="py-1 pr-3 text-[#292D25]">{m.expectedNode}</td>
                          <td className="py-1 pr-3 text-[#9E5A3C]">{m.predictedTop1}</td>
                          <td className="py-1 pr-3 text-right text-[#292D25]">
                            #{m.expectedRank ?? '>5'}
                          </td>
                          <td className="py-1 text-right text-[#77796E]">
                            {m.top1Score.toFixed(4)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {report.summary.languagesRequiringFurtherEvaluation.length > 0 && (
              <div className="rounded border border-[#DCD9CE] bg-[#F8F6EF] p-3.5 space-y-1.5 text-xs">
                <div className="font-medium text-[#292D25]">
                  Languages Flagged for Further Linguistic / Domain Evaluation (
                  {report.summary.languagesRequiringFurtherEvaluation.length})
                </div>
                <ul className="space-y-1 text-[11px] text-[#77796E]">
                  {report.summary.languagesRequiringFurtherEvaluation.map((item) => (
                    <li key={item.language}>
                      <strong className="text-[#292D25]">{item.language}:</strong>{' '}
                      {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
