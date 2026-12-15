import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ListFilter, LockKeyhole, Sparkles, Table2 } from 'lucide-react';
import { getTool, type OsirisToolDefinition } from '../services/toolRegistry';

type ExtractionAction = 'quick' | 'agent' | 'schema' | 'extract-mode' | 'unavailable';

interface ExtractionMenuProps {
  extractModeActive: boolean;
  isAgentRunning: boolean;
  extractedCount: number;
  onQuickExtract: (toolId: string) => void;
  onRunAgent: () => void;
  onOpenSchema: () => void;
  onToggleExtractMode: () => void;
}

const groups: Array<{ label: string; ids: string[] }> = [
  { label: 'QUICK EXTRACT', ids: ['extract.text', 'extract.tables', 'extract.links', 'extract.images', 'extract.metadata'] },
  { label: 'AI EXTRACTION', ids: ['extract.structured-json', 'extract.ai-fields', 'extract.custom-schema'] },
  { label: 'AUTOMATION', ids: ['automation.record-actions', 'automation.run-workflow', 'automation.crawl-links', 'automation.schedule-extraction'] },
];

function actionFor(tool: OsirisToolDefinition): ExtractionAction {
  if (tool.status !== 'READY') return 'unavailable';
  if (tool.executionType === 'local-observation') return 'quick';
  if (tool.executionType === 'existing-agent') return 'agent';
  if (tool.executionType === 'existing-modal') return 'schema';
  return 'extract-mode';
}

export const ExtractionMenu: React.FC<ExtractionMenuProps> = ({
  extractModeActive,
  isAgentRunning,
  extractedCount,
  onQuickExtract,
  onRunAgent,
  onOpenSchema,
  onToggleExtractMode,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const run = (tool: OsirisToolDefinition) => {
    const action = actionFor(tool);
    if (action === 'quick') onQuickExtract(tool.id);
    if (action === 'agent') onRunAgent();
    if (action === 'schema') onOpenSchema();
    if (action === 'extract-mode') onToggleExtractMode();
    if (action !== 'unavailable') setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${open || extractModeActive ? 'border-cyan-500 bg-cyan-950 text-cyan-200 ring-1 ring-cyan-500/30' : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-cyan-500/70 hover:text-slate-100'}`}
        title="Browser tools, extraction, and automation"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <ListFilter className="h-3.5 w-3.5 text-cyan-400" />
        <span>TOOLS</span>
        <ChevronDown className={`h-3 w-3 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/98 p-2 shadow-2xl shadow-cyan-950/40 backdrop-blur">
          <div className="flex items-center justify-between border-b border-slate-800 px-2 pb-2">
            <div>
              <div className="text-[11px] font-bold tracking-widest text-cyan-300">TOOLS &amp; AUTOMATION</div>
              <div className="text-[10px] text-slate-500">Live page tools · {extractedCount} saved records</div>
            </div>
            <Table2 className="h-4 w-4 text-cyan-400" />
          </div>
          {groups.map((group) => (
            <div key={group.label} className="mt-2">
              <div className="px-2 pb-1 text-[9px] font-bold tracking-[0.2em] text-slate-500">{group.label}</div>
              <div className="space-y-0.5">
                {group.ids.map((id) => {
                  const tool = getTool(id);
                  if (!tool) return null;
                  const action = actionFor(tool);
                  const ready = tool.status === 'READY';
                  return (
                    <button
                      type="button"
                      key={tool.id}
                      onClick={() => run(tool)}
                      disabled={!ready || (action === 'agent' && isAgentRunning)}
                      className="group flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                      title={tool.errorState || tool.description}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {ready ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <LockKeyhole className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-semibold text-slate-200">{tool.displayName}</span>
                          <span className="block truncate text-[9px] text-slate-500">{tool.description}</span>
                        </span>
                      </span>
                      <span className={`ml-2 shrink-0 text-[8px] font-bold ${ready ? 'text-emerald-400' : 'text-amber-400'}`}>{tool.status}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-2 border-t border-slate-800 pt-2 text-[9px] text-slate-500">
            <div className="mb-1 flex items-center gap-1 text-slate-400"><Sparkles className="h-3 w-3 text-cyan-400" /> Existing Slate services only</div>
            <div>Use <span className="text-cyan-300">Page Elements</span> for live targets and <span className="text-cyan-300">Data</span> for saved output.</div>
          </div>
        </div>
      )}
    </div>
  );
};
