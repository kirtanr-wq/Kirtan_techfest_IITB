import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Layers,
  ShieldCheck,
  Target,
} from 'lucide-react';
import {
  WORKFLOW_SCENARIOS,
  type WorkflowScenarioPreset,
} from '../engine/cityNetwork.ts';
import type { FaultInjection, InfraNode } from '../engine/types.ts';
import {
  ModuleContextBanner,
  type ConfirmActionConfig,
} from './WorkflowChrome.tsx';

interface ScenarioSelectionModuleProps {
  nodes: InfraNode[];
  activeScenarioId: string;
  activeFaults: FaultInjection[];
  hasUnsavedProgress: boolean;
  onLoadScenario: (id: string) => void;
  onContinueToTwin: () => void;
  requestConfirm?: (cfg: ConfirmActionConfig) => void;
}

export const ScenarioSelectionModule: React.FC<ScenarioSelectionModuleProps> = ({
  nodes,
  activeScenarioId,
  activeFaults,
  hasUnsavedProgress,
  onLoadScenario,
  onContinueToTwin,
  requestConfirm,
}) => {
  const initialSelected =
    WORKFLOW_SCENARIOS.find((s) => s.id === activeScenarioId)?.id ??
    WORKFLOW_SCENARIOS[1].id;
  const [previewScenarioId, setPreviewScenarioId] = useState<string>(initialSelected);

  const selectedPreset: WorkflowScenarioPreset =
    WORKFLOW_SCENARIOS.find((s) => s.id === previewScenarioId) ??
    WORKFLOW_SCENARIOS[0];

  const isAlreadyLoaded = activeScenarioId === selectedPreset.id;

  const handleConfirmLoad = () => {
    const runLoad = () => {
      onLoadScenario(selectedPreset.id);
    };

    if (requestConfirm && (hasUnsavedProgress || activeFaults.length > 0 || !isAlreadyLoaded)) {
      requestConfirm({
        title: `Load "${selectedPreset.name}" Scenario?`,
        description: `Replace the current active simulation (${activeFaults.length} fault(s)) with "${selectedPreset.name}".`,
        consequence: `${selectedPreset.faults.length} initial fault(s), ${selectedPreset.recommendedCrews} repair crew(s), and a ${selectedPreset.defaultHorizon}-tick horizon will be loaded at T+0.`,
        confirmLabel: `Load ${selectedPreset.name} Scenario`,
        tone: selectedPreset.faults.length > 0 ? 'warning' : 'primary',
        onConfirm: runLoad,
      });
    } else {
      runLoad();
    }
  };

  return (
    <div className="space-y-6">
      <ModuleContextBanner
        stageLabel="STAGE 02 · SCENARIO SELECTION"
        title="Select & Load Infrastructure Scenario"
        whatItDoes="Provides structured baseline and disaster scenarios with transparent initial faults, resource constraints, and operational objectives."
        whyNeeded="Separates choosing a scenario from resetting your active workspace so you can inspect conditions before loading them."
        whatToDo="Click any scenario card to inspect its initial conditions, then load it into the simulator before opening the City Digital Twin."
        nextStepLabel="Continue to City Digital Twin"
        onNextStep={onContinueToTwin}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 5 Scenario Selector Cards */}
        <div className="lg:col-span-6 space-y-3">
          {WORKFLOW_SCENARIOS.map((sc, idx) => {
            const isPreviewed = sc.id === selectedPreset.id;
            const isLoaded = sc.id === activeScenarioId;

            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setPreviewScenarioId(sc.id)}
                className={`w-full rounded-lg border p-4 text-left transition-colors ${
                  isPreviewed
                    ? 'border-cyan-500/60 bg-cyan-950/25'
                    : 'border-slate-800 bg-[#111827] hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      0{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-100">
                      {sc.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    {isLoaded && (
                      <span className="rounded border border-emerald-500/40 bg-emerald-950/40 px-1.5 py-0.5 text-emerald-300">
                        ACTIVE IN ENGINE
                      </span>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        sc.faults.length === 0
                          ? 'bg-emerald-950/40 text-emerald-300'
                          : 'bg-rose-950/40 text-rose-300'
                      }`}
                    >
                      {sc.faults.length} fault{sc.faults.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {sc.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right: Detailed Scenario Briefing & Explicit Load Confirmation */}
        <div className="lg:col-span-6">
          <div className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-5 sticky top-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="font-mono text-[11px] uppercase text-cyan-400">
                  Scenario Specification
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-100">
                  {selectedPreset.name}
                </h2>
                <p className="text-xs text-slate-400">{selectedPreset.subtitle}</p>
              </div>
              {isAlreadyLoaded ? (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Loaded
                </span>
              ) : (
                <span className="rounded border border-slate-700 bg-[#0B111B] px-2.5 py-1 font-mono text-[11px] text-slate-300">
                  Preview Only
                </span>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded border border-slate-800 bg-[#0B111B] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Initial Conditions
                </div>
                <p className="text-slate-400">{selectedPreset.initialConditions}</p>
              </div>

              <div className="rounded border border-slate-800 bg-[#0B111B] p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <Layers className="h-3.5 w-3.5 text-cyan-400" />
                  Affected Infrastructure Systems
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPreset.affectedSystems.map((sys) => (
                    <span
                      key={sys}
                      className="rounded border border-slate-700 bg-[#080E17] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                    >
                      {sys}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded border border-slate-800 bg-[#0B111B] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <Target className="h-3.5 w-3.5 text-emerald-400" />
                  Simulation Objective
                </div>
                <p className="text-slate-400">{selectedPreset.objective}</p>
              </div>
            </div>

            {/* Fault Payload Breakdown */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Configured Fault Events ({selectedPreset.faults.length})
              </div>
              {selectedPreset.faults.length === 0 ? (
                <div className="flex items-center gap-2 rounded border border-emerald-500/30 bg-emerald-950/20 px-3 py-2.5 text-xs text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Nominal city state — zero initial faults injected.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedPreset.faults.map((f) => {
                    const node = nodes.find((n) => n.id === f.nodeId);
                    return (
                      <div
                        key={f.nodeId}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#0B111B] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-cyan-400 mr-1.5">
                            {node?.code ?? f.nodeId}
                          </span>
                          <span className="text-slate-200">
                            {node?.name ?? f.nodeId}
                          </span>
                          {f.label && (
                            <span className="ml-2 text-[11px] text-slate-400">
                              — {f.label}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-rose-400 tabular-nums">
                          {Math.round(f.severity * 100)}% @ T+{f.startTick}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Resource Envelope */}
            <div className="grid grid-cols-3 gap-2.5 rounded border border-slate-800 bg-[#0B111B] p-3 text-xs font-mono">
              <div>
                <div className="text-[10px] text-slate-500">Repair Crews</div>
                <div className="font-semibold text-slate-100">
                  {selectedPreset.recommendedCrews} crews
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Spare Parts</div>
                <div className="font-semibold text-slate-100">
                  {selectedPreset.recommendedSpareParts} units
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Horizon</div>
                <div className="font-semibold text-cyan-400">
                  {selectedPreset.defaultHorizon} ticks
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleConfirmLoad}
                className="flex flex-1 items-center justify-center gap-2 rounded-md bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap"
              >
                <Cpu className="h-4 w-4" />
                Load {selectedPreset.name} Scenario
              </button>
              <button
                type="button"
                onClick={onContinueToTwin}
                className="flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#0B111B] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
              >
                Continue to City Digital Twin
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
