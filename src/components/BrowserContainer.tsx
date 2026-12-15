import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  ArrowRight, 
  RotateCw, 
  Home,
  Lock, 
  Plus, 
  X, 
  Layers, 
  Crosshair, 
  Download, 
  ExternalLink,
  Sparkles,
  MousePointerClick,
  FileText,
  Database,
  Search,
  CheckCircle2,
  Atom,
  Plane,
  Building2,
  FolderDown,
  MousePointer,
  Globe,
  Monitor,
  Code,
  AlertTriangle,
  Link2Off,
  ShieldAlert,
  BookmarkCheck,
  Star,
  MoreHorizontal
} from 'lucide-react';
import { BrowserTab, PageElement, AgentMode, AiCursorState, CursorPosition, TargetBoundingBox } from '../types';
import type { BookmarkFolder, BookmarkRecord, BookmarkState } from '../services/bookmarks';
import { bookmarkForUrl, ROOT_FOLDER_ID } from '../services/bookmarks';
import { AiCursorOverlay } from './AiCursorOverlay';
import { auditPageElements } from '../services/linkChecker';
import { LiveBrowserSurface } from './LiveBrowserSurface';
import type { BrowserConnection, BrowserDiagnostics, OsirisBrowserClient } from '../services/browserSession';
import { ViewModeWorkspace, type WebsiteViewMode } from './ViewModeWorkspace';

interface BrowserContainerProps {
  tabs: BrowserTab[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onOpenNewTab: (url?: string) => void;
  onNavigateUrl: (tabId: string, url: string) => void;
  onBack: (tabId: string) => void;
  onForward: (tabId: string) => void;
  onRefresh: (tabId: string) => void;
  onElementClick: (element: PageElement) => void;
  showElementOverlay: boolean;
  setShowElementOverlay: (show: boolean) => void;
  mode: AgentMode;
  suggestedElementId?: number;
  activeActionTargetId?: number;
  isAgentRunning: boolean;
  isExtractModeActive: boolean;
  onToggleExtractMode: () => void;
  onExtractSimilar: (element: PageElement) => void;
  activeActionText?: string;
  browserClient: OsirisBrowserClient;
  browserConnection: BrowserConnection;
  browserDiagnostics?: BrowserDiagnostics;
  bookmarkState: BookmarkState;
  onSaveBookmark: (bookmark: BookmarkRecord) => void;
  onDeleteBookmark: (id: string) => void;
  onCreateBookmarkFolder: (folder: BookmarkFolder) => void;
  onOpenBookmark: (bookmark: BookmarkRecord, newTab: boolean) => void;
  onOpenBookmarksManager: () => void;
  onRunAgent: () => void;
  requestedViewMode?: WebsiteViewMode;
  onOpenPermissions?: () => void;
  onCaptureScreenshot?: () => void;
  onOpenDownloads?: () => void;
  workspacePanelCollapsed?: boolean;
  workspacePanelWidth?: number;
  onToggleWorkspacePanel?: () => void;
  onResizeWorkspacePanel?: (width: number) => void;
  onResetWorkspacePanel?: () => void;
  onViewModeChange?: (mode: WebsiteViewMode) => void;
}

const DomTreeNode: React.FC<{ node: any; depth?: number }> = ({ node, depth = 0 }) => {
  if (!node || depth > 6) return null;
  const children = Array.isArray(node.children) ? node.children : [];
  return (
    <div className="space-y-1" style={{ marginLeft: depth ? 14 : 0 }}>
      <div className="rounded-md border border-slate-800/80 bg-slate-900/80 px-2.5 py-1.5 text-slate-300">
        <span className="text-cyan-400">&lt;{node.tag || 'node'}&gt;</span>
        {node.id && <span className="ml-2 text-amber-400">#{node.id}</span>}
        {node.role && <span className="ml-2 text-purple-300">role={node.role}</span>}
        {node.label && <span className="ml-2 text-slate-400">{node.label}</span>}
      </div>
      {children.map((child: any, index: number) => <DomTreeNode key={`${depth}-${index}-${child?.tag || 'node'}`} node={child} depth={depth + 1} />)}
    </div>
  );
};

export const BrowserContainer: React.FC<BrowserContainerProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onOpenNewTab,
  onNavigateUrl,
  onBack,
  onForward,
  onRefresh,
  onElementClick,
  showElementOverlay,
  setShowElementOverlay,
  mode,
  suggestedElementId,
  activeActionTargetId,
  isAgentRunning,
  isExtractModeActive,
  onToggleExtractMode,
  onExtractSimilar,
  activeActionText,
  browserClient,
  browserConnection,
  browserDiagnostics,
  bookmarkState,
  onSaveBookmark,
  onDeleteBookmark,
  onCreateBookmarkFolder,
  onOpenBookmark,
  onOpenBookmarksManager,
  onRunAgent,
  requestedViewMode,
  onOpenPermissions,
  onCaptureScreenshot,
  onOpenDownloads,
  workspacePanelCollapsed,
  workspacePanelWidth,
  onToggleWorkspacePanel,
  onResizeWorkspacePanel,
  onResetWorkspacePanel,
  onViewModeChange,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeBookmark = bookmarkForUrl(bookmarkState, activeTab?.url);
  const [urlInput, setUrlInput] = useState(activeTab?.url || '');
  const [hoveredElementId, setHoveredElementId] = useState<number | null>(null);

  // Each tab keeps its last view without creating another browser session.
  const [viewModeByTab, setViewModeByTab] = useState<Record<string, WebsiteViewMode>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('slate.browser.view-modes.v1') || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  });
  const viewMode = viewModeByTab[activeTabId] || 'website';
  const setViewMode = (nextMode: WebsiteViewMode) => {
    onViewModeChange?.(nextMode);
    setViewModeByTab((previous) => {
      const next = { ...previous, [activeTabId]: nextMode };
      try { localStorage.setItem('slate.browser.view-modes.v1', JSON.stringify(next)); } catch { /* optional persistence */ }
      return next;
    });
  };
  const [useRawIframe, setUseRawIframe] = useState<boolean>(false);

  useEffect(() => {
    if (requestedViewMode) {
      onViewModeChange?.(requestedViewMode);
      setViewModeByTab((previous) => {
      const next = { ...previous, [activeTabId]: requestedViewMode };
      try { localStorage.setItem('slate.browser.view-modes.v1', JSON.stringify(next)); } catch { /* optional persistence */ }
      return next;
      });
    }
  }, [activeTabId, requestedViewMode]);

  useEffect(() => {
    setCursorTestTargetId(undefined);
    setTargetBox(null);
    setCursorState('idle');
    setIsClickingAnimation(false);
  }, [activeTabId]);

  // Background Service: 404 Link Checker & Audit State
  const [auditedElements, setAuditedElements] = useState<PageElement[]>(activeTab?.elements || []);
  const [isScanningLinks, setIsScanningLinks] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const shouldAuditLinks = viewMode === 'testing' || viewMode === 'inspector';
    if (shouldAuditLinks && activeTab?.elements) {
      setIsScanningLinks(true);
      setAuditedElements(activeTab.elements);

      auditPageElements(activeTab.elements).then((scanned) => {
        if (isMounted) {
          setAuditedElements(scanned);
          setIsScanningLinks(false);
        }
      });
    } else {
      setIsScanningLinks(false);
      setAuditedElements(activeTab?.elements || []);
    }
    return () => {
      isMounted = false;
    };
  }, [activeTab?.url, activeTab?.elements, viewMode]);

  const brokenLinksCount = auditedElements.filter((el) => el.isBroken).length;

  // AI Cursor Overlay State
  const [isCursorOverlayVisible, setIsCursorOverlayVisible] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<CursorPosition>({ x: 380, y: 180 });
  const [cursorState, setCursorState] = useState<AiCursorState>('moving');
  const [targetBox, setTargetBox] = useState<TargetBoundingBox | null>(null);
  const [isClickingAnimation, setIsClickingAnimation] = useState<boolean>(false);
  const [cursorTestTargetId, setCursorTestTargetId] = useState<number | undefined>();
  const [isCursorMenuOpen, setIsCursorMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [showCursorTarget, setShowCursorTarget] = useState(true);
  const [showCursorLabels, setShowCursorLabels] = useState(true);
  const cursorTargetId = activeActionTargetId ?? cursorTestTargetId;

  const viewportRef = useRef<HTMLDivElement>(null);
  const elementRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    const shortcuts: Record<string, WebsiteViewMode> = {
      '1': 'website',
      '2': 'testing',
      '3': 'inspector',
      '4': 'data',
      '5': 'automation',
      '6': 'research',
    };
    const handleModeShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey && event.altKey) || !shortcuts[event.key]) return;
      event.preventDefault();
      setViewMode(shortcuts[event.key]);
    };
    window.addEventListener('keydown', handleModeShortcut);
    return () => window.removeEventListener('keydown', handleModeShortcut);
  }, [activeTabId]);

  React.useEffect(() => {
    if (activeTab) {
      setUrlInput(activeTab.url);
    }
  }, [activeTab?.url]);

  // Handle Playwright action target element change → smooth cursor animation
  useEffect(() => {
    const surface = viewportRef.current?.querySelector<HTMLElement>('[aria-label="Live Chromium browser surface"]');
    const coordinateRoot = surface || viewportRef.current;
    if (activeActionTargetId && elementRefs.current[activeActionTargetId] && coordinateRoot) {
      const elNode = elementRefs.current[activeActionTargetId];
      const viewRect = coordinateRoot.getBoundingClientRect();
      const elRect = elNode.getBoundingClientRect();

      // Calculate relative center position in viewport
      const targetX = elRect.left - viewRect.left + elRect.width / 2;
      const targetY = elRect.top - viewRect.top + elRect.height / 2;

      // Set target bounding box overlay
      setTargetBox({
        x: elRect.left - viewRect.left,
        y: elRect.top - viewRect.top,
        width: elRect.width,
        height: elRect.height,
        label: `Element [${activeActionTargetId}]`,
      });

      // Animate cursor movement trajectory
      setCursorState('moving');
      setCursorPos({ x: targetX, y: targetY });

      // After arrival, simulate reading/clicking state
      const t1 = setTimeout(() => {
        setCursorState('clicking');
        setIsClickingAnimation(true);
      }, 220);

      const t2 = setTimeout(() => {
        setCursorState('idle');
        setIsClickingAnimation(false);
      }, 700);

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [activeActionTargetId]);

  // Handle mouse move on page to update cursor or test
  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const surface = viewportRef.current?.querySelector<HTMLElement>('[aria-label="Live Chromium browser surface"]');
    const coordinateRoot = surface || viewportRef.current;
    if (mode === 'assist' && coordinateRoot) {
      const viewRect = coordinateRoot.getBoundingClientRect();
      setCursorPos({
        x: e.clientX - viewRect.left,
        y: e.clientY - viewRect.top,
      });
    }
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    let formatted = urlInput.trim();
    if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
      formatted = formatted.includes('.') && !formatted.includes(' ')
        ? `https://${formatted}`
        : `https://www.google.com/search?q=${encodeURIComponent(formatted)}`;
    }
    onNavigateUrl(activeTab.id, formatted);
  };

  const testAiCursor = () => {
    const target = auditedElements.find((element) => element.bounding && element.bounding.width > 0 && element.bounding.height > 0);
    if (!target) {
      setCursorState('error');
      window.setTimeout(() => setCursorState('idle'), 1500);
      return;
    }
    setCursorTestTargetId(target.id);
    setCursorState('targeting');
    window.setTimeout(() => setCursorState('moving'), 180);
    window.setTimeout(() => setCursorState('hovering'), 520);
    window.setTimeout(() => {
      setCursorState('idle');
      setCursorTestTargetId(undefined);
    }, 2200);
  };

  const resetAiCursor = () => {
    setCursorTestTargetId(undefined);
    setTargetBox(null);
    setCursorState('idle');
    setIsClickingAnimation(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
      {/* 1. Browser Tab Bar */}
      <div className="h-10 bg-slate-950 px-2 pt-1 flex items-end space-x-1 border-b border-slate-800 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`group relative flex h-9 items-center space-x-2 px-3 rounded-t-xl text-xs font-medium cursor-pointer transition-all border-t border-x max-w-[220px] min-w-[120px] select-none ${
                isActive
                  ? 'bg-slate-900 border-cyan-500/60 border-b-slate-900 text-slate-100 shadow-md shadow-cyan-950/30'
                  : 'bg-slate-950/60 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <span className="text-sm shrink-0">{tab.favicon || '🌐'}</span>
              <span className="truncate flex-1 text-[11px] font-sans">{tab.title || tab.url}</span>
              {tabs.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className="opacity-60 group-hover:opacity-100 text-slate-500 hover:text-rose-400 p-0.5 rounded transition"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={() => onOpenNewTab('about:blank')}
          className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-slate-800/60 rounded-lg transition"
          title="Open New Tab (Ctrl+T)"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Address Bar & Navigation Controls */}
      <div className="h-11 bg-slate-900 px-3 border-b border-slate-800 flex items-center gap-2">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => onBack(activeTab.id)}
            disabled={activeTab?.canGoBack === false || (browserConnection === 'offline' && activeTab?.historyIndex <= 0)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => onForward(activeTab.id)}
            disabled={activeTab?.canGoForward === false || (browserConnection === 'offline' && activeTab?.historyIndex >= (activeTab?.history?.length || 1) - 1)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => onRefresh(activeTab.id)}
            className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition ${
              activeTab?.isLoading ? 'animate-spin text-cyan-400' : ''
            }`}
            title="Reload Page"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => onNavigateUrl(activeTab.id, 'about:blank')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            title="Home"
            aria-label="Home"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* URL Input Bar */}
        <form onSubmit={handleUrlSubmit} className="flex-1 flex items-center min-w-[200px]">
          <div className="w-full flex items-center bg-slate-950 border border-slate-800 focus-within:border-cyan-500/80 rounded-xl px-3 py-1.5 space-x-2 transition shadow-inner">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <input
              data-slate-address-bar="true"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-200 focus:outline-none font-mono"
              placeholder="Enter URL or search topic..."
            />
            {activeTab?.isLoading && (
              <span className="text-[10px] text-cyan-400 font-medium animate-pulse shrink-0 font-mono">
                Playwright...
              </span>
            )}
          </div>
        </form>

        <button
          onClick={() => {
            if (activeBookmark) onDeleteBookmark(activeBookmark.id);
            else if (activeTab) onSaveBookmark({ id: `bookmark-${Date.now()}`, name: activeTab.title || activeTab.url, url: activeTab.url, favicon: activeTab.favicon, folderId: ROOT_FOLDER_ID, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
          }}
          className={`rounded-lg border p-1.5 transition ${activeBookmark ? 'border-amber-500/60 bg-amber-950/50 text-amber-300' : 'border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-cyan-300'}`}
          title={activeBookmark ? 'Remove bookmark' : 'Bookmark this page'}
          aria-label={activeBookmark ? 'Remove bookmark' : 'Bookmark this page'}
        >
          {activeBookmark ? <BookmarkCheck className="h-4 w-4" /> : <Star className="h-4 w-4" />}
        </button>
        <button onClick={onOpenBookmarksManager} className="rounded-lg border border-slate-800 px-2 py-1.5 text-[11px] font-semibold text-slate-400 transition hover:border-cyan-500 hover:text-cyan-300" title="Open bookmarks manager">Bookmarks</button>
        <div className="relative shrink-0">
          <button onClick={() => setIsMoreMenuOpen((open) => !open)} className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${isMoreMenuOpen ? 'border-cyan-500 bg-cyan-950 text-cyan-200' : 'border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-cyan-300'}`} title="More browser actions" aria-haspopup="menu" aria-expanded={isMoreMenuOpen}><MoreHorizontal className="h-3.5 w-3.5" /><span className="hidden sm:inline">More</span></button>
          {isMoreMenuOpen && <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-slate-700 bg-slate-950/98 p-1.5 shadow-2xl">
            <button onClick={() => { onOpenBookmarksManager(); setIsMoreMenuOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900">Bookmarks</button>
            <button onClick={() => { setViewMode('inspector'); setIsMoreMenuOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900">Page elements</button>
            <button onClick={() => { setViewMode('data'); setIsMoreMenuOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900">Data workspace</button>
            <button onClick={() => { setIsCursorOverlayVisible((visible) => !visible); setIsMoreMenuOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900">{isCursorOverlayVisible ? 'Hide AI cursor' : 'Show AI cursor'}</button>
            <button onClick={() => { onCaptureScreenshot?.(); setIsMoreMenuOpen(false); }} disabled={!onCaptureScreenshot || browserConnection === 'offline'} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900 disabled:opacity-40">Capture screenshot</button>
            <button onClick={() => { onOpenDownloads?.(); setIsMoreMenuOpen(false); }} disabled={!onOpenDownloads} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900 disabled:opacity-40">Open downloads</button>
            <button onClick={() => { onOpenPermissions?.(); setIsMoreMenuOpen(false); }} disabled={!onOpenPermissions} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900 disabled:opacity-40">Site information</button>
            <button onClick={() => { window.parent?.postMessage({ type: 'slate-browser:return-to-code-flow' }, window.location.origin); setIsMoreMenuOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-left text-[11px] text-slate-300 hover:bg-slate-900">Return to Code Flow</button>
          </div>}
        </div>

        {/* Controls: View Mode Selector, AI Cursor Overlay, Extract Mode & DOM Overlay */}
        </div>
        <div className="hidden h-9 bg-slate-950 px-3 items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="hidden lg:inline text-[9px] font-bold tracking-[0.18em] text-slate-600">CONTEXT</span>
          {/* Shared browser view mode selector. The session and active tab never change. */}
          <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-2 py-1.5 text-[10px] font-bold text-slate-400" title="Switch view without reloading the current tab">
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden xl:inline">VIEW MODE</span>
            <select value={viewMode} onChange={(event) => setViewMode(event.target.value as WebsiteViewMode)} className="bg-transparent text-[10px] font-bold text-cyan-300 outline-none">
              <option value="website">01 WEBSITE</option>
              <option value="testing">02 TESTING</option>
              <option value="inspector">03 INSPECTOR</option>
              <option value="data">04 DATA</option>
              <option value="automation">05 AUTOMATION</option>
              <option value="research">06 RESEARCH</option>
            </select>
          </label>

          {/* Link Inspector Background Service Status Badge */}
          {['testing', 'inspector'].includes(viewMode) && <div
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition shadow-sm ${
              brokenLinksCount > 0
                ? 'bg-red-950/90 border-red-500/80 text-red-300 ring-1 ring-red-500/40'
                : 'bg-slate-950 border-emerald-500/40 text-emerald-300'
            }`}
            title="Background Service: Real-time 404 Link Inspector. Flags dead links in red so AI agent avoids navigating to them."
          >
            {isScanningLinks ? (
              <RotateCw className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
            ) : brokenLinksCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 animate-bounce" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="font-mono text-[11px]">
              {isScanningLinks
                ? 'Scanning 404s...'
                : brokenLinksCount > 0
                ? `${brokenLinksCount} 404 ${brokenLinksCount === 1 ? 'Link' : 'Links'} Flagged in RED`
                : '0 Broken Links'}
            </span>
          </div>}

          {['website', 'testing', 'automation'].includes(viewMode) && <>
          <button
            onClick={() => setIsCursorOverlayVisible(!isCursorOverlayVisible)}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              isCursorOverlayVisible
                ? 'bg-cyan-950/90 border-cyan-500/80 text-cyan-300 ring-1 ring-cyan-500/30'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Physical AI Pointer & Target Box Overlay"
          >
            <MousePointer className="w-3.5 h-3.5 text-cyan-400" />
            <span>AI Cursor</span>
            <span className="font-mono text-[9px] px-1 bg-slate-800 text-slate-300 rounded">
              {isCursorOverlayVisible ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            onClick={() => setIsCursorMenuOpen((open) => !open)}
            className={`p-1.5 rounded-xl border transition ${isCursorMenuOpen ? 'bg-cyan-950 border-cyan-500/70 text-cyan-300' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-cyan-300 hover:bg-slate-800'}`}
            title="AI Cursor controls"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          </button>
          {isCursorMenuOpen && (
            <div className="absolute right-3 top-11 z-50 w-64 rounded-xl border border-cyan-500/40 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between text-[10px] font-mono font-bold tracking-widest text-cyan-300"><span>AI CURSOR</span><span className={browserConnection === 'offline' ? 'text-red-300' : 'text-emerald-300'}>{browserConnection === 'offline' ? 'UNAVAILABLE' : 'CONNECTED'}</span></div>
              <div className="space-y-1 text-[10px] text-slate-300">
                <label className="flex items-center justify-between"><span>Show cursor</span><input type="checkbox" checked={isCursorOverlayVisible} onChange={(event) => setIsCursorOverlayVisible(event.target.checked)} /></label>
                <label className="flex items-center justify-between"><span>Highlight targets</span><input type="checkbox" checked={showCursorTarget} onChange={(event) => setShowCursorTarget(event.target.checked)} /></label>
                <label className="flex items-center justify-between"><span>Show labels</span><input type="checkbox" checked={showCursorLabels} onChange={(event) => setShowCursorLabels(event.target.checked)} /></label>
              </div>
              <div className="mt-3 flex gap-2"><button disabled={browserConnection === 'offline'} onClick={testAiCursor} className="flex-1 rounded border border-cyan-500/50 bg-cyan-950 px-2 py-1.5 text-[9px] font-bold text-cyan-200 disabled:opacity-50">TEST CURSOR</button><button onClick={resetAiCursor} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-400 hover:text-slate-200">RESET</button></div>
              <div className="mt-2 text-[9px] leading-relaxed text-slate-500">Targets come from the live DOM observation. Actions still use the existing Playwright selector and permission path.</div>
          </div>
          )}
          </>}

          {viewMode === 'data' && <button
            onClick={onToggleExtractMode}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              isExtractModeActive
                ? 'bg-cyan-950 border-cyan-500 text-cyan-300 ring-2 ring-cyan-500/30'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title="Visual Extract Mode: Hover over element to extract all matching instances"
          >
            <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
            <span>Extract Mode</span>
            <span className="font-mono text-[9px] px-1 bg-slate-800 rounded">
              {isExtractModeActive ? 'ON' : 'OFF'}
            </span>
          </button>}

          {viewMode === 'inspector' && <button
            onClick={() => setShowElementOverlay(!showElementOverlay)}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              showElementOverlay
                ? 'bg-amber-950/80 border-amber-600/80 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle DOM ID Badges [1], [2]"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>DOM Tags</span>
          </button>}
        </div>

      {bookmarkState.bookmarks.length > 0 && <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-950 px-3 py-1 no-scrollbar">
        <span className="mr-1 text-[10px] text-slate-600">★</span>
        {bookmarkState.bookmarks.filter((bookmark) => bookmark.folderId === ROOT_FOLDER_ID).slice(0, 8).map((bookmark) => <button key={bookmark.id} onClick={() => onOpenBookmark(bookmark, false)} className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[10px] text-slate-400 hover:bg-cyan-950/50 hover:text-cyan-200" title={bookmark.url}><span>{bookmark.favicon || '🌐'}</span>{bookmark.name}</button>)}
        {bookmarkState.bookmarks.filter((bookmark) => bookmark.folderId === ROOT_FOLDER_ID).length > 8 && <button onClick={onOpenBookmarksManager} className="px-2 py-1 text-[10px] text-slate-500 hover:text-cyan-300">More...</button>}
      </div>}

      {/* Extract Mode Banner */}
      {isExtractModeActive && (
        <div className="bg-gradient-to-r from-cyan-950 via-indigo-950 to-slate-950 border-b border-cyan-500/50 px-4 py-2 text-xs text-cyan-300 flex items-center justify-between shadow-inner font-mono">
          <div className="flex items-center space-x-2">
            <Crosshair className="w-4 h-4 text-cyan-400 animate-spin" />
            <span>
              <strong>VISUAL SCRAPER ACTIVE:</strong> Hover or click any element below to tell Slate Agent: <em>“Find everything like this across this site”</em>
            </span>
          </div>
          <button
            onClick={onToggleExtractMode}
            className="text-[10px] uppercase font-bold text-slate-400 hover:text-slate-100 bg-slate-900 border border-slate-700 px-2 py-0.5 rounded-md"
          >
            Exit Mode
          </button>
        </div>
      )}

      {/* 3. Browser Viewport Area */}
      <div 
        ref={viewportRef}
        onMouseMove={handleViewportMouseMove}
        className="flex flex-1 min-h-0 flex-col bg-slate-950 relative overflow-hidden p-2 sm:p-3 font-sans select-none"
      >
        {/* Physical AI Mouse Cursor Overlay */}
        {browserConnection === 'offline' && (
          <AiCursorOverlay
            position={cursorPos}
            state={cursorState}
            targetBox={targetBox}
            isVisible={isCursorOverlayVisible}
            activeActionText={activeActionText}
            isClicking={isClickingAnimation}
          />
        )}
        {/* Chromium navigation/audit runs in the background. Keep the live
            surface interactive while Playwright refreshes DOM/style metadata. */}
        {activeTab?.isLoading && (
          <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-cyan-500/30 bg-slate-950/85 px-3 py-1.5 shadow-lg backdrop-blur-sm">
            <div className="h-3 w-3 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent"></div>
            <p className="text-[10px] text-cyan-300 font-medium animate-pulse font-mono">
              Chromium rendering website DOM & styles...
            </p>
          </div>
        )}

        {/* Viewport Content Switcher */}
        {viewMode === 'website' ? (
          <div className="w-full flex-1 min-h-0 flex flex-col bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative">
            {/* Live Web Surface Top Control Bar */}
            <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between text-xs text-slate-300 font-mono">
              <div className="flex items-center space-x-2 truncate">
                <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="font-bold text-slate-100 truncate">{activeTab?.title || 'Web Surface'}</span>
                <span className="text-slate-600 hidden sm:inline">•</span>
                <span className="text-cyan-400/90 truncate hidden sm:inline">{activeTab?.url}</span>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={() => browserConnection === 'offline' && setUseRawIframe(!useRawIframe)}
                  disabled={browserConnection !== 'offline'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition flex items-center space-x-1 ${
                    browserConnection === 'live'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/50'
                      : browserConnection === 'starting' || browserConnection === 'reconnecting'
                      ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/50'
                      : useRawIframe
                      ? 'bg-amber-950 text-amber-300 border border-amber-500/50'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="Slate Browser surface status"
                >
                  <Monitor className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{browserConnection === 'live' ? 'Chromium Live' : browserConnection === 'offline' ? (useRawIframe ? 'Raw iFrame Active' : 'Offline Demo') : `${browserConnection} Chromium`}</span>
                </button>
                <button
                  onClick={() => setViewMode('inspector')}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition flex items-center space-x-1"
                  title="View Extracted Page Elements"
                >
                  <Database className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Page Elements</span>
                </button>
                <a
                  href={activeTab?.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center space-x-1 text-cyan-300 hover:text-cyan-200 text-xs px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/40 hover:bg-cyan-900 transition shadow-sm font-sans font-medium"
                >
                  <span>Open Direct Site</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Live Web Surface Content Body */}
            {browserConnection !== 'offline' ? (
              <LiveBrowserSurface
                client={browserClient}
                connection={browserConnection}
                elements={auditedElements}
                showElementOverlay={showElementOverlay}
                activeTargetId={cursorTargetId}
                activeActionText={activeActionText}
                cursorPosition={cursorPos}
                cursorState={cursorState}
                cursorVisible={isCursorOverlayVisible}
                cursorClicking={isClickingAnimation}
                showCursorTarget={showCursorTarget}
                showCursorLabels={showCursorLabels}
              />
            ) : useRawIframe ? (
              <div className="flex flex-col w-full flex-1">
                <div className="bg-amber-950/90 border-b border-amber-500/50 px-4 py-2 text-xs text-amber-200 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Raw Iframe Mode: External domains like Google/Wikipedia enforce X-Frame-Options SAMEORIGIN. If blocked, switch to Rendered Surface.</span>
                  </span>
                  <button
                    onClick={() => setUseRawIframe(false)}
                    className="px-2 py-0.5 bg-amber-500 text-slate-950 font-bold rounded text-[11px] hover:bg-amber-400 transition ml-2 shrink-0"
                  >
                    Switch to Rendered Surface
                  </button>
                </div>
                <iframe
                  src={activeTab?.url}
                  className="w-full h-full min-h-[540px] border-0 bg-white"
                  title={activeTab?.title || 'Chromium Web Surface'}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                />
              </div>
            ) : browserConnection === 'offline' ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-950 p-8 text-center">
                <Monitor className="h-8 w-8 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-200">Live browser unavailable</h2>
                <p className="max-w-md text-xs leading-relaxed text-slate-500">Slate did not render a substitute page. Reconnect Chromium or choose Raw iFrame mode only when it is appropriate for the site.</p>
              </div>
            ) : activeTab?.url.includes('google.com') ? (
              /* Google Search Rendered Surface */
              <div className="w-full flex-1 bg-white text-slate-800 font-sans p-4 sm:p-8 space-y-6 overflow-y-auto min-h-[540px]">
                {/* Google Search Top Bar */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex items-center space-x-3 w-full sm:w-auto">
                    <div className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center select-none">
                      <span className="text-blue-600">G</span>
                      <span className="text-red-500">o</span>
                      <span className="text-amber-500">o</span>
                      <span className="text-blue-600">g</span>
                      <span className="text-emerald-500">l</span>
                      <span className="text-red-500">e</span>
                    </div>
                    <div className="flex-1 sm:w-96 flex items-center bg-white border border-slate-300 rounded-full px-4 py-2 shadow-sm hover:shadow transition focus-within:ring-2 focus-within:ring-blue-500">
                      <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        defaultValue={
                          (() => {
                            try {
                              const q = new URLSearchParams(activeTab.url.split('?')[1] || '').get('q');
                              return q ? decodeURIComponent(q) : 'google search';
                            } catch {
                              return 'google search';
                            }
                          })()
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = e.currentTarget.value;
                            onNavigateUrl(activeTab.id, `https://www.google.com/search?q=${encodeURIComponent(val)}`);
                          }
                        }}
                        className="w-full text-sm outline-none text-slate-800 bg-transparent font-medium"
                      />
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 font-mono hidden md:block">
                    About 1,840,000 results (0.28 seconds)
                  </div>
                </div>

                {/* Categories */}
                <div className="flex items-center space-x-6 text-xs text-slate-600 border-b border-slate-200 pb-2">
                  <span className="text-blue-600 font-bold border-b-2 border-blue-600 pb-2 -mb-2">All</span>
                  <span className="hover:text-slate-900 cursor-pointer">Images</span>
                  <span className="hover:text-slate-900 cursor-pointer">News</span>
                  <span className="hover:text-slate-900 cursor-pointer">Videos</span>
                  <span className="hover:text-slate-900 cursor-pointer">Maps</span>
                  <span className="hover:text-slate-900 cursor-pointer">Tools</span>
                </div>

                {/* Results List */}
                <div className="max-w-2xl space-y-6 pt-2">
                  <div className="space-y-1 group bg-slate-50/50 p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 transition shadow-xs">
                    <div className="flex items-center space-x-2 text-xs text-slate-600 font-mono">
                      <span className="w-4 h-4 rounded-full bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-[10px]">⚛️</span>
                      <span>iter-fusion.org</span>
                      <span className="text-slate-400">› fusion-research</span>
                    </div>
                    <button
                      onClick={() => onNavigateUrl(activeTab.id, 'https://iter-fusion.org')}
                      className="text-left group-hover:underline block"
                    >
                      <h3 className="text-lg font-medium text-blue-800 group-hover:text-blue-900 leading-snug">
                        ITER Tokamak & Global Fusion Energy Projects 2026
                      </h3>
                    </button>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      ITER ("The Way" in Latin) is one of the most ambitious energy projects in the world today. In Southern France, 35 nations are collaborating to build the world's largest tokamak...
                    </p>
                    <div className="flex items-center space-x-2 pt-1">
                      <span className="text-[10px] font-mono font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 px-1.5 py-0.5 rounded">
                        selector: a[href="https://iter-fusion.org"]
                      </span>
                      <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                        Playwright Target #4
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 group bg-slate-50/50 p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 transition shadow-xs">
                    <div className="flex items-center space-x-2 text-xs text-slate-600 font-mono">
                      <span className="w-4 h-4 rounded-full bg-sky-100 text-sky-800 flex items-center justify-center font-bold text-[10px]">✈️</span>
                      <span>global-aviation.org</span>
                      <span className="text-slate-400">› aircraft-database</span>
                    </div>
                    <button
                      onClick={() => onNavigateUrl(activeTab.id, 'https://global-aviation.org/aircraft-database')}
                      className="text-left group-hover:underline block"
                    >
                      <h3 className="text-lg font-medium text-blue-800 group-hover:text-blue-900 leading-snug">
                        Global Aviation Fleet & Aircraft Specifications Database
                      </h3>
                    </button>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Comprehensive index of global jet airliners, supersonic business jets (Gulfstream G700, Bombardier Global 8000, Boom Overture), pricing, range, speed, and environmental citations...
                    </p>
                    <div className="flex items-center space-x-2 pt-1">
                      <span className="text-[10px] font-mono font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 px-1.5 py-0.5 rounded">
                        selector: a[href="https://global-aviation.org/aircraft-database"]
                      </span>
                      <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                        Playwright Target #6
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 group bg-slate-50/50 p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 transition shadow-xs">
                    <div className="flex items-center space-x-2 text-xs text-slate-600 font-mono">
                      <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center font-bold text-[10px]">🌐</span>
                      <span>wikipedia.org</span>
                      <span className="text-slate-400">› wiki › Nuclear_fusion</span>
                    </div>
                    <button
                      onClick={() => onNavigateUrl(activeTab.id, 'https://www.wikipedia.org')}
                      className="text-left group-hover:underline block"
                    >
                      <h3 className="text-lg font-medium text-blue-800 group-hover:text-blue-900 leading-snug">
                        Wikipedia - Nuclear Fusion Research & Tokamak Physics
                      </h3>
                    </button>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Nuclear fusion is a reaction in which two or more atomic nuclei are combined to form one or more different atomic nuclei and subatomic particles. Thermonuclear fusion in Tokamak devices...
                    </p>
                    <div className="flex items-center space-x-2 pt-1">
                      <span className="text-[10px] font-mono font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 px-1.5 py-0.5 rounded">
                        selector: a[href="https://www.wikipedia.org"]
                      </span>
                      <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                        Playwright Target #8
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 group bg-slate-50/50 p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 transition shadow-xs">
                    <div className="flex items-center space-x-2 text-xs text-slate-600 font-mono">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-[10px]">🏛️</span>
                      <span>columbus-architecture.org</span>
                      <span className="text-slate-400">› directory</span>
                    </div>
                    <button
                      onClick={() => onNavigateUrl(activeTab.id, 'https://columbus-architecture.org')}
                      className="text-left group-hover:underline block"
                    >
                      <h3 className="text-lg font-medium text-blue-800 group-hover:text-blue-900 leading-snug">
                        Columbus Architecture & Engineering BIM Directory 2026
                      </h3>
                    </button>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Directory of architectural and engineering firms operating in Columbus, OH including NBBJ Studio, AECOM Infrastructure, BIM technology stacks, and contact information...
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Non-Google General Rendered Web Surface */
              <div className="w-full flex-1 bg-slate-900 text-slate-100 p-6 space-y-6 overflow-y-auto min-h-[540px]">
                {/* Brand Banner */}
                <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-xl shrink-0">
                      {activeTab?.favicon || '🌐'}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-100">{activeTab?.title}</h2>
                      <p className="text-xs text-cyan-400 font-mono">{activeTab?.url}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/40 text-[11px] font-mono font-bold flex items-center space-x-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                      <span>LIVE CHROMIUM SURFACE</span>
                    </span>
                  </div>
                </div>

                {/* Main Article Content */}
                <div className="bg-slate-950/80 border border-slate-800 p-5 rounded-2xl space-y-3">
                  <h3 className="text-sm font-bold text-cyan-300 font-mono">Page Summary</h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-sans">
                    {activeTab?.pageContentText}
                  </p>
                </div>

                {/* Interactive Elements Grid */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono flex items-center space-x-2">
                    <Crosshair className="w-4 h-4 text-cyan-400" />
                    <span>Interactive Page Targets ({auditedElements?.length || 0})</span>
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {auditedElements?.slice(0, 6).map((el) => (
                      <div
                        key={el.id}
                        onClick={() => {
                          if (el.href) {
                            onNavigateUrl(activeTab.id, el.href);
                          } else {
                            onElementClick(el);
                          }
                        }}
                        className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl hover:border-cyan-500/60 transition cursor-pointer space-y-2 group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30 font-bold">
                            #{el.id} {el.tag}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 truncate max-w-[150px]">
                            {el.selector}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-200 group-hover:text-cyan-300 transition line-clamp-2">
                          {el.label}
                        </p>
                        {el.href && (
                          <p className="text-[11px] text-cyan-400 font-mono truncate flex items-center space-x-1">
                            <span>{el.href}</span>
                            <ArrowRight className="w-3 h-3 text-cyan-400 shrink-0" />
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : viewMode !== 'website' ? (
          <ViewModeWorkspace
            mode={viewMode}
            activeTab={activeTab}
            auditedElements={auditedElements}
            activeActionTargetId={cursorTargetId}
            activeActionText={activeActionText}
            showElementOverlay={showElementOverlay}
            browserConnection={browserConnection}
            browserDiagnostics={browserDiagnostics}
            browserClient={browserClient}
            agentMode={mode}
            isAgentRunning={isAgentRunning}
            onRunAgent={onRunAgent}
            onExtractSimilar={onExtractSimilar}
            onElementClick={onElementClick}
            cursorPosition={cursorPos}
            cursorState={cursorState}
            cursorVisible={isCursorOverlayVisible}
            cursorClicking={isClickingAnimation}
            showCursorTarget={showCursorTarget}
            showCursorLabels={showCursorLabels}
            workspacePanelCollapsed={workspacePanelCollapsed}
            workspacePanelWidth={workspacePanelWidth}
            onToggleWorkspacePanel={onToggleWorkspacePanel}
            onResizeWorkspacePanel={onResizeWorkspacePanel}
            onResetWorkspacePanel={onResetWorkspacePanel}
            onViewModeChange={onViewModeChange}
          />
        ) : viewMode === 'elements' ? (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Visual Web Site Header */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
              
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-indigo-600/20 border border-cyan-500/40 flex items-center justify-center text-2xl shadow-md shrink-0">
                    {activeTab?.favicon || '🌐'}
                  </div>
                  <div>
                    <h1 className="text-lg sm:text-2xl font-bold text-slate-100 flex items-center space-x-2">
                      <span>{activeTab?.title}</span>
                      <span className="text-[10px] uppercase tracking-wider font-mono px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-400 border border-emerald-500/40 font-bold shrink-0">
                        LIVE RENDERING
                      </span>
                    </h1>
                    <p className="text-xs text-cyan-400/90 font-mono mt-0.5">{activeTab?.url}</p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {mode === 'assist' && (
                    <div className="bg-blue-950/80 border border-blue-700/60 px-3 py-1 rounded-xl text-xs text-blue-300 flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-400 animate-spin" />
                      <span>Playwright Assist Active</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Hero Banner Section */}
              <div className="mt-4 space-y-2">
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
                  {activeTab?.pageContentText}
                </p>
              </div>
            </div>

            {/* Downloadable Files Block */}
            {activeTab?.downloadableFiles && activeTab.downloadableFiles.length > 0 && (
              <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-2xl shadow-lg space-y-3">
                <div className="flex items-center space-x-2">
                  <FolderDown className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
                    Page Attached Resource Downloads ({activeTab.downloadableFiles.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {activeTab.downloadableFiles.map((f, idx) => (
                    <div key={idx} className="bg-slate-950 border border-slate-800 p-3 rounded-xl flex items-center justify-between hover:border-cyan-500/50 transition group">
                      <div className="truncate">
                        <p className="text-xs font-bold text-slate-200 truncate group-hover:text-cyan-300 transition">{f.name}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{f.size} • {f.type}</p>
                      </div>
                      <button className="p-1.5 rounded-lg bg-slate-900 text-cyan-400 hover:bg-cyan-500 hover:text-slate-950 transition">
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Web Content Elements Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider font-mono flex items-center space-x-2">
                  <Database className="w-4 h-4 text-cyan-400" />
                  <span>Interactive Web Page Elements ({auditedElements?.length || 0})</span>
                </h3>
                {brokenLinksCount > 0 && (
                  <span className="text-[11px] text-red-400 font-mono font-bold flex items-center space-x-1 animate-pulse">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{brokenLinksCount} 404 Dead {brokenLinksCount === 1 ? 'Link' : 'Links'} Highlighted in RED</span>
                  </span>
                )}
                {isExtractModeActive && brokenLinksCount === 0 && (
                  <span className="text-[11px] text-cyan-400 font-mono font-bold animate-pulse">
                    Hover/Click element → Scrape all similar items
                  </span>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-1">
                {auditedElements?.map((el) => {
                  const isSuggested = suggestedElementId === el.id;
                  const isActiveTarget = activeActionTargetId === el.id;
                  const isHovered = hoveredElementId === el.id;
                  const isBroken = el.isBroken;

                  return (
                    <div
                      key={el.id}
                      ref={(node) => { elementRefs.current[el.id] = node; }}
                      onMouseEnter={() => setHoveredElementId(el.id)}
                      onMouseLeave={() => setHoveredElementId(null)}
                      onClick={() => {
                        if (isBroken) {
                          // Prevent clicking dead links
                          return;
                        }
                        if (isExtractModeActive) {
                          onExtractSimilar(el);
                        } else {
                          onElementClick(el);
                        }
                      }}
                      className={`relative p-4 sm:p-5 rounded-2xl border transition-all ${
                        isBroken ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        isBroken
                          ? 'bg-red-950/70 border-red-500/90 ring-2 ring-red-500/60 shadow-xl'
                          : isExtractModeActive
                          ? 'bg-slate-900 border-cyan-500 hover:bg-cyan-950/40 hover:border-cyan-400 ring-2 ring-cyan-500/30'
                          : isActiveTarget
                          ? 'bg-amber-950/80 border-amber-500 ring-2 ring-amber-500/50 shadow-xl'
                          : isSuggested
                          ? 'bg-cyan-950/80 border-cyan-500 ring-2 ring-cyan-500/40 animate-pulse shadow-lg'
                          : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-850'
                      }`}
                    >
                      {/* Red Warning Banner for 404 Broken Links */}
                      {isBroken && (
                        <div className="mb-3 flex items-center justify-between bg-red-900/90 border border-red-500/80 text-red-100 px-3 py-1.5 rounded-xl text-xs font-mono font-bold shadow-md">
                          <div className="flex items-center space-x-2">
                            <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 animate-bounce" />
                            <span>BROKEN LINK DETECTED [HTTP 404 NOT FOUND]</span>
                          </div>
                          <span className="text-[10px] bg-red-950 text-red-300 border border-red-500/50 px-2 py-0.5 rounded uppercase font-bold tracking-wider">
                            AI Agent Bypass Active
                          </span>
                        </div>
                      )}

                      {/* DOM ID Badge Overlay [1] [2] */}
                      {showElementOverlay && (
                        <span className={`absolute -top-3 -left-2 font-extrabold font-mono text-[10px] px-2 py-0.5 rounded-md shadow-md z-10 border ${
                          isBroken 
                            ? 'bg-red-500 text-slate-950 border-red-300' 
                            : 'bg-amber-500 text-slate-950 border-amber-300'
                        }`}>
                          [{el.id}]
                        </span>
                      )}

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center space-x-2">
                            <span className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded ${
                              isBroken 
                                ? 'text-red-300 bg-red-950 border border-red-500/60' 
                                : 'text-cyan-300 bg-slate-950 border border-cyan-500/30'
                            }`}>
                              {isBroken ? 'LINK (404 DEAD)' : el.tag}
                            </span>
                            {el.href && (
                              <span className={`text-[10px] font-mono truncate max-w-xs flex items-center space-x-1 ${
                                isBroken ? 'text-red-300/80' : 'text-slate-400'
                              }`}>
                                <ExternalLink className={`w-3 h-3 shrink-0 ${isBroken ? 'text-red-400' : 'text-cyan-400'}`} />
                                <span className="truncate">{el.href}</span>
                              </span>
                            )}
                          </div>

                          <p className={`text-sm sm:text-base font-semibold leading-snug ${
                            isBroken 
                              ? 'text-red-200 line-through decoration-red-400/80 decoration-2' 
                              : 'text-slate-100'
                          }`}>
                            {el.label}
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center space-x-2">
                          {isBroken ? (
                            <button
                              disabled
                              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-950 text-red-300 border border-red-500/60 cursor-not-allowed flex items-center space-x-1.5 shadow-md opacity-90"
                              title="Link returns 404 Not Found. AI Agent automatically avoids navigating here."
                            >
                              <Link2Off className="w-3.5 h-3.5 text-red-400" />
                              <span>404 Dead Link (Bypassed)</span>
                            </button>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isExtractModeActive) {
                                  onExtractSimilar(el);
                                } else {
                                  onElementClick(el);
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/50 hover:bg-cyan-500 hover:text-slate-950 transition flex items-center space-x-1.5 shadow-md"
                            >
                              <MousePointerClick className="w-3.5 h-3.5" />
                              <span>{isExtractModeActive ? 'Extract Similar' : 'Interact / Extract'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* DOM Tree Inspector View */
          <div className="max-w-4xl mx-auto space-y-4 font-mono text-xs">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-slate-300 space-y-2">
              <p className="text-cyan-400 font-bold">Playwright Chromium Accessibility Tree Inspection</p>
              <p className="text-slate-400 text-[11px]">URL: {activeTab?.url}</p>
            </div>
            <div className="space-y-2">
              {activeTab?.domTree ? (
                <DomTreeNode node={activeTab.domTree} />
              ) : activeTab?.elements?.map((el) => (
                <div key={el.id} className="bg-slate-900 border border-slate-800 p-3 rounded-lg flex items-center justify-between text-slate-300">
                  <span>[{el.id}] &lt;{el.tag}&gt; {el.label}</span>
                  <span className="text-[10px] text-cyan-400">{el.selector}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
