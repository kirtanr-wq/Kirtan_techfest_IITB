import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  GitBranch,
  Layers,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type {
  CityImpactAnalysis,
  CityStoryEvent,
  StoryPhase,
} from '../engine/cityImpact.ts';

interface CityImpactSectionProps {
  analysis: CityImpactAnalysis;
  onInspectNodeInTwin?: (nodeId: string) => void;
  onOpenScenarios?: () => void;
  onOpenRecoveryOpt?: () => void;
  highlightStory?: boolean;
  highlightComparison?: boolean;
  highlightTimeline?: boolean;
}

const PHASE_META: Record<
  StoryPhase,
  { label: string; dotClass: string; badgeClass: string }
> = {
  INITIAL_INCIDENT: {
    label: 'Initial Incident',
    dotClass: 'bg-[#A83E3B]',
    badgeClass: 'border-[#E4BEBC] bg-[#F9ECEB] text-[#A83E3B]',
  },
  DIRECT_IMPACT: {
    label: 'Direct Impact',
    dotClass: 'bg-[#B66D50]',
    badgeClass: 'border-[#E0C3B4] bg-[#F8EFEA] text-[#9D5B40]',
  },
  SECONDARY_CASCADE: {
    label: 'Secondary Cascade',
    dotClass: 'bg-[#966424]',
    badgeClass: 'border-[#E2D3B5] bg-[#FAF5E8] text-[#84571D]',
  },
  INTERVENTION: {
    label: 'Intervention',
    dotClass: 'bg-[#3B6E8C]',
    badgeClass: 'border-[#C5D8E3] bg-[#EEF4F8] text-[#2F5B74]',
  },
  RECOVERY: {
    label: 'Recovery',
    dotClass: 'bg-[#3F6E4F]',
    badgeClass: 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]',
  },
};

export const CityImpactSection: React.FC<CityImpactSectionProps> = ({
  analysis,
  onInspectNodeInTwin,
  onOpenScenarios,
  onOpenRecoveryOpt,
  highlightStory = false,
  highlightComparison = false,
  highlightTimeline = false,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [phaseFilter, setPhaseFilter] = useState<StoryPhase | 'ALL'>('ALL');

  const filteredTimeline = useMemo(() => {
    if (phaseFilter === 'ALL') return analysis.chronologicalTimeline;
    return analysis.chronologicalTimeline.filter((e) => e.phase === phaseFilter);
  }, [analysis.chronologicalTimeline, phaseFilter]);

  const selectedEvent: CityStoryEvent | null = useMemo(() => {
    if (filteredTimeline.length === 0) return null;
    if (selectedEventId) {
      const match = filteredTimeline.find((e) => e.id === selectedEventId);
      if (match) return match;
    }
    return filteredTimeline[0];
  }, [filteredTimeline, selectedEventId]);

  const ring = (active: boolean) =>
    active
      ? 'ring-2 ring-[#777B59] ring-offset-2 ring-offset-[#F5F3EB] relative z-20 transition-shadow duration-200'
      : '';

  // Empty state when no simulation fault has been run yet
  if (!analysis.hasIncident) {
    return (
      <section
        aria-label="City Impact & Changes"
        data-demo-target="impact-story"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-6 space-y-4 ${ring(
          highlightStory
        )}`}
      >
        <div className="space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#777B59]">
            City Impact &amp; Changes
          </div>
          <h2 className="font-display text-lg font-medium text-[#292D25]">
            Navapur is currently operating normally
          </h2>
          <p className="text-xs leading-relaxed text-[#77796E] max-w-2xl">
            No infrastructure faults are active in this scenario, so no cascading failures or recovery changes have occurred yet. Load a disruption scenario or trigger a fault in the Digital Twin to see a step-by-step plain-language breakdown of what changed across the city.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {onOpenScenarios && (
            <button
              type="button"
              onClick={onOpenScenarios}
              className="inline-flex items-center gap-1.5 rounded bg-[#777B59] px-3.5 py-2 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors"
            >
              <Layers className="h-3.5 w-3.5" />
              Choose a Disruption Scenario
            </button>
          )}
          {onInspectNodeInTwin && (
            <button
              type="button"
              onClick={() => onInspectNodeInTwin('E-01')}
              className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3.5 py-2 text-xs font-medium text-[#292D25] hover:border-[#777B59] transition-colors"
            >
              Trigger Fault in Digital Twin
              <ArrowUpRight className="h-3.5 w-3.5 text-[#777B59]" />
            </button>
          )}
        </div>
      </section>
    );
  }

  const {
    whatChanged,
    whatHappenedNext,
    whatElseChanged,
    whatWasDone,
    beforeAfterComparison,
  } = analysis;

  return (
    <section aria-label="City Impact & Changes" className="space-y-8">
      {/* Header & Plain-Language Headline */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#777B59]">
            City Impact &amp; Changes
          </span>
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
              whatWasDone.interventionMode === 'EXECUTED'
                ? 'border-[#C6DBC9] bg-[#EEF4EF] text-[#2F533B]'
                : 'border-[#DCD9CE] bg-[#F8F6EF] text-[#5C5F54]'
            }`}
          >
            {whatWasDone.modeLabel}
          </span>
        </div>
        <h2 className="font-display text-lg font-medium text-[#292D25] leading-snug">
          {analysis.headline}
        </h2>
      </div>

      {/* 1. VISUAL BEFORE-AND-AFTER CITY COMPARISON (3 States) */}
      <div
        data-demo-target="impact-comparison"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${ring(
          highlightComparison
        )}`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-[#292D25]">
              Before-and-After City Comparison
            </h3>
            <p className="text-xs text-[#77796E]">
              Actual simulated city condition before the outage, after cascading disruption, and after recovery actions
            </p>
          </div>
          <span className="font-mono text-xs font-medium text-[#3F6E4F] tabular-nums">
            {beforeAfterComparison.availabilityGainPct >= 0 ? '+' : ''}
            {beforeAfterComparison.availabilityGainPct.toFixed(1)}% avg availability preserved ·{' '}
            {beforeAfterComparison.serviceLossAvoided.toFixed(1)} loss avoided
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              key: 'orig',
              step: '01 · Baseline',
              state: beforeAfterComparison.original,
              accentBar: 'bg-[#3F6E4F]',
              accentText: 'text-[#3F6E4F]',
              bgTint: 'bg-[#F8F6EF]',
            },
            {
              key: 'inc',
              step: '02 · After Incident',
              state: beforeAfterComparison.afterIncident,
              accentBar: 'bg-[#A83E3B]',
              accentText: 'text-[#A83E3B]',
              bgTint: 'bg-[#FAF3F2]',
            },
            {
              key: 'rec',
              step: '03 · After Recovery',
              state: beforeAfterComparison.afterRecovery,
              accentBar: 'bg-[#777B59]',
              accentText: 'text-[#3F6E4F]',
              bgTint: 'bg-[#F3F5EE]',
            },
          ].map(({ key, step, state, accentBar, accentText, bgTint }) => (
            <div
              key={key}
              className={`rounded border border-[#DCD9CE] ${bgTint} p-4 space-y-3`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#77796E]">
                  {step}
                </span>
                <span className={`font-mono text-lg font-semibold tabular-nums ${accentText}`}>
                  {state.availabilityPct.toFixed(1)}%
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E2D7]">
                <div
                  className={`h-full rounded-full ${accentBar}`}
                  style={{
                    width: `${Math.max(2, Math.min(100, state.availabilityPct))}%`,
                  }}
                />
              </div>

              <div className="text-xs font-medium text-[#292D25]">
                {state.label}
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 border-t border-[#DCD9CE]/70 text-[11px] font-mono tabular-nums">
                <div>
                  <dt className="font-sans text-[#77796E]">Operational</dt>
                  <dd className="font-semibold text-[#292D25]">
                    {state.operationalCount} / {beforeAfterComparison.original.operationalCount}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[#77796E]">Disrupted</dt>
                  <dd
                    className={`font-semibold ${
                      state.disruptedCount > 0 ? 'text-[#A83E3B]' : 'text-[#3F6E4F]'
                    }`}
                  >
                    {state.disruptedCount} ({state.failedCount} failed)
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[#77796E]">Unmet Demand</dt>
                  <dd className="text-[#292D25]">{state.unmetDemandPct.toFixed(1)}%</dd>
                </div>
                <div>
                  <dt className="font-sans text-[#77796E]">Min Floor</dt>
                  <dd className="text-[#292D25]">{state.minAvailabilityPct.toFixed(1)}%</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>

        <p className="text-xs leading-relaxed text-[#292D25]/85 border-t border-[#ECEAE0] pt-3">
          {beforeAfterComparison.summary}
        </p>
      </div>

      {/* 2. FIVE-PART PLAIN-LANGUAGE CAUSAL STORY (A → E) */}
      <div
        data-demo-target="impact-story"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] divide-y divide-[#ECEAE0] ${ring(
          highlightStory
        )}`}
      >
        {/* A. What Changed? */}
        <div className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#A83E3B]" />
            <h3 className="font-display text-sm font-semibold text-[#292D25]">
              A. What changed?
            </h3>
            <span className="font-mono text-[11px] text-[#77796E]">
              {whatChanged.incidents.length} initial event
              {whatChanged.incidents.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#5C5F54]">
            {whatChanged.summary}
          </p>
          <ul className="space-y-2 pt-1">
            {whatChanged.incidents.map((inc) => (
              <li
                key={`${inc.nodeId}-${inc.startTick}`}
                className="flex flex-wrap items-start justify-between gap-2 border-l-2 border-[#A83E3B] pl-3 py-0.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-[#292D25] leading-relaxed">
                    {inc.plainExplanation}
                  </div>
                  <div className="font-mono text-[11px] text-[#77796E]">
                    Initial state: {inc.initialState} · Sector: {inc.sectorLabel} · Trigger: T+{inc.startTick}
                  </div>
                </div>
                {onInspectNodeInTwin && (
                  <button
                    type="button"
                    onClick={() => onInspectNodeInTwin(inc.nodeId)}
                    className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2 py-1 font-mono text-[11px] text-[#292D25] hover:border-[#777B59] transition-colors shrink-0"
                  >
                    {inc.code}
                    <ArrowUpRight className="h-3 w-3 text-[#777B59]" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* B. What Happened Next? (Direct 1-Hop Consequences) */}
        <div className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B66D50]" />
            <h3 className="font-display text-sm font-semibold text-[#292D25]">
              B. What happened next?
            </h3>
            <span className="font-mono text-[11px] text-[#77796E]">
              {whatHappenedNext.directImpacts.length} direct dependent
              {whatHappenedNext.directImpacts.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#5C5F54]">
            {whatHappenedNext.summary}
          </p>
          {whatHappenedNext.directImpacts.length > 0 && (
            <ul className="space-y-2 pt-1">
              {whatHappenedNext.directImpacts.map((dir) => (
                <li
                  key={dir.nodeId}
                  className="flex flex-wrap items-start justify-between gap-2 border-l-2 border-[#B66D50] pl-3 py-0.5 text-xs"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="text-[#292D25] leading-relaxed">
                      {dir.plainExplanation}
                    </div>
                    <div className="font-mono text-[11px] text-[#77796E]">
                      Direct link: {dir.sourceCode} → {dir.code} ({dir.dependencyPlain}) · Link status:{' '}
                      <span
                        className={
                          dir.edgeState === 'FAILED'
                            ? 'text-[#A83E3B] font-medium'
                            : 'text-[#B66D50] font-medium'
                        }
                      >
                        {dir.edgeState}
                      </span>
                    </div>
                  </div>
                  {onInspectNodeInTwin && (
                    <button
                      type="button"
                      onClick={() => onInspectNodeInTwin(dir.nodeId)}
                      className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2 py-1 font-mono text-[11px] text-[#292D25] hover:border-[#777B59] transition-colors shrink-0"
                    >
                      {dir.code}
                      <ArrowUpRight className="h-3 w-3 text-[#777B59]" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* C. What Else Changed Because of It? (Secondary & Indirect Cascades) */}
        <div className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#966424]" />
            <h3 className="font-display text-sm font-semibold text-[#292D25]">
              C. What else changed because of it?
            </h3>
            <span className="font-mono text-[11px] text-[#77796E]">
              {whatElseChanged.indirectImpacts.length} indirect cascade
              {whatElseChanged.indirectImpacts.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#5C5F54]">
            {whatElseChanged.summary}
          </p>

          {whatElseChanged.indirectImpacts.length > 0 && (
            <ul className="space-y-2 pt-1">
              {whatElseChanged.indirectImpacts.slice(0, 8).map((ind) => (
                <li
                  key={ind.nodeId}
                  className="flex flex-wrap items-start justify-between gap-2 border-l-2 border-[#D4B475] pl-3 py-0.5 text-xs"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="text-[#292D25] leading-relaxed">
                      {ind.plainExplanation}
                    </div>
                    <div className="font-mono text-[11px] text-[#77796E]">
                      Indirect path: {ind.chainCodes.join(' → ')} · Sector: {ind.sectorLabel}
                    </div>
                  </div>
                  {onInspectNodeInTwin && (
                    <button
                      type="button"
                      onClick={() => onInspectNodeInTwin(ind.nodeId)}
                      className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#F8F6EF] px-2 py-1 font-mono text-[11px] text-[#292D25] hover:border-[#777B59] transition-colors shrink-0"
                    >
                      {ind.code}
                      <ArrowUpRight className="h-3 w-3 text-[#777B59]" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {(whatElseChanged.bottlenecks.length > 0 ||
            whatElseChanged.alternativePressure.length > 0 ||
            whatElseChanged.emergencyAndConnectivityNotes.length > 0) && (
            <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
              {whatElseChanged.bottlenecks.length > 0 && (
                <div className="rounded border border-[#ECEAE0] bg-[#F8F6EF] p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-[#292D25]">
                    <GitBranch className="h-3.5 w-3.5 text-[#B66D50]" />
                    Observed Bottlenecks
                  </div>
                  {whatElseChanged.bottlenecks.slice(0, 3).map((b) => (
                    <p key={b.nodeId} className="text-[11px] leading-relaxed text-[#5C5F54]">
                      {b.plainExplanation}
                    </p>
                  ))}
                </div>
              )}

              {(whatElseChanged.emergencyAndConnectivityNotes.length > 0 ||
                whatElseChanged.alternativePressure.length > 0) && (
                <div className="rounded border border-[#ECEAE0] bg-[#F8F6EF] p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-[#292D25]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#966424]" />
                    Emergency Services, Access &amp; Load Pressure
                  </div>
                  {whatElseChanged.emergencyAndConnectivityNotes.map((note, idx) => (
                    <p key={`em-${idx}`} className="text-[11px] leading-relaxed text-[#5C5F54]">
                      {note}
                    </p>
                  ))}
                  {whatElseChanged.alternativePressure.slice(0, 2).map((p) => (
                    <p key={p.edgeId} className="text-[11px] leading-relaxed text-[#5C5F54]">
                      {p.plainExplanation}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* D. What Was Done to Fix It? */}
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3B6E8C]" />
              <h3 className="font-display text-sm font-semibold text-[#292D25]">
                D. What was done to fix it?
              </h3>
              <span className="font-mono text-[11px] text-[#77796E]">
                {whatWasDone.repairActions.length} repair
                {whatWasDone.repairActions.length === 1 ? '' : 's'} ·{' '}
                {whatWasDone.backupSystemsActivated.length} backup
                {whatWasDone.backupSystemsActivated.length === 1 ? '' : 's'}
              </span>
            </div>
            {whatWasDone.interventionMode === 'RECOMMENDED_PLAN' && onOpenRecoveryOpt && (
              <button
                type="button"
                onClick={onOpenRecoveryOpt}
                className="inline-flex items-center gap-1 rounded border border-[#777B59] bg-[#ECEEE4] px-2.5 py-1 text-[11px] font-medium text-[#292D25] hover:bg-[#E2E5D6] transition-colors"
              >
                <Wrench className="h-3 w-3 text-[#777B59]" />
                Execute Plan in Recovery Optimisation
              </button>
            )}
          </div>

          <p className="text-xs leading-relaxed text-[#5C5F54]">
            {whatWasDone.summary}
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Crew Repairs & Portable Generators */}
            <div className="space-y-2 text-xs">
              {whatWasDone.repairActions.map((rep) => (
                <div
                  key={`${rep.nodeId}-${rep.startTick}`}
                  className="border-l-2 border-[#3B6E8C] pl-3 py-0.5 space-y-0.5"
                >
                  <div className="text-[#292D25] leading-relaxed">
                    {rep.plainExplanation}
                  </div>
                  <div className="font-mono text-[11px] text-[#77796E]">
                    {rep.crewLabel} · {rep.sparePartsUsed} spares · ₹{rep.repairCost.toFixed(1)}L
                  </div>
                </div>
              ))}
              {whatWasDone.portableGeneratorsUsed.map((gen) => (
                <div
                  key={`gen-${gen.nodeId}-${gen.startTick}`}
                  className="border-l-2 border-[#777B59] pl-3 py-0.5 text-[#292D25] leading-relaxed"
                >
                  {gen.plainExplanation}
                </div>
              ))}
            </div>

            {/* Backup Systems & Unresolved Issues */}
            <div className="space-y-2 text-xs">
              {whatWasDone.backupSystemsActivated.length > 0 && (
                <div className="rounded border border-[#ECEAE0] bg-[#F8F6EF] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-[#292D25]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#3F6E4F]" />
                    On-Site Backups Activated ({whatWasDone.backupSystemsActivated.length})
                  </div>
                  {whatWasDone.backupSystemsActivated.slice(0, 4).map((b) => (
                    <p key={b.nodeId} className="text-[11px] leading-relaxed text-[#5C5F54]">
                      {b.plainExplanation}
                    </p>
                  ))}
                </div>
              )}

              {whatWasDone.unresolvedIssues.length > 0 ? (
                <div className="rounded border border-[#E4BEBC] bg-[#F9ECEB] p-3 space-y-1">
                  <div className="font-medium text-[#A83E3B]">
                    Unresolved Issues ({whatWasDone.unresolvedIssues.length})
                  </div>
                  {whatWasDone.unresolvedIssues.slice(0, 4).map((u) => (
                    <p key={u.nodeId} className="text-[11px] leading-relaxed text-[#8E3230]">
                      <span className="font-mono font-semibold">{u.code}</span> ({u.name}) remains{' '}
                      {u.finalStatus} ({u.finalServicePct}%): {u.reason}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="rounded border border-[#C6DBC9] bg-[#EEF4EF] p-3 flex items-center gap-2 text-[#2F533B]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="text-[11px]">
                    All disrupted infrastructure returned to operational status by the end of the recovery horizon.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* E. What Improved? */}
        <div className="p-5 space-y-3 bg-[#F8F6EF]/60">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3F6E4F]" />
            <h3 className="font-display text-sm font-semibold text-[#292D25]">
              E. What improved?
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#292D25]">
            {beforeAfterComparison.summary}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 font-mono text-xs tabular-nums">
            <div>
              <span className="block font-sans text-[11px] text-[#77796E]">
                Assets Affected
              </span>
              <span className="font-semibold text-[#292D25]">
                {beforeAfterComparison.affectedNodesTotal} / {beforeAfterComparison.original.operationalCount}
              </span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-[#77796E]">
                Assets Restored
              </span>
              <span className="font-semibold text-[#3F6E4F]">
                {beforeAfterComparison.nodesRecoveredCount}
              </span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-[#77796E]">
                Service Availability
              </span>
              <span className="font-semibold text-[#3F6E4F]">
                {beforeAfterComparison.afterIncident.availabilityPct.toFixed(1)}% →{' '}
                {beforeAfterComparison.afterRecovery.availabilityPct.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-[#77796E]">
                Recovery Time
              </span>
              <span className="font-semibold text-[#292D25]">
                {beforeAfterComparison.recoveryTimeTicks} ticks
              </span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-[#77796E]">
                Disruption Avoided
              </span>
              <span className="font-semibold text-[#3F6E4F]">
                {beforeAfterComparison.serviceLossAvoided.toFixed(1)} pts
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. CHRONOLOGICAL EVENT TIMELINE & INTERACTIVE CAUSAL INSPECTOR */}
      <div
        data-demo-target="impact-timeline"
        className={`rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 space-y-4 ${ring(
          highlightTimeline
        )}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-[#292D25]">
              Chronological Event Timeline
            </h3>
            <p className="text-xs text-[#77796E]">
              Select any event to inspect what caused it and which connected assets changed because of it
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', 'All'],
                ['INITIAL_INCIDENT', 'Initial'],
                ['DIRECT_IMPACT', 'Direct'],
                ['SECONDARY_CASCADE', 'Cascade'],
                ['INTERVENTION', 'Intervention'],
                ['RECOVERY', 'Recovery'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPhaseFilter(key)}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                  phaseFilter === key
                    ? 'border-[#777B59] bg-[#ECEEE4] text-[#292D25]'
                    : 'border-[#DCD9CE] bg-[#FFFEFA] text-[#77796E] hover:text-[#292D25]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Clickable Chronological Stream */}
          <div className="lg:col-span-7 max-h-[360px] overflow-y-auto pr-1 space-y-1">
            {filteredTimeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#77796E]">
                No events recorded in this phase for the current simulation.
              </div>
            ) : (
              filteredTimeline.map((ev) => {
                const meta = PHASE_META[ev.phase];
                const isSelected = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEventId(ev.id)}
                    className={`w-full flex items-start gap-3 rounded border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#777B59] bg-[#F3F5EE]'
                        : 'border-transparent hover:bg-[#F8F6EF]'
                    }`}
                  >
                    <div className="flex flex-col items-center pt-1 shrink-0">
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#777B59] tabular-nums">
                          <Clock className="h-3 w-3" />
                          T+{ev.tick}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[#292D25]">
                        {ev.title}
                      </div>
                      <div className="text-[11px] text-[#77796E] line-clamp-1">
                        {ev.plainExplanation}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#77796E] tabular-nums shrink-0 pt-0.5">
                      {ev.servicePct}%
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Selected Event Causal Inspector */}
          <div className="lg:col-span-5 rounded border border-[#DCD9CE] bg-[#F8F6EF] p-4 space-y-3">
            {selectedEvent ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-[10px] font-medium ${
                        PHASE_META[selectedEvent.phase].badgeClass
                      }`}
                    >
                      {PHASE_META[selectedEvent.phase].label} · T+{selectedEvent.tick}
                    </span>
                    <h4 className="font-display text-sm font-semibold text-[#292D25]">
                      {selectedEvent.nodeName} ({selectedEvent.nodeCode})
                    </h4>
                    <div className="text-[11px] text-[#77796E]">
                      {selectedEvent.sectorLabel} · Service level: {selectedEvent.servicePct}%
                    </div>
                  </div>
                  {onInspectNodeInTwin && (
                    <button
                      type="button"
                      onClick={() => onInspectNodeInTwin(selectedEvent.nodeId)}
                      className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-[11px] font-medium text-[#292D25] hover:border-[#777B59] transition-colors shrink-0"
                    >
                      View in Twin
                      <ArrowUpRight className="h-3 w-3 text-[#777B59]" />
                    </button>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[#292D25] border-t border-[#DCD9CE] pt-3">
                  {selectedEvent.plainExplanation}
                </p>

                {selectedEvent.triggeredBy && (
                  <div className="space-y-1 text-xs border-t border-[#DCD9CE] pt-3">
                    <div className="text-[11px] font-medium text-[#77796E]">
                      Caused by upstream dependency
                    </div>
                    <div className="flex items-center gap-1.5 text-[#292D25]">
                      <span className="font-mono font-semibold text-[#B66D50]">
                        {selectedEvent.triggeredBy.code}
                      </span>
                      <span>{selectedEvent.triggeredBy.name}</span>
                      <ArrowRight className="h-3 w-3 text-[#77796E]" />
                      <span className="text-[#77796E]">
                        {selectedEvent.triggeredBy.dependencyPlain}
                      </span>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 text-xs border-t border-[#DCD9CE] pt-3">
                  <div className="text-[11px] font-medium text-[#77796E]">
                    Connected downstream consequences ({selectedEvent.downstreamConsequences.length})
                  </div>
                  {selectedEvent.downstreamConsequences.length === 0 ? (
                    <p className="text-[11px] text-[#77796E]">
                      No additional downstream facilities lost service directly from this node.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {selectedEvent.downstreamConsequences.map((c) => (
                        <li
                          key={c.nodeId}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-[#292D25] truncate">
                            <span className="font-mono font-semibold text-[#777B59] mr-1">
                              {c.code}
                            </span>
                            {c.name}{' '}
                            <span className="text-[#77796E]">({c.dependencyPlain})</span>
                          </span>
                          <span className="font-mono text-[#A83E3B] shrink-0 tabular-nums">
                            {c.worstServicePct}% min
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-[#77796E]">
                Select any event on the timeline to inspect its causes and consequences.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
