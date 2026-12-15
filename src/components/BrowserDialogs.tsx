import React, { useState } from 'react';
import { History, X, Globe, Trash2, Search, Info, ExternalLink } from 'lucide-react';
import type { RecentVisit } from './NewTabPage';
import type { BrowserDiagnostics } from '../services/browserSession';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  visits: RecentVisit[];
  onNavigate: (url: string) => void;
  onClearHistory: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  visits,
  onNavigate,
  onClearHistory,
}) => {
  const [query, setQuery] = useState('');

  if (!isOpen) return null;

  const filtered = visits.filter((v) =>
    `${v.title} ${v.url}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[75vh] flex flex-col rounded-[14px] bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.09] text-[#ECEDEF] shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.09] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#FF8A24]" />
            <h2 className="text-[14px] font-semibold">History</h2>
          </div>
          <div className="flex items-center gap-2">
            {visits.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#96999F] hover:text-[#ECEDEF] flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear history</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-white/[0.09]">
          <div className="flex items-center gap-2 h-9 px-3 rounded-[8px] bg-[#292B2F] border border-white/[0.09] focus-within:border-[#FF8A24] transition-colors">
            <Search className="w-4 h-4 text-[#96999F]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search history..."
              className="w-full bg-transparent text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5 bg-[#17191C] slate-scrollbar">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#96999F]">
              No browsing history recorded yet.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={`${item.url}-${item.visitedAt}`}
                type="button"
                onClick={() => {
                  onNavigate(item.url);
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[9px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Globe className="w-4 h-4 text-[#96999F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#ECEDEF] truncate">
                      {item.title || item.url}
                    </div>
                    <div className="text-[12px] text-[#96999F] truncate">
                      {item.url}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11.5px] text-[#96999F] tabular-nums">
                  <span>{new Date(item.visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  diagnostics?: BrowserDiagnostics;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  diagnostics,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[14px] bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.09] text-[#ECEDEF] p-5 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <svg width="20" height="20" viewBox="0 0 28 28" fill="none" className="text-[#FF8A24]">
              <path d="M14 2.5L25.5 14L14 25.5L2.5 14L14 2.5Z" stroke="currentColor" strokeWidth="2.2" />
              <path d="M14 8.5L19.5 14L14 19.5L8.5 14L14 8.5Z" fill="currentColor" />
            </svg>
            <h2 className="text-[15px] font-semibold">About Slate Browser</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[13px] text-[#96999F] leading-relaxed">
          Slate Browser is an AI-enabled web browser with integrated automation, structured data extraction, safety approvals, and developer inspection tools.
        </p>

        <div className="rounded-[9px] bg-[#17191C] border border-white/[0.09] p-3 space-y-2 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="text-[#96999F]">Browser engine</span>
            <span className="text-[#ECEDEF]">
              {diagnostics?.engine || 'Slate Browser Runtime'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#96999F]">Rendering</span>
            <span className="text-[#ECEDEF]">
              {diagnostics?.rendering || 'Live surface stream'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#96999F]">Security</span>
            <span className="text-[#ECEDEF]">
              {diagnostics?.security || 'Endpoint guard active'}
            </span>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-[8px] bg-[#FF8A24] text-[#111214] text-[13px] font-medium hover:opacity-90 flex items-center gap-1.5"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>
  );
};
