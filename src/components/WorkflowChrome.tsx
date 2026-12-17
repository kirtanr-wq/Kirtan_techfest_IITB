import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Info,
  X,
} from 'lucide-react';

export type ModuleTab =
  | 'overview'
  | 'scenarios'
  | 'twin'
  | 'failure'
  | 'lab'
  | 'field'
  | 'recovery'
  | 'results'
  | 'history'
  | 'methodology';

export type WorkflowStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface WorkflowStageDef {
  stage: WorkflowStageNumber;
  code: string;
  label: string;
  targetTab: ModuleTab;
  hint: string;
}

export const WORKFLOW_STAGES: WorkflowStageDef[] = [
  {
    stage: 1,
    code: '01',
    label: 'Overview',
    targetTab: 'overview',
    hint: 'Review city resilience state & choose starting path',
  },
  {
    stage: 2,
    code: '02',
    label: 'Scenario',
    targetTab: 'scenarios',
    hint: 'Select & load disaster or baseline conditions',
  },
  {
    stage: 3,
    code: '03',
    label: 'Digital Twin',
    targetTab: 'twin',
    hint: 'Inspect nodes, dependencies, reserves & critical paths',
  },
  {
    stage: 4,
    code: '04',
    label: 'Failure Analysis',
    targetTab: 'failure',
    hint: 'Identify vulnerable clusters & domino bottlenecks',
  },
  {
    stage: 5,
    code: '05',
    label: 'Fault Injection',
    targetTab: 'twin',
    hint: 'Preview hypothetical impact & trigger controlled faults',
  },
  {
    stage: 6,
    code: '06',
    label: 'Simulation',
    targetTab: 'twin',
    hint: 'Run cascade timeline across ticks & track degradation',
  },
  {
    stage: 7,
    code: '07',
    label: 'Recovery',
    targetTab: 'recovery',
    hint: 'Calculate optimal crew plan & execute recovery',
  },
  {
    stage: 8,
    code: '08',
    label: 'Results',
    targetTab: 'results',
    hint: 'Compare pre/post-recovery outcomes & save run',
  },
];

interface WorkflowStepperProps {
  activeStage: WorkflowStageNumber;
  completedStages: Set<WorkflowStageNumber>;
  onSelectStage: (stage: WorkflowStageDef) => void;
}

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  activeStage,
  completedStages,
  onSelectStage,
}) => {
  return (
    <div
      aria-label="Operational Workflow Progress"
      className="shrink-0 border-b border-slate-800/80 bg-[#0A101B] px-4 py-2 overflow-x-auto"
    >
      <div className="flex items-center gap-1.5 min-w-max">
        {WORKFLOW_STAGES.map((item, idx) => {
          const isActive = item.stage === activeStage;
          const isDone = completedStages.has(item.stage) && !isActive;

          return (
            <React.Fragment key={item.stage}>
              <button
                type="button"
                onClick={() => onSelectStage(item)}
                title={item.hint}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-cyan-500/50 bg-cyan-950/50 text-cyan-200 font-semibold'
                    : isDone
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300 hover:bg-emerald-950/40'
                    : 'border-slate-800 bg-[#0D1522] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-sm font-mono text-[10px] font-semibold ${
                    isActive
                      ? 'bg-cyan-500 text-[#080E17]'
                      : isDone
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {isDone ? <Check className="h-2.5 w-2.5" /> : item.code}
                </span>
                <span>{item.label}</span>
              </button>
              {idx < WORKFLOW_STAGES.length - 1 && (
                <span className="text-slate-700 text-[10px] select-none">→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface ModuleContextBannerProps {
  stageLabel: string;
  title: string;
  whatItDoes: string;
  whyNeeded: string;
  whatToDo: string;
  nextStepLabel?: string;
  onNextStep?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  compact?: boolean;
}

export const ModuleContextBanner: React.FC<ModuleContextBannerProps> = ({
  stageLabel,
  title,
  whatItDoes,
  whyNeeded,
  whatToDo,
  nextStepLabel,
  onNextStep,
  secondaryActionLabel,
  onSecondaryAction,
  compact = false,
}) => {
  if (compact) {
    return (
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#0D1522] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="rounded border border-cyan-500/30 bg-cyan-950/40 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 whitespace-nowrap">
            {stageLabel}
          </span>
          <span className="font-semibold text-slate-100 whitespace-nowrap">
            {title}:
          </span>
          <span className="text-slate-300 truncate">{whatToDo}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap"
            >
              {secondaryActionLabel}
            </button>
          )}
          {nextStepLabel && onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="inline-flex items-center gap-1 rounded bg-cyan-600/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-500 whitespace-nowrap"
            >
              {nextStepLabel}
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={`${title} Operational Guide`}
      className="rounded-lg border border-slate-800 bg-[#0D1522] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded border border-cyan-500/30 bg-cyan-950/40 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 whitespace-nowrap">
            {stageLabel}
          </span>
          <h1 className="text-base font-semibold tracking-tight text-slate-100">
            {title}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="rounded-md border border-slate-700 bg-[#0B111B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap"
            >
              {secondaryActionLabel}
            </button>
          )}
          {nextStepLabel && onNextStep && (
            <button
              type="button"
              onClick={onNextStep}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap"
            >
              <span>{nextStepLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 text-xs">
        <div className="rounded border border-slate-800/80 bg-[#0B111B] px-3 py-2">
          <div className="flex items-center gap-1.5 font-medium text-slate-300 mb-0.5">
            <Info className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            What this module does
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">{whatItDoes}</p>
        </div>
        <div className="rounded border border-slate-800/80 bg-[#0B111B] px-3 py-2">
          <div className="flex items-center gap-1.5 font-medium text-slate-300 mb-0.5">
            <Compass className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            Why it is needed
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">{whyNeeded}</p>
        </div>
        <div className="rounded border border-slate-800/80 bg-[#0B111B] px-3 py-2">
          <div className="flex items-center gap-1.5 font-medium text-slate-300 mb-0.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Action here
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">{whatToDo}</p>
        </div>
      </div>
    </section>
  );
};

export interface ConfirmActionConfig {
  title: string;
  description: string;
  consequence: string;
  confirmLabel: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
}

interface ConfirmActionModalProps {
  config: ConfirmActionConfig | null;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  config,
  onCancel,
}) => {
  if (!config) return null;

  const confirmClass =
    config.tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : config.tone === 'warning'
      ? 'bg-amber-600 hover:bg-amber-500 text-white'
      : 'bg-cyan-600 hover:bg-cyan-500 text-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-[#0E1624] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${
                config.tone === 'danger'
                  ? 'text-rose-400'
                  : config.tone === 'warning'
                  ? 'text-amber-400'
                  : 'text-cyan-400'
              }`}
            />
            <h2
              id="confirm-modal-title"
              className="text-sm font-semibold text-slate-100"
            >
              {config.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="text-slate-400 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          {config.description}
        </p>

        <div className="rounded border border-slate-800 bg-[#080E17] px-3 py-2 text-[11px] text-slate-400">
          <span className="font-semibold text-slate-300">Simulation impact: </span>
          {config.consequence}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-700 bg-[#0B111B] px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              config.onConfirm();
              onCancel();
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${confirmClass}`}
          >
            {config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
