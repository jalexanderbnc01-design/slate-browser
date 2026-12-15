import React, { useState } from 'react';
import { Trash2, CheckCircle2, AlertTriangle, Clock, Search } from 'lucide-react';
import type { ActionTraceEntry } from '../types';

interface ActionTracePanelProps {
  traces: ActionTraceEntry[];
  onClearTraces: () => Promise<void>;
}

export const ActionTracePanel: React.FC<ActionTracePanelProps> = ({
  traces,
  onClearTraces,
}) => {
  const [filter, setFilter] = useState('');

  const filtered = traces.filter((t) =>
    `${t.actionId} ${t.taskId} ${t.actionType} ${t.targetElement} ${t.result} ${t.verificationStatus}`
      .toLowerCase()
      .includes(filter.toLowerCase())
  );

  const verificationColor = (status: ActionTraceEntry['verificationStatus']) => {
    if (status === 'verified') return 'text-emerald-400';
    if (status === 'failed') return 'text-rose-400';
    if (status === 'unverified') return 'text-amber-300';
    return 'text-[#96999F]';
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 h-8 px-2.5 rounded-[8px] bg-[#222427] border border-white/[0.09] focus-within:border-[#FF8A24] flex-1">
          <Search className="w-3.5 h-3.5 text-[#96999F]" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter trace by action, task, or status..."
            className="w-full bg-transparent text-[12px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={traces.length === 0}
          onClick={() => void onClearTraces()}
          title="Clear execution trace"
          className="h-8 px-2.5 rounded-[8px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#96999F] hover:text-rose-300 disabled:opacity-40 flex items-center gap-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-4 text-center text-[12px] text-[#96999F]">
          No AI action trace records yet. Actions only appear as verified after post-execution state checks pass.
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.slice(0, 60).map((entry) => (
            <div
              key={entry.actionId}
              className="rounded-[9px] bg-[#222427] border border-white/[0.09] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  {entry.verificationStatus === 'verified' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : entry.verificationStatus === 'failed' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
                  )}
                  <span className="font-mono font-medium text-[#FF8A24] uppercase truncate">
                    {entry.actionType}
                  </span>
                </div>
                <span className="font-mono text-[#96999F] tabular-nums shrink-0">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>

              <div className="text-[12px] font-medium text-[#ECEDEF] truncate">
                {entry.targetElement}
              </div>

              <div className="text-[11.5px] text-[#96999F] leading-snug break-words">
                {entry.result}
              </div>

              <div className="pt-1 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] font-mono text-[#96999F] tabular-nums">
                <span>
                  {entry.actionId} · {entry.taskId} · {entry.tabId}
                </span>
                <span className={verificationColor(entry.verificationStatus)}>
                  {entry.executionStatus} · {entry.approvalStatus} ·{' '}
                  {entry.verificationStatus}
                </span>
              </div>

              {entry.errorDetails && (
                <div className="text-[11px] text-rose-300 bg-rose-950/30 border border-rose-500/20 rounded-[5px] px-2 py-1 break-words">
                  {entry.errorDetails}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
