import React, { useState } from 'react';
import {
  FileText,
  Camera,
  Table2,
  BookmarkPlus,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Download,
  Search,
} from 'lucide-react';
import type { BrowserTab, DownloadArtifact, ResearchArtifact } from '../types';
import { getOsirisApiBase } from '../services/browserSession';

interface ResearchWorkspacePanelProps {
  activeTab: BrowserTab;
  artifacts: ResearchArtifact[];
  downloads: DownloadArtifact[];
  onCollectPageSource: () => Promise<void>;
  onCollectExcerpt: () => Promise<void>;
  onCollectScreenshot: () => Promise<void>;
  onCollectTable: () => Promise<void>;
  onAddNote: (title: string, content: string) => Promise<void>;
  onDeleteArtifact: (artifactId: string) => Promise<void>;
  onNavigateUrl: (url: string) => void;
}

export const ResearchWorkspacePanel: React.FC<ResearchWorkspacePanelProps> = ({
  activeTab,
  artifacts,
  downloads,
  onCollectPageSource,
  onCollectExcerpt,
  onCollectScreenshot,
  onCollectTable,
  onAddNote,
  onDeleteArtifact,
  onNavigateUrl,
}) => {
  const [filter, setFilter] = useState('');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [collecting, setCollecting] = useState<string | null>(null);

  const isBlank = !activeTab?.url || activeTab.url === 'about:blank';

  const filteredArtifacts = artifacts.filter((a) =>
    `${a.title} ${a.sourceUrl} ${a.kind} ${a.content || ''}`
      .toLowerCase()
      .includes(filter.toLowerCase())
  );

  const runCollect = async (id: string, fn: () => Promise<void>) => {
    setCollecting(id);
    try {
      await fn();
    } finally {
      setCollecting(null);
    }
  };

  const copyCitation = (artifact: ResearchArtifact) => {
    void navigator.clipboard?.writeText(artifact.citation);
    setCopiedId(artifact.id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-3">
      {/* Collect from current page */}
      <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#96999F]">
            Collect from active tab
          </span>
          <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
            {artifacts.length} saved
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isBlank || collecting !== null}
            onClick={() => void runCollect('source', onCollectPageSource)}
            className="h-8 px-2 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[11.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1.5"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
            <span className="truncate">Save source</span>
          </button>

          <button
            type="button"
            disabled={isBlank || collecting !== null}
            onClick={() => void runCollect('excerpt', onCollectExcerpt)}
            className="h-8 px-2 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[11.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
            <span className="truncate">Save excerpt</span>
          </button>

          <button
            type="button"
            disabled={isBlank || collecting !== null}
            onClick={() => void runCollect('table', onCollectTable)}
            className="h-8 px-2 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[11.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1.5"
          >
            <Table2 className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
            <span className="truncate">Save table</span>
          </button>

          <button
            type="button"
            disabled={isBlank || collecting !== null}
            onClick={() => void runCollect('shot', onCollectScreenshot)}
            className="h-8 px-2 rounded-[7px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[11.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
            <span className="truncate">Screenshot</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowNoteForm((v) => !v)}
          className="w-full h-7 rounded-[6px] bg-[#17191C] border border-white/[0.08] hover:bg-[#35383C] text-[11.5px] text-[#96999F] hover:text-[#ECEDEF]"
        >
          {showNoteForm ? 'Cancel note' : '+ Add sourced research note'}
        </button>

        {showNoteForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!noteTitle.trim() && !noteBody.trim()) return;
              await onAddNote(
                noteTitle.trim() || activeTab.title || 'Research Note',
                noteBody.trim()
              );
              setNoteTitle('');
              setNoteBody('');
              setShowNoteForm(false);
            }}
            className="space-y-1.5 pt-1"
          >
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title"
              className="w-full h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12px] text-[#ECEDEF]"
            />
            <textarea
              rows={3}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Findings or summary anchored to current tab..."
              className="w-full p-2 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12px] text-[#ECEDEF] resize-none"
            />
            <button
              type="submit"
              className="w-full h-8 rounded-[7px] bg-[#FF8A24] text-[#111214] font-medium text-[12px] hover:opacity-90"
            >
              Save note
            </button>
          </form>
        )}
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2 h-8 px-2.5 rounded-[8px] bg-[#222427] border border-white/[0.09] focus-within:border-[#FF8A24]">
        <Search className="w-3.5 h-3.5 text-[#96999F]" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter saved sources & notes..."
          className="w-full bg-transparent text-[12px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
        />
      </div>

      {/* Saved Research Artifacts */}
      {filteredArtifacts.length === 0 ? (
        <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-4 text-center text-[12px] text-[#96999F]">
          No research artifacts collected yet. Every saved source preserves its original URL, timestamp, and citation.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredArtifacts.map((item) => (
            <div
              key={item.id}
              className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-2.5 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[#ECEDEF] truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[#96999F] font-mono tabular-nums">
                    {item.kind} · {new Date(item.collectedAt).toLocaleTimeString()}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyCitation(item)}
                    title="Copy citation"
                    className="p-1 rounded-[5px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-[#FF8A24]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteArtifact(item.id)}
                    title="Remove artifact"
                    className="p-1 rounded-[5px] text-[#96999F] hover:text-rose-400 hover:bg-[#35383C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {item.fileRef && item.kind === 'screenshot' && (
                <img
                  src={`${getOsirisApiBase()}${item.fileRef}`}
                  alt={item.title}
                  className="w-full max-h-28 object-cover rounded-[6px] border border-white/[0.08]"
                />
              )}

              {item.content && (
                <p className="text-[11.5px] text-[#ECEDEF]/90 leading-snug line-clamp-3">
                  {item.content}
                </p>
              )}

              {item.tableData && (
                <div className="text-[11px] font-mono text-[#96999F] bg-[#17191C] rounded-[6px] px-2 py-1.5">
                  {item.tableData.headers.join(' | ')} ({item.tableData.rows.length} rows)
                </div>
              )}

              {item.sourceUrl && item.sourceUrl !== 'about:blank' && (
                <button
                  type="button"
                  onClick={() => onNavigateUrl(item.sourceUrl)}
                  className="w-full flex items-center justify-between gap-2 text-[11px] text-[#FF8A24] hover:underline pt-0.5"
                >
                  <span className="truncate">{item.sourceUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Downloaded Files */}
      {downloads.length > 0 && (
        <div className="rounded-[10px] bg-[#222427] border border-white/[0.09] p-2.5 space-y-1.5">
          <div className="text-[11.5px] font-medium text-[#96999F]">
            Downloaded files ({downloads.length})
          </div>
          {downloads.slice(0, 6).map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between gap-2 rounded-[7px] bg-[#17191C] border border-white/[0.07] px-2 py-1.5 text-[11.5px]"
            >
              <div className="min-w-0">
                <div className="text-[#ECEDEF] truncate">{file.name}</div>
                <div className="text-[10.5px] text-[#96999F] font-mono tabular-nums">
                  {file.type} · {file.size}
                </div>
              </div>
              {file.fileRef && (
                <a
                  href={`${getOsirisApiBase()}${file.fileRef}`}
                  download={file.name}
                  className="p-1 text-[#FF8A24] hover:opacity-80 shrink-0"
                  title="Download file"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
