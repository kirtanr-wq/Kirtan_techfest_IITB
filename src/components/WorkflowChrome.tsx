import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  HelpCircle,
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
    hint: 'Review city resilience state',
  },
  {
    stage: 2,
    code: '02',
    label: 'Scenario',
    targetTab: 'scenarios',
    hint: 'Select baseline or disruption scenario',
  },
  {
    stage: 3,
    code: '03',
    label: 'Digital Twin',
    targetTab: 'twin',
    hint: 'Inspect nodes and dependencies',
  },
  {
    stage: 4,
    code: '04',
    label: 'Failure Analysis',
    targetTab: 'failure',
    hint: 'Identify vulnerable clusters and bottlenecks',
  },
  {
    stage: 5,
    code: '05',
    label: 'Fault Injection',
    targetTab: 'twin',
    hint: 'Preview impact and trigger faults',
  },
  {
    stage: 6,
    code: '06',
    label: 'Simulation',
    targetTab: 'twin',
    hint: 'Run cascade timeline across ticks',
  },
  {
    stage: 7,
    code: '07',
    label: 'Recovery',
    targetTab: 'recovery',
    hint: 'Optimise crew dispatch and recovery',
  },
  {
    stage: 8,
    code: '08',
    label: 'Results',
    targetTab: 'results',
    hint: 'Compare pre and post-recovery outcomes',
  },
];

interface WorkflowStepperProps {
  activeStage: WorkflowStageNumber;
  completedStages: Set<WorkflowStageNumber>;
  onSelectStage: (stage: WorkflowStageDef) => void;
}

/**
 * Retained strictly as an exported symbol for unit-test compatibility;
 * not mounted in the workspace UI.
 */
export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  activeStage,
  completedStages,
  onSelectStage,
}) => {
  return (
    <div
      aria-label="Operational Workflow Progress"
      className="shrink-0 border-b border-[#DCD9CE] bg-[#FFFEFA] px-4 py-2 overflow-x-auto"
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
                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-[#777B59] bg-[#ECEEE4] text-[#292D25] font-medium'
                    : isDone
                    ? 'border-[#DCD9CE] bg-[#F5F3EB] text-[#3F6E4F]'
                    : 'border-[#DCD9CE] bg-[#FFFEFA] text-[#77796E] hover:text-[#292D25]'
                }`}
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm font-mono text-[10px]">
                  {isDone ? <Check className="h-2.5 w-2.5" /> : item.code}
                </span>
                <span>{item.label}</span>
              </button>
              {idx < WORKFLOW_STAGES.length - 1 && (
                <span className="text-[#BDB9AA] text-[10px] select-none">→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: React.ReactNode;
  onReplayDemo?: () => void;
  demoActive?: boolean;
}

/**
 * Unified, restrained workspace page header.
 * Replaces tutorial banners with a single clear heading, concise context, and primary actions.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  onReplayDemo,
  demoActive = false,
}) => {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCD9CE] pb-4">
      <div className="min-w-0 space-y-1">
        <h1 className="text-xl font-medium tracking-tight text-[#292D25]">
          {title}
        </h1>
        <p className="text-xs text-[#77796E]">{description}</p>
      </div>
      {(actions || (onReplayDemo && !demoActive)) && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onReplayDemo && !demoActive && (
            <button
              type="button"
              onClick={onReplayDemo}
              aria-label={`Open ${title} guided walkthrough`}
              className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#777B59] hover:text-[#292D25] transition-colors whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#777B59]" />
              Page Guide
            </button>
          )}
          {actions}
        </div>
      )}
    </div>
  );
};

interface DisclosureSectionProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Clean expandable container for secondary or advanced technical details.
 */
export const DisclosureSection: React.FC<DisclosureSectionProps> = ({
  title,
  summary,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-md border border-[#DCD9CE] bg-[#FFFEFA]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#F8F6EF]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {open ? (
            <ChevronDown className="h-4 w-4 text-[#77796E] shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#77796E] shrink-0" />
          )}
          <span className="font-display text-sm font-medium text-[#292D25] truncate">
            {title}
          </span>
        </div>
        {summary && (
          <span className="font-mono text-[11px] text-[#77796E] tabular-nums shrink-0">
            {summary}
          </span>
        )}
      </button>
      {open && (
        <div className="border-t border-[#DCD9CE] p-5">{children}</div>
      )}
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
      ? 'bg-[#A83E3B] hover:bg-[#8E3230] text-[#FFFEFA]'
      : config.tone === 'warning'
      ? 'bg-[#B66D50] hover:bg-[#9D5B40] text-[#FFFEFA]'
      : 'bg-[#777B59] hover:bg-[#63674A] text-[#FFFEFA]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292D25]/45 p-4"
    >
      <div className="w-full max-w-md rounded-md border border-[#DCD9CE] bg-[#FFFEFA] p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                config.tone === 'danger'
                  ? 'text-[#A83E3B]'
                  : config.tone === 'warning'
                  ? 'text-[#B66D50]'
                  : 'text-[#777B59]'
              }`}
            />
            <h2
              id="confirm-modal-title"
              className="text-sm font-medium text-[#292D25]"
            >
              {config.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="text-[#77796E] hover:text-[#292D25] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#292D25]/85">
          {config.description}
        </p>

        <div className="rounded border border-[#DCD9CE] bg-[#F5F3EB] px-3 py-2 text-[11px] text-[#77796E]">
          <span className="font-medium text-[#292D25]">Impact: </span>
          {config.consequence}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-3.5 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#BDB9AA] hover:text-[#292D25] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              config.onConfirm();
              onCancel();
            }}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${confirmClass}`}
          >
            {config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
