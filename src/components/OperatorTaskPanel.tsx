import React from 'react';
import {
  Play,
  Pause,
  Square,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import type { BrowserTask, PendingSafetyApproval } from '../types';

interface OperatorTaskPanelProps {
  activeTask: BrowserTask | null;
  tasks: BrowserTask[];
  pendingSafetyApproval: PendingSafetyApproval | null;
  onApproveSafety: (approvalId: string) => void;
  onDenySafety: (approvalId: string) => void;
  onPauseTask: () => void;
  onResumeTask: () => void;
  onCancelTask: () => void;
  onSelectTask?: (task: BrowserTask) => void;
  onNavigateUrl: (url: string) => void;
}

function formatDuration(startedAt: string): string {
  const start = Date.parse(startedAt);
  if (Number.isNaN(start)) return '0s';
  const secs = Math.max(0, Math.floor((Date.now() - start) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s`;
}

export const OperatorTaskPanel: React.FC<OperatorTaskPanelProps> = ({
  activeTask,
  tasks,
  pendingSafetyApproval,
  onApproveSafety,
  onDenySafety,
  onPauseTask,
  onResumeTask,
  onCancelTask,
  onNavigateUrl,
}) => {
  const displayedTask = activeTask || tasks[0] || null;
  const recentTasks = tasks.filter((t) => t.id !== displayedTask?.id).slice(0, 6);

  const statusColor = (status: BrowserTask['status']) => {
    switch (status) {
      case 'running':
        return 'text-[#FF8A24]';
      case 'completed':
        return 'text-emerald-400';
      case 'failed':
      case 'cancelled':
        return 'text-rose-400';
      case 'interrupted':
      case 'awaiting_approval':
      case 'paused':
        return 'text-amber-300';
      default:
        return 'text-[#96999F]';
    }
  };

  return (
    <div className="space-y-3">
      {pendingSafetyApproval && (
        <div className="rounded-[10px] bg-[#222427] border border-[#FF8A24]/60 p-3 space-y-2.5">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FF8A24] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-[#ECEDEF]">
                Approval required: {pendingSafetyApproval.title}
              </div>
              <p className="text-[11.5px] text-[#96999F] mt-0.5 leading-snug">
                {pendingSafetyApproval.description}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDenySafety(pendingSafetyApproval.id)}
              className="flex-1 py-1.5 rounded-[7px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09] text-[12px] text-[#ECEDEF]"
            >
              Deny
            </button>
            <button
              type="button"
              onClick={() => onApproveSafety(pendingSafetyApproval.id)}
              className="flex-1 py-1.5 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12px] hover:opacity-90 flex items-center justify-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve</span>
            </button>
          </div>
        </div>
      )}

      {!displayedTask ? (
        <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-4 text-center space-y-1.5">
          <div className="text-[13px] font-medium text-[#ECEDEF]">
            No active browser task
          </div>
          <p className="text-[12px] text-[#96999F] leading-relaxed">
            Run a step or start a task in the Assist tab to monitor step limits, execution progress, and verified completion here.
          </p>
        </div>
      ) : (
        <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[#ECEDEF] leading-snug">
                {displayedTask.description}
              </div>
              <div className="text-[11.5px] text-[#96999F] mt-0.5 truncate">
                {displayedTask.objective}
              </div>
            </div>
            <span
              className={`text-[11.5px] font-medium capitalize shrink-0 ${statusColor(
                displayedTask.status
              )}`}
            >
              {displayedTask.status.replace('_', ' ')}
            </span>
          </div>

          {/* Progress & Bounds */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#96999F] font-mono tabular-nums">
              <span>
                Step {displayedTask.stepCount} / {displayedTask.maxSteps}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {formatDuration(displayedTask.startedAt)} /{' '}
                {Math.round(displayedTask.maxDurationMs / 1000)}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#111214] overflow-hidden">
              <div
                className="h-full bg-[#FF8A24] transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(4, displayedTask.progressPct || 0)
                  )}%`,
                }}
              />
            </div>
            <div className="text-[11.5px] text-[#96999F]">
              {displayedTask.tabId} · {displayedTask.mode} ·{' '}
              {displayedTask.currentAction || 'Idle'}
            </div>
          </div>

          {/* Task Controls */}
          <div className="flex items-center gap-1.5">
            {displayedTask.status === 'running' ? (
              <button
                type="button"
                onClick={onPauseTask}
                className="flex-1 h-8 px-2.5 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#ECEDEF] flex items-center justify-center gap-1.5"
              >
                <Pause className="w-3.5 h-3.5 text-[#FF8A24]" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeTask}
                disabled={
                  displayedTask.status === 'completed' ||
                  displayedTask.status === 'cancelled'
                }
                className="flex-1 h-8 px-2.5 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12px] hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelTask}
              disabled={
                displayedTask.status === 'completed' ||
                displayedTask.status === 'cancelled'
              }
              className="h-8 px-3 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-rose-300 disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Cancel</span>
            </button>
          </div>

          {/* Completion Verification */}
          {displayedTask.verificationSummary && (
            <div className="rounded-[7px] bg-[#17191C] border border-white/[0.08] px-2.5 py-2 flex items-start gap-2">
              {displayedTask.completionVerified ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-[#FF8A24] shrink-0 mt-0.5" />
              )}
              <div className="text-[11.5px] text-[#ECEDEF] leading-snug">
                {displayedTask.verificationSummary}
              </div>
            </div>
          )}

          {/* Collected Results */}
          {displayedTask.collectedResults.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-white/[0.08]">
              <div className="text-[11.5px] font-medium text-[#96999F]">
                Collected results ({displayedTask.collectedResults.length})
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto slate-scrollbar">
                {displayedTask.collectedResults.map((res, idx) => (
                  <div
                    key={`${res.timestamp}-${idx}`}
                    className="rounded-[7px] bg-[#17191C] border border-white/[0.07] p-2 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#ECEDEF] truncate">
                        {res.title}
                      </span>
                      {res.sourceUrl && res.sourceUrl !== 'about:blank' && (
                        <button
                          type="button"
                          onClick={() => onNavigateUrl(res.sourceUrl)}
                          className="text-[#FF8A24] hover:opacity-80 shrink-0"
                          title={res.sourceUrl}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11.5px] text-[#96999F] leading-snug line-clamp-2">
                      {res.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Errors */}
          {displayedTask.errors.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-white/[0.08]">
              <div className="text-[11.5px] font-medium text-rose-400">
                Errors ({displayedTask.errors.length})
              </div>
              {displayedTask.errors.slice(-3).map((err, idx) => (
                <div
                  key={idx}
                  className="rounded-[6px] bg-rose-950/30 border border-rose-500/25 px-2 py-1.5 text-[11.5px] text-rose-200 break-words"
                >
                  {err}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {recentTasks.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11.5px] font-medium text-[#96999F] px-0.5">
            Recent tasks
          </div>
          <div className="space-y-1">
            {recentTasks.map((task) => (
              <div
                key={task.id}
                className="rounded-[8px] bg-[#222427] border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[12px] text-[#ECEDEF] truncate">
                    {task.description}
                  </div>
                  <div className="text-[11px] text-[#96999F] font-mono tabular-nums">
                    {task.stepCount} steps ·{' '}
                    {task.completionVerified ? 'verified' : task.status}
                  </div>
                </div>
                <span className={`text-[11px] capitalize ${statusColor(task.status)}`}>
                  {task.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
