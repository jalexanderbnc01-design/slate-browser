import React, { useState } from 'react';
import {
  Circle,
  Square,
  Save,
  Play,
  ShieldCheck,
  Trash2,
  Lock,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import type { RecordedStep, RecordedWorkflow } from '../types';

interface ActionRecorderPanelProps {
  isRecording: boolean;
  recordedSteps: RecordedStep[];
  workflows: RecordedWorkflow[];
  onToggleRecording: () => void;
  onClearRecordedSteps: () => void;
  onUpdateRecordedStep: (stepId: string, patch: Partial<RecordedStep>) => void;
  onDeleteRecordedStep: (stepId: string) => void;
  onSaveWorkflow: (name: string, description: string, steps: RecordedStep[]) => Promise<void>;
  onUpdateWorkflowSteps: (workflow: RecordedWorkflow, steps: RecordedStep[]) => Promise<void>;
  onValidateWorkflow: (workflowId: string) => Promise<{ valid: boolean; issues: string[] }>;
  onReplayWorkflow: (workflow: RecordedWorkflow) => Promise<void>;
  onDeleteWorkflow: (workflowId: string) => Promise<void>;
}

export const ActionRecorderPanel: React.FC<ActionRecorderPanelProps> = ({
  isRecording,
  recordedSteps,
  workflows,
  onToggleRecording,
  onClearRecordedSteps,
  onUpdateRecordedStep,
  onDeleteRecordedStep,
  onSaveWorkflow,
  onUpdateWorkflowSteps,
  onValidateWorkflow,
  onReplayWorkflow,
  onDeleteWorkflow,
}) => {
  const [workflowName, setWorkflowName] = useState('');
  const [workflowDesc, setWorkflowDesc] = useState('');
  const [expandedWfId, setExpandedWfId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recordedSteps.length === 0) return;
    const name = workflowName.trim() || `Workflow ${new Date().toLocaleTimeString()}`;
    await onSaveWorkflow(name, workflowDesc.trim(), recordedSteps);
    setWorkflowName('');
    setWorkflowDesc('');
    setStatusNotice(`Saved "${name}" (${recordedSteps.length} steps).`);
  };

  return (
    <div className="space-y-3">
      {/* Capture Controls */}
      <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-[12.5px] font-medium text-[#ECEDEF]">
            Browser Action Recorder
          </div>
          <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
            {recordedSteps.length} steps
          </span>
        </div>

        <p className="text-[11.5px] text-[#96999F] leading-snug">
          Captures real navigation, clicks, inputs, and tab changes. Password & sensitive fields are masked automatically.
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleRecording}
            className={`flex-1 h-8 px-3 rounded-[7px] text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              isRecording
                ? 'bg-rose-500/20 border border-rose-400/60 text-rose-300'
                : 'bg-[#FF8A24] text-[#111214] hover:opacity-90'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>Stop recording</span>
              </>
            ) : (
              <>
                <Circle className="w-3 h-3 fill-current" />
                <span>Start recording</span>
              </>
            )}
          </button>

          {recordedSteps.length > 0 && (
            <button
              type="button"
              onClick={onClearRecordedSteps}
              className="h-8 px-2.5 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#96999F] hover:text-[#ECEDEF]"
            >
              Clear
            </button>
          )}
        </div>

        {recordedSteps.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
            <div className="max-h-40 overflow-y-auto space-y-1 slate-scrollbar">
              {recordedSteps.map((step, idx) => (
                <div
                  key={step.id}
                  className="rounded-[7px] bg-[#17191C] border border-white/[0.07] p-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-[#FF8A24] uppercase">
                      {idx + 1}. {step.type}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {step.redacted && (
                        <span className="flex items-center gap-0.5 text-amber-300">
                          <Lock className="w-3 h-3" />
                          masked
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRecordedStep(step.id)}
                        className="text-[#96999F] hover:text-rose-400"
                        aria-label="Remove step"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={step.label}
                    onChange={(e) =>
                      onUpdateRecordedStep(step.id, { label: e.target.value })
                    }
                    className="w-full bg-transparent text-[12px] text-[#ECEDEF] focus:outline-none border-b border-transparent focus:border-[#FF8A24]"
                  />
                  {step.selector && (
                    <div className="font-mono text-[10.5px] text-[#96999F] truncate">
                      {step.selector}
                    </div>
                  )}
                  {typeof step.value === 'string' && !step.redacted && (
                    <input
                      type="text"
                      value={step.value}
                      onChange={(e) =>
                        onUpdateRecordedStep(step.id, { value: e.target.value })
                      }
                      placeholder="Input value"
                      className="w-full px-1.5 py-0.5 rounded-[4px] bg-[#222427] text-[11px] font-mono text-[#ECEDEF] focus:outline-none"
                    />
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-1.5 pt-1">
              <input
                type="text"
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                placeholder="Workflow name (e.g. Filter test-site table)"
                className="w-full h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12px] text-[#ECEDEF] placeholder:text-[#96999F]"
              />
              <input
                type="text"
                value={workflowDesc}
                onChange={(e) => setWorkflowDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12px] text-[#ECEDEF] placeholder:text-[#96999F]"
              />
              <button
                type="submit"
                className="w-full h-8 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12px] hover:opacity-90 flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save reusable workflow</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {statusNotice && (
        <div className="rounded-[8px] bg-[#222427] border border-white/[0.09] px-3 py-2 text-[11.5px] text-[#ECEDEF]">
          {statusNotice}
        </div>
      )}

      {/* Saved Workflows */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[12px] font-medium text-[#96999F]">
            Saved workflows
          </span>
          <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
            {workflows.length}
          </span>
        </div>

        {workflows.length === 0 ? (
          <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-4 text-center text-[12px] text-[#96999F]">
            No saved workflows yet. Record browser actions above to create a replayable workflow.
          </div>
        ) : (
          <div className="space-y-1.5">
            {workflows.map((wf) => {
              const expanded = expandedWfId === wf.id;
              return (
                <div
                  key={wf.id}
                  className="rounded-[10px] bg-[#222427] border border-white/[0.09] overflow-hidden"
                >
                  <div className="p-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWfId(expanded ? null : wf.id)
                        }
                        className="flex items-center gap-1.5 text-left min-w-0"
                      >
                        {expanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                        )}
                        <span className="text-[12.5px] font-medium text-[#ECEDEF] truncate">
                          {wf.name}
                        </span>
                      </button>
                      <span className="font-mono text-[11px] text-[#96999F] tabular-nums shrink-0">
                        {wf.steps.length} steps
                      </span>
                    </div>

                    {wf.validationNotes && (
                      <div className="text-[11px] text-[#96999F] flex items-center gap-1">
                        {!wf.validated && (
                          <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" />
                        )}
                        <span className="truncate">{wf.validationNotes}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === wf.id}
                        onClick={async () => {
                          setBusyId(wf.id);
                          try {
                            await onReplayWorkflow(wf);
                            setStatusNotice(`Replayed "${wf.name}".`);
                          } catch (err) {
                            setStatusNotice(
                              err instanceof Error ? err.message : String(err)
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="flex-1 h-7 px-2 rounded-[6px] bg-[#FF8A24] text-[#111214] font-medium text-[11.5px] hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === wf.id}
                        onClick={async () => {
                          setBusyId(wf.id);
                          try {
                            const res = await onValidateWorkflow(wf.id);
                            setStatusNotice(
                              res.valid
                                ? `"${wf.name}" validated cleanly.`
                                : `Validation issues: ${res.issues.join('; ')}`
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-7 px-2 rounded-[6px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[11.5px] text-[#ECEDEF] flex items-center gap-1"
                      >
                        <ShieldCheck className="w-3 h-3 text-[#FF8A24]" />
                        <span>Validate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteWorkflow(wf.id)}
                        className="h-7 w-7 rounded-[6px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[#96999F] hover:text-rose-400 flex items-center justify-center"
                        aria-label="Delete workflow"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="px-2.5 pb-2.5 pt-2 border-t border-white/[0.08] space-y-1.5">
                      {wf.steps.map((step, sIdx) => (
                        <div
                          key={step.id}
                          className="rounded-[6px] bg-[#17191C] border border-white/[0.06] px-2 py-1.5 flex items-center justify-between gap-2 text-[11.5px]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[#FF8A24] mr-1.5">
                              {sIdx + 1}.{step.type}
                            </span>
                            <span className="text-[#ECEDEF] truncate">
                              {step.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = wf.steps.filter((s) => s.id !== step.id);
                              void onUpdateWorkflowSteps(wf, next);
                            }}
                            className="text-[#96999F] hover:text-rose-400 shrink-0"
                            aria-label="Delete workflow step"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
