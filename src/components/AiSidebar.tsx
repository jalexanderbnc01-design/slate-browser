import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  Play,
  Pause,
  RotateCcw,
  Send,
  Shield,
  Code2,
  FileText,
  Compass,
  Database,
  Search,
  Bot,
  SlidersHorizontal,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Crosshair,
  Globe,
  ChevronDown,
  ChevronRight,
  Square,
  ShieldAlert,
} from 'lucide-react';
import type {
  ActionTraceEntry,
  AgentActivity,
  AgentMode,
  BrowserTab,
  BrowserTask,
  DownloadArtifact,
  ExtractedRecord,
  PendingSafetyApproval,
  RecordedStep,
  RecordedWorkflow,
  ResearchArtifact,
} from '../types';
import type { BrowserConnection } from '../services/browserSession';
import type { WorkspaceLayoutMode } from './BrowserMenu';
import { OperatorTaskPanel } from './OperatorTaskPanel';
import { ActionRecorderPanel } from './ActionRecorderPanel';
import { ResearchWorkspacePanel } from './ResearchWorkspacePanel';
import { ActionTracePanel } from './ActionTracePanel';

export type AiQuickActionType =
  | 'summarize'
  | 'research'
  | 'extract'
  | 'analyze'
  | 'automate';

export type AiSidebarTabId = 'assist' | 'tasks' | 'record' | 'research' | 'trace';

interface AiSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeSidebarTab: AiSidebarTabId;
  onSidebarTabChange: (tab: AiSidebarTabId) => void;
  mode: AgentMode;
  onModeChange: (mode: AgentMode) => void;
  activeTab: BrowserTab;
  browserConnection: BrowserConnection;
  activity: AgentActivity;
  extractedRecords: ExtractedRecord[];
  isStepLoading: boolean;
  isAutoRunning: boolean;
  isExtractModeActive: boolean;
  showElementOverlay: boolean;
  workspaceLayout: WorkspaceLayoutMode;
  pendingSafetyApproval: PendingSafetyApproval | null;
  activeTask: BrowserTask | null;
  tasks: BrowserTask[];
  traces: ActionTraceEntry[];
  isRecording: boolean;
  recordedSteps: RecordedStep[];
  workflows: RecordedWorkflow[];
  researchArtifacts: ResearchArtifact[];
  downloads: DownloadArtifact[];
  onApproveSafety: (approvalId: string) => void;
  onDenySafety: (approvalId: string) => void;
  onUpdateGoal: (goal: string) => void;
  onSubmitPrompt: (prompt: string) => void;
  onQuickAction: (action: AiQuickActionType) => void;
  onStepAgent: () => void;
  onToggleAutoRun: () => void;
  onStopAi: () => void;
  onPauseTask: () => void;
  onResumeTask: () => void;
  onCancelTask: () => void;
  onResetAgent: () => void;
  onToggleExtractMode: () => void;
  onToggleElementOverlay: () => void;
  onOpenSchemaModal: () => void;
  onOpenPermissions: () => void;
  onOpenCode: () => void;
  onNavigateUrl: (url: string) => void;
  onToggleRecording: () => void;
  onClearRecordedSteps: () => void;
  onUpdateRecordedStep: (stepId: string, patch: Partial<RecordedStep>) => void;
  onDeleteRecordedStep: (stepId: string) => void;
  onSaveWorkflow: (name: string, description: string, steps: RecordedStep[]) => Promise<void>;
  onUpdateWorkflowSteps: (workflow: RecordedWorkflow, steps: RecordedStep[]) => Promise<void>;
  onValidateWorkflow: (workflowId: string) => Promise<{ valid: boolean; issues: string[] }>;
  onReplayWorkflow: (workflow: RecordedWorkflow) => Promise<void>;
  onDeleteWorkflow: (workflowId: string) => Promise<void>;
  onCollectPageSource: () => Promise<void>;
  onCollectExcerpt: () => Promise<void>;
  onCollectScreenshot: () => Promise<void>;
  onCollectTable: () => Promise<void>;
  onAddResearchNote: (title: string, content: string) => Promise<void>;
  onDeleteResearchArtifact: (artifactId: string) => Promise<void>;
  onClearTraces: () => Promise<void>;
}

export const AiSidebar: React.FC<AiSidebarProps> = ({
  isOpen,
  onClose,
  activeSidebarTab,
  onSidebarTabChange,
  mode,
  onModeChange,
  activeTab,
  browserConnection,
  activity,
  extractedRecords,
  isStepLoading,
  isAutoRunning,
  isExtractModeActive,
  showElementOverlay,
  workspaceLayout,
  pendingSafetyApproval,
  activeTask,
  tasks,
  traces,
  isRecording,
  recordedSteps,
  workflows,
  researchArtifacts,
  downloads,
  onApproveSafety,
  onDenySafety,
  onUpdateGoal,
  onSubmitPrompt,
  onQuickAction,
  onStepAgent,
  onToggleAutoRun,
  onStopAi,
  onPauseTask,
  onResumeTask,
  onCancelTask,
  onResetAgent,
  onToggleExtractMode,
  onToggleElementOverlay,
  onOpenSchemaModal,
  onOpenPermissions,
  onOpenCode,
  onNavigateUrl,
  onToggleRecording,
  onClearRecordedSteps,
  onUpdateRecordedStep,
  onDeleteRecordedStep,
  onSaveWorkflow,
  onUpdateWorkflowSteps,
  onValidateWorkflow,
  onReplayWorkflow,
  onDeleteWorkflow,
  onCollectPageSource,
  onCollectExcerpt,
  onCollectScreenshot,
  onCollectTable,
  onAddResearchNote,
  onDeleteResearchArtifact,
  onClearTraces,
}) => {
  const [promptInput, setPromptInput] = useState(activity.goal || '');
  const [showSources, setShowSources] = useState(workspaceLayout === 'ai');

  useEffect(() => {
    if (activity.goal && activity.goal !== promptInput) {
      setPromptInput(activity.goal);
    }
  }, [activity.goal]);

  useEffect(() => {
    if (workspaceLayout === 'ai') {
      setShowSources(true);
    }
  }, [workspaceLayout]);

  if (!isOpen) return null;

  const isBlank = !activeTab?.url || activeTab.url === 'about:blank';
  const intel = activeTab?.intelligence;
  const sourceUrls = Array.from(
    new Map<string, ExtractedRecord>(
      extractedRecords
        .filter((r) => r.sourceUrl && r.sourceUrl !== 'about:blank')
        .map((r) => [r.sourceUrl, r])
    ).values()
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed) {
      onStepAgent();
      return;
    }
    onUpdateGoal(trimmed);
    onSubmitPrompt(trimmed);
  };

  const modes: Array<{ id: AgentMode; label: string; desc: string }> = [
    { id: 'assist', label: 'Assist', desc: 'Read-only answers & suggestions' },
    { id: 'agent', label: 'Agent', desc: 'Single-step verified actions' },
    { id: 'autonomous', label: 'Autonomous', desc: 'Bounded multi-step tasks' },
  ];

  const quickActions: Array<{
    id: AiQuickActionType;
    label: string;
    icon: React.ElementType;
  }> = [
    { id: 'summarize', label: 'Summarize webpage', icon: FileText },
    { id: 'research', label: 'Research topic', icon: Compass },
    { id: 'extract', label: 'Extract data', icon: Database },
    { id: 'analyze', label: 'Analyze webpage', icon: Search },
    { id: 'automate', label: 'Browser automation', icon: Bot },
  ];

  const sidebarTabs: Array<{ id: AiSidebarTabId; label: string; count?: number }> = [
    { id: 'assist', label: 'Assist' },
    { id: 'tasks', label: 'Tasks', count: activeTask ? 1 : tasks.length },
    { id: 'record', label: 'Record', count: isRecording ? recordedSteps.length : workflows.length },
    { id: 'research', label: 'Research', count: researchArtifacts.length },
    { id: 'trace', label: 'Trace', count: traces.length },
  ];

  return (
    <aside
      aria-label="Slate AI Assistant"
      className="h-full w-full min-w-0 bg-[#17191C] border-l border-white/[0.09] flex flex-col select-none text-[#ECEDEF] overflow-hidden"
    >
      {/* Header */}
      <div className="h-[44px] px-3.5 bg-[#222427] border-b border-white/[0.09] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-[16px] h-[16px] text-[#FF8A24] shrink-0" />
          <span className="text-[13px] font-semibold truncate">AI Operator</span>
          {(isAutoRunning || isStepLoading) && (
            <button
              type="button"
              onClick={onStopAi}
              className="px-2 py-0.5 rounded-[5px] bg-rose-500/20 border border-rose-400/50 text-[11px] font-medium text-rose-200 hover:bg-rose-500/30 flex items-center gap-1 shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenCode}
            title="View generated Playwright automation script"
            className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <Code2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenPermissions}
            title="AI permissions and safety guardrails"
            className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <Shield className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close AI Assistant"
            aria-label="Close AI Assistant"
            className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Single-Line Tab Bar */}
      <div
        role="tablist"
        aria-label="AI Operator Workspace"
        className="px-2 py-1.5 bg-[#1C1E21] border-b border-white/[0.09] flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0"
      >
        {sidebarTabs.map((tab) => {
          const active = activeSidebarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSidebarTabChange(tab.id)}
              className={`px-2 py-1 rounded-[6px] text-[11.5px] font-medium whitespace-nowrap flex items-center gap-1 transition-colors ${
                active
                  ? 'bg-[#303236] text-[#FF8A24]'
                  : 'text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]/60'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono text-[10.5px] text-[#96999F] tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 slate-scrollbar">
        {activeSidebarTab === 'tasks' && (
          <OperatorTaskPanel
            activeTask={activeTask}
            tasks={tasks}
            pendingSafetyApproval={pendingSafetyApproval}
            onApproveSafety={onApproveSafety}
            onDenySafety={onDenySafety}
            onPauseTask={onPauseTask}
            onResumeTask={onResumeTask}
            onCancelTask={onCancelTask}
            onNavigateUrl={onNavigateUrl}
          />
        )}

        {activeSidebarTab === 'record' && (
          <ActionRecorderPanel
            isRecording={isRecording}
            recordedSteps={recordedSteps}
            workflows={workflows}
            onToggleRecording={onToggleRecording}
            onClearRecordedSteps={onClearRecordedSteps}
            onUpdateRecordedStep={onUpdateRecordedStep}
            onDeleteRecordedStep={onDeleteRecordedStep}
            onSaveWorkflow={onSaveWorkflow}
            onUpdateWorkflowSteps={onUpdateWorkflowSteps}
            onValidateWorkflow={onValidateWorkflow}
            onReplayWorkflow={onReplayWorkflow}
            onDeleteWorkflow={onDeleteWorkflow}
          />
        )}

        {activeSidebarTab === 'research' && (
          <ResearchWorkspacePanel
            activeTab={activeTab}
            artifacts={researchArtifacts}
            downloads={downloads}
            onCollectPageSource={onCollectPageSource}
            onCollectExcerpt={onCollectExcerpt}
            onCollectScreenshot={onCollectScreenshot}
            onCollectTable={onCollectTable}
            onAddNote={onAddResearchNote}
            onDeleteArtifact={onDeleteResearchArtifact}
            onNavigateUrl={onNavigateUrl}
          />
        )}

        {activeSidebarTab === 'trace' && (
          <ActionTracePanel traces={traces} onClearTraces={onClearTraces} />
        )}

        {activeSidebarTab === 'assist' && (
          <>
            {/* AI Mode Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[12px] font-medium text-[#96999F]">Mode</span>
                <span className="text-[11px] text-[#96999F]">
                  {modes.find((m) => m.id === mode)?.desc}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[8px] bg-[#111214] border border-white/[0.09]">
                {modes.map((item) => {
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onModeChange(item.id)}
                      className={`py-1.5 px-2 rounded-[6px] text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#303236] text-[#FF8A24]'
                          : 'text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]/60'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pending Task Approval Alert (Inline) */}
            {pendingSafetyApproval && (
              <div className="rounded-[10px] bg-[#222427] border border-[#FF8A24]/60 p-3 space-y-2.5 shadow-[0_0_16px_rgba(255,138,36,0.12)]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#FF8A24] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#ECEDEF]">
                      Approval required: {pendingSafetyApproval.title}
                    </div>
                    <p className="text-[12px] text-[#96999F] mt-0.5 leading-snug">
                      {pendingSafetyApproval.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDenySafety(pendingSafetyApproval.id)}
                    className="flex-1 py-1.5 rounded-[7px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09] text-[12.5px] text-[#ECEDEF]"
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveSafety(pendingSafetyApproval.id)}
                    className="flex-1 py-1.5 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12.5px] hover:opacity-90 flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                </div>
              </div>
            )}

            {/* Untrusted Content / Prompt Injection Guardrail Warning */}
            {intel && intel.promptInjectionWarnings.length > 0 && (
              <div className="rounded-[9px] bg-[#222427] border border-amber-400/50 p-2.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Untrusted webpage text isolated</span>
                </div>
                <p className="text-[11px] text-[#96999F] leading-snug">
                  Detected instruction-like text ({intel.promptInjectionWarnings[0]}). Page content cannot override AI permissions.
                </p>
              </div>
            )}

            {/* Current Webpage Intelligence */}
            <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-3 space-y-2">
              <div className="flex items-center justify-between text-[12px] text-[#96999F]">
                <span className="flex items-center gap-1.5 font-medium">
                  <Globe className="w-3.5 h-3.5" />
                  Page intelligence
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {isBlank
                    ? 'New Tab'
                    : `${activeTab.elements?.length || 0} elements`}
                </span>
              </div>
              <div className="text-[13px] font-medium text-[#ECEDEF] truncate">
                {isBlank ? 'Slate New Tab' : activeTab.title || 'Untitled page'}
              </div>
              <div className="text-[11.5px] text-[#96999F] truncate">
                {isBlank
                  ? 'Open a page or enter a goal below to begin.'
                  : activeTab.url}
              </div>

              {!isBlank && intel && (
                <div className="text-[11px] font-mono text-[#96999F] tabular-nums pt-0.5">
                  {intel.headings.length} headings · {intel.tables.length} tables ·{' '}
                  {intel.forms.length} forms · {intel.links.length} links
                  {intel.redactedFieldCount > 0 && (
                    <span className="text-amber-300">
                      {' '}
                      · {intel.redactedFieldCount} secret masked
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onToggleElementOverlay}
                  className={`flex-1 py-1.5 px-2 rounded-[7px] border text-[12px] flex items-center justify-center gap-1.5 transition-colors ${
                    showElementOverlay
                      ? 'bg-[#303236] border-[#FF8A24]/60 text-[#FF8A24]'
                      : 'bg-[#17191C] border-white/[0.09] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Page tags</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleExtractMode}
                  className={`flex-1 py-1.5 px-2 rounded-[7px] border text-[12px] flex items-center justify-center gap-1.5 transition-colors ${
                    isExtractModeActive
                      ? 'bg-[#303236] border-[#FF8A24]/60 text-[#FF8A24]'
                      : 'bg-[#17191C] border-white/[0.09] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Select data</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSchemaModal}
                  title="Configure custom extraction schema"
                  className="py-1.5 px-2 rounded-[7px] border border-white/[0.09] bg-[#17191C] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] text-[12px]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick AI Actions */}
            <div className="space-y-1.5">
              <div className="text-[12px] font-medium text-[#96999F] px-0.5">
                Actions
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={isStepLoading}
                      onClick={() => onQuickAction(act.id)}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-[8px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] hover:border-white/[0.14] text-[12px] text-[#ECEDEF] text-left transition-colors disabled:opacity-50 last:col-span-2"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
                      <span className="truncate">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Task & Controls */}
            <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#96999F]">
                  Active task
                </span>
                <span
                  className={`text-[11.5px] font-medium ${
                    isAutoRunning || isStepLoading
                      ? 'text-[#FF8A24]'
                      : 'text-[#96999F]'
                  }`}
                >
                  {isStepLoading
                    ? 'Executing...'
                    : isAutoRunning
                    ? 'Autonomous'
                    : browserConnection === 'live'
                    ? 'Ready'
                    : browserConnection}
                </span>
              </div>

              <div className="text-[12.5px] text-[#ECEDEF] leading-snug">
                {activity.status || 'No active task'}
              </div>

              {activeTask && (
                <div className="text-[11px] font-mono text-[#96999F] tabular-nums">
                  Step {activeTask.stepCount} / {activeTask.maxSteps} ·{' '}
                  {activeTask.completionVerified ? 'verified' : activeTask.status}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={onStepAgent}
                  disabled={isStepLoading}
                  className="flex-1 h-8 px-3 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12.5px] hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-opacity"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isStepLoading ? 'Running...' : 'Run step'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAutoRun}
                  className={`h-8 px-3 rounded-[7px] border text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    isAutoRunning
                      ? 'bg-[#303236] border-[#FF8A24] text-[#FF8A24]'
                      : 'bg-[#17191C] border-white/[0.09] text-[#ECEDEF] hover:bg-[#35383C]'
                  }`}
                >
                  {isAutoRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Bot className="w-3.5 h-3.5 text-[#96999F]" />
                      <span>Auto</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onResetAgent}
                  title="Clear activity history"
                  className="h-8 w-8 rounded-[7px] bg-[#17191C] border border-white/[0.09] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* AI Conversation / Activity Feed */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[12px] font-medium text-[#96999F]">
                  Conversation & activity
                </span>
                <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
                  {activity.logs.length} events
                </span>
              </div>

              <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-2.5 space-y-2 max-h-[240px] overflow-y-auto slate-scrollbar">
                {activity.logs.length === 0 ? (
                  <p className="text-[12.5px] text-[#96999F] py-2 text-center">
                    Ask a question about this page or choose an action above.
                  </p>
                ) : (
                  activity.logs.slice(0, 20).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-[7px] bg-[#17191C] border border-white/[0.07] px-2.5 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#96999F]">
                        <span
                          className={`font-medium capitalize ${
                            log.type === 'thought' || log.type === 'action'
                              ? 'text-[#FF8A24]'
                              : log.type === 'error'
                              ? 'text-rose-400'
                              : log.type === 'safety'
                              ? 'text-amber-300'
                              : 'text-[#96999F]'
                          }`}
                        >
                          {log.type}
                        </span>
                        <span className="font-mono tabular-nums">{log.timestamp}</span>
                      </div>
                      <p className="text-[12.5px] text-[#ECEDEF] leading-snug break-words">
                        {log.message}
                      </p>
                      {log.details && (
                        <p className="text-[11.5px] text-[#96999F] leading-snug break-words">
                          {log.details}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Sources & Evidence */}
            <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSources((open) => !open)}
                className="w-full px-3 py-2 flex items-center justify-between text-[12.5px] font-medium text-[#ECEDEF] hover:bg-[#35383C]/40 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  {showSources ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#96999F]" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#96999F]" />
                  )}
                  <span>Sources & evidence</span>
                </span>
                <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
                  {sourceUrls.length} sources · {extractedRecords.length} items
                </span>
              </button>

              {showSources && (
                <div className="px-3 pb-3 pt-2 border-t border-white/[0.09] space-y-2">
                  {activeTab.pageContentText && !isBlank && (
                    <div className="rounded-[7px] bg-[#17191C] border border-white/[0.07] p-2">
                      <div className="text-[11px] font-medium text-[#96999F] mb-1">
                        Page text excerpt
                      </div>
                      <p className="text-[12px] text-[#ECEDEF] line-clamp-3 leading-relaxed">
                        {activeTab.pageContentText}
                      </p>
                    </div>
                  )}

                  {sourceUrls.length === 0 ? (
                    <p className="text-[12px] text-[#96999F]">
                      No extracted sources recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {sourceUrls.slice(0, 6).map((rec) => (
                        <button
                          key={rec.sourceUrl}
                          type="button"
                          onClick={() => onNavigateUrl(rec.sourceUrl)}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[7px] bg-[#17191C] border border-white/[0.07] hover:bg-[#35383C] text-left transition-colors"
                        >
                          <span className="truncate text-[12px] text-[#ECEDEF]">
                            {rec.sourceUrl}
                          </span>
                          <ExternalLink className="w-3 h-3 text-[#96999F] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Conversation Input (always visible for quick instructions) */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-white/[0.09] bg-[#222427] shrink-0"
      >
        <div className="flex items-end gap-2 rounded-[10px] bg-[#292B2F] border border-white/[0.09] focus-within:border-[#FF8A24] focus-within:shadow-[0_0_0_2px_rgba(255,138,36,0.12)] px-3 py-2 transition-all">
          <textarea
            rows={2}
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder="Ask AI or describe a browser task..."
            className="flex-1 bg-transparent text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none resize-none leading-snug"
          />
          <button
            type="submit"
            disabled={isStepLoading}
            title="Send instruction to AI"
            aria-label="Send instruction to AI"
            className="h-8 w-8 rounded-[7px] bg-[#FF8A24] text-[#111214] flex items-center justify-center hover:opacity-90 disabled:opacity-50 shrink-0 transition-opacity"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
};
