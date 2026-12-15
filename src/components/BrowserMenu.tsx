import React, { useEffect, useRef } from 'react';
import {
  Plus,
  ExternalLink,
  History,
  Download,
  Bookmark,
  Search,
  ZoomIn,
  ZoomOut,
  Printer,
  Camera,
  Sparkles,
  Bot,
  Compass,
  Database,
  Code2,
  Settings,
  Info,
  Check,
} from 'lucide-react';

export type WorkspaceLayoutMode = 'browse' | 'ai' | 'developer';

interface BrowserMenuProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceLayout: WorkspaceLayoutMode;
  onSelectLayout: (layout: WorkspaceLayoutMode) => void;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onNewTab: () => void;
  onNewWindow: () => void;
  onOpenHistory: () => void;
  onOpenDownloads: () => void;
  onOpenBookmarks: () => void;
  onToggleFindInPage: () => void;
  onPrint: () => void;
  onScreenshot: () => void;
  onToggleAiSidebar: () => void;
  aiSidebarOpen: boolean;
  onOpenAutomation: () => void;
  onOpenResearch: () => void;
  onOpenExtraction: () => void;
  onToggleDevTools: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  showBookmarksBar: boolean;
  onToggleBookmarksBar: () => void;
}

export const BrowserMenu: React.FC<BrowserMenuProps> = ({
  isOpen,
  onClose,
  workspaceLayout,
  onSelectLayout,
  zoom,
  onZoomChange,
  onNewTab,
  onNewWindow,
  onOpenHistory,
  onOpenDownloads,
  onOpenBookmarks,
  onToggleFindInPage,
  onPrint,
  onScreenshot,
  onToggleAiSidebar,
  aiSidebarOpen,
  onOpenAutomation,
  onOpenResearch,
  onOpenExtraction,
  onToggleDevTools,
  onOpenSettings,
  onOpenAbout,
  showBookmarksBar,
  onToggleBookmarksBar,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-slate-menu-trigger="true"]')) return;
      if (menuRef.current && !menuRef.current.contains(target)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const itemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 rounded-[7px] text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C] transition-colors text-left';

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Slate Browser menu"
      className="absolute right-3 top-[46px] z-50 w-72 max-h-[calc(100vh-96px)] overflow-y-auto rounded-[12px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] p-1.5 shadow-2xl slate-scrollbar select-none"
    >
      {/* Workspace Layouts */}
      <div className="px-2 pt-1 pb-1.5">
        <div className="text-[11px] font-medium text-[#96999F] mb-1.5 px-1">
          Workspace layout
        </div>
        <div className="grid grid-cols-3 gap-1 bg-[#17191C] p-1 rounded-[8px] border border-white/[0.09]">
          {(
            [
              { id: 'browse', label: 'Browse' },
              { id: 'ai', label: 'AI' },
              { id: 'developer', label: 'Developer' },
            ] as const
          ).map((item) => {
            const active = workspaceLayout === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => run(() => onSelectLayout(item.id))}
                className={`px-2 py-1 rounded-[6px] text-[12px] font-medium transition-colors flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#303236] text-[#FF8A24]'
                    : 'text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]/60'
                }`}
              >
                {active && <Check className="w-3 h-3 shrink-0" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="my-1 border-t border-white/[0.09]" />

      {/* Standard Browser Actions */}
      <button type="button" onClick={() => run(onNewTab)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Plus className="w-4 h-4 text-[#96999F]" />
          <span>New Tab</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">Ctrl+T</span>
      </button>

      <button type="button" onClick={() => run(onNewWindow)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <ExternalLink className="w-4 h-4 text-[#96999F]" />
          <span>New Window</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">Ctrl+N</span>
      </button>

      <div className="my-1 border-t border-white/[0.09]" />

      <button type="button" onClick={() => run(onOpenHistory)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <History className="w-4 h-4 text-[#96999F]" />
          <span>History</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">Ctrl+H</span>
      </button>

      <button type="button" onClick={() => run(onOpenDownloads)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Download className="w-4 h-4 text-[#96999F]" />
          <span>Downloads</span>
        </span>
      </button>

      <button type="button" onClick={() => run(onOpenBookmarks)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Bookmark className="w-4 h-4 text-[#96999F]" />
          <span>Bookmarks</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => run(onToggleBookmarksBar)}
        className={itemClass}
      >
        <span className="flex items-center gap-2.5 pl-6">
          <span>Show bookmarks bar</span>
        </span>
        {showBookmarksBar && <Check className="w-3.5 h-3.5 text-[#FF8A24]" />}
      </button>

      <div className="my-1 border-t border-white/[0.09]" />

      <button type="button" onClick={() => run(onToggleFindInPage)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#96999F]" />
          <span>Find in Page</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">Ctrl+F</span>
      </button>

      {/* Zoom Controls */}
      <div className="flex items-center justify-between px-3 py-1.5 text-[12.5px] text-[#ECEDEF]">
        <span className="flex items-center gap-2.5">
          <ZoomIn className="w-4 h-4 text-[#96999F]" />
          <span>Zoom</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(50, zoom - 10))}
            className="w-7 h-6 flex items-center justify-center rounded-[5px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[#ECEDEF]"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(100)}
            className="min-w-[42px] h-6 px-1.5 rounded-[5px] text-[12px] font-mono tabular-nums text-[#ECEDEF] hover:bg-[#35383C]"
            title="Reset zoom to 100%"
          >
            {zoom}%
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(200, zoom + 10))}
            className="w-7 h-6 flex items-center justify-center rounded-[5px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[#ECEDEF]"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <button type="button" onClick={() => run(onPrint)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Printer className="w-4 h-4 text-[#96999F]" />
          <span>Print</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">Ctrl+P</span>
      </button>

      <button type="button" onClick={() => run(onScreenshot)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Camera className="w-4 h-4 text-[#96999F]" />
          <span>Screenshot</span>
        </span>
      </button>

      <div className="my-1 border-t border-white/[0.09]" />

      {/* AI & Extraction Tools */}
      <button type="button" onClick={() => run(onToggleAiSidebar)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Sparkles className={`w-4 h-4 ${aiSidebarOpen ? 'text-[#FF8A24]' : 'text-[#96999F]'}`} />
          <span>AI Assistant</span>
        </span>
        {aiSidebarOpen && <span className="text-[11px] text-[#FF8A24]">Open</span>}
      </button>

      <button type="button" onClick={() => run(onOpenAutomation)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Bot className="w-4 h-4 text-[#96999F]" />
          <span>Browser Automation</span>
        </span>
      </button>

      <button type="button" onClick={() => run(onOpenResearch)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Compass className="w-4 h-4 text-[#96999F]" />
          <span>Research Workspace</span>
        </span>
      </button>

      <button type="button" onClick={() => run(onOpenExtraction)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Database className="w-4 h-4 text-[#96999F]" />
          <span>Data Extraction</span>
        </span>
      </button>

      <button type="button" onClick={() => run(onToggleDevTools)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Code2 className={`w-4 h-4 ${workspaceLayout === 'developer' ? 'text-[#FF8A24]' : 'text-[#96999F]'}`} />
          <span>Developer Tools</span>
        </span>
        <span className="text-[11px] font-mono text-[#96999F]">F12</span>
      </button>

      <div className="my-1 border-t border-white/[0.09]" />

      <button type="button" onClick={() => run(onOpenSettings)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Settings className="w-4 h-4 text-[#96999F]" />
          <span>Settings</span>
        </span>
      </button>

      <button type="button" onClick={() => run(onOpenAbout)} className={itemClass}>
        <span className="flex items-center gap-2.5">
          <Info className="w-4 h-4 text-[#96999F]" />
          <span>About Slate Browser</span>
        </span>
      </button>
    </div>
  );
};
