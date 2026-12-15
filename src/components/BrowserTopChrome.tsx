import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Lock,
  Globe,
  Plus,
  X,
  Star,
  Sparkles,
  MoreVertical,
  Search,
  Clock,
} from 'lucide-react';
import type { BrowserTab } from '../types';
import type { BookmarkRecord, BookmarkState } from '../services/bookmarks';
import { bookmarkForUrl, ROOT_FOLDER_ID } from '../services/bookmarks';
import { getOsirisApiBase, type BrowserConnection } from '../services/browserSession';
import { BrowserMenu, type WorkspaceLayoutMode } from './BrowserMenu';

interface BrowserTopChromeProps {
  tabs: BrowserTab[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onOpenNewTab: (url?: string) => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onNavigateUrl: (tabId: string, url: string) => void;
  onBack: (tabId: string) => void;
  onForward: (tabId: string) => void;
  onRefresh: (tabId: string) => void;
  browserConnection: BrowserConnection;
  bookmarkState: BookmarkState;
  onSaveBookmark: (bookmark: BookmarkRecord) => void;
  onDeleteBookmark: (id: string) => void;
  onOpenBookmark: (bookmark: BookmarkRecord, newTab: boolean) => void;
  showBookmarksBar: boolean;
  onToggleBookmarksBar: () => void;
  aiSidebarOpen: boolean;
  isAiActive: boolean;
  onToggleAiSidebar: () => void;
  workspaceLayout: WorkspaceLayoutMode;
  onSelectLayout: (layout: WorkspaceLayoutMode) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  findInPageOpen: boolean;
  onToggleFindInPage: () => void;
  findQuery: string;
  onFindQueryChange: (query: string) => void;
  findMatchCount: number;
  onNewWindow: () => void;
  onOpenHistory: () => void;
  onOpenDownloads: () => void;
  onOpenBookmarksManager: () => void;
  onPrint: () => void;
  onScreenshot: () => void;
  onOpenAutomation: () => void;
  onOpenResearch: () => void;
  onOpenExtraction: () => void;
  onToggleDevTools: () => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}

export const BrowserTopChrome: React.FC<BrowserTopChromeProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onOpenNewTab,
  onReorderTabs,
  onNavigateUrl,
  onBack,
  onForward,
  onRefresh,
  browserConnection,
  bookmarkState,
  onSaveBookmark,
  onDeleteBookmark,
  onOpenBookmark,
  showBookmarksBar,
  onToggleBookmarksBar,
  aiSidebarOpen,
  isAiActive,
  onToggleAiSidebar,
  workspaceLayout,
  onSelectLayout,
  zoom,
  onZoomChange,
  findInPageOpen,
  onToggleFindInPage,
  findQuery,
  onFindQueryChange,
  findMatchCount,
  onNewWindow,
  onOpenHistory,
  onOpenDownloads,
  onOpenBookmarksManager,
  onPrint,
  onScreenshot,
  onOpenAutomation,
  onOpenResearch,
  onOpenExtraction,
  onToggleDevTools,
  onOpenSettings,
  onOpenAbout,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeBookmark = bookmarkForUrl(bookmarkState, activeTab?.url);
  const [urlInput, setUrlInput] = useState(
    activeTab?.url === 'about:blank' ? '' : activeTab?.url || ''
  );
  const [isAddressFocused, setIsAddressFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('google_recent_searches') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<{
    tabId: string;
    x: number;
    y: number;
  } | null>(null);

  const addressContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAddressFocused) {
      setUrlInput(activeTab?.url === 'about:blank' ? '' : activeTab?.url || '');
    }
  }, [activeTab?.url, activeTabId, isAddressFocused]);

  useEffect(() => {
    const trimmed = urlInput.trim();
    if (!isAddressFocused || !trimmed || /^https?:\/\//i.test(trimmed)) {
      setSuggestions([]);
      setSelectedSuggestionIndex(-1);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${getOsirisApiBase()}/api/search/suggestions?q=${encodeURIComponent(trimmed)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.suggestions)) {
            setSuggestions(data.suggestions.slice(0, 6));
            setSelectedSuggestionIndex(-1);
          }
        }
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [urlInput, isAddressFocused]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        addressContainerRef.current &&
        !addressContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
      setTabContextMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const saveRecentSearch = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || /^https?:\/\//i.test(trimmed)) return;
    setRecentSearches((prev) => {
      const next = [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 8);
      try {
        localStorage.setItem('google_recent_searches', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const navigateFromInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    saveRecentSearch(trimmed);
    let target = trimmed;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && trimmed !== 'about:blank') {
      target =
        trimmed.includes('.') && !trimmed.includes(' ')
          ? `https://${trimmed}`
          : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
    }
    setShowSuggestions(false);
    setIsAddressFocused(false);
    onNavigateUrl(activeTab.id, target);
  };

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const list = urlInput.trim() ? suggestions : recentSearches;
    if (selectedSuggestionIndex >= 0 && list[selectedSuggestionIndex]) {
      navigateFromInput(list[selectedSuggestionIndex]);
    } else {
      navigateFromInput(urlInput);
    }
  };

  const handleAddressKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const list = urlInput.trim() ? suggestions : recentSearches;
    if (!showSuggestions || list.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => (prev < list.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => (prev > 0 ? prev - 1 : list.length - 1));
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedSuggestionIndex(-1);
    }
  };

  const toggleBookmark = () => {
    if (!activeTab || !activeTab.url || activeTab.url === 'about:blank') {
      onOpenBookmarksManager();
      return;
    }
    if (activeBookmark) {
      onDeleteBookmark(activeBookmark.id);
    } else {
      const now = new Date().toISOString();
      onSaveBookmark({
        id: `bookmark-${Date.now()}`,
        name: activeTab.title || activeTab.url,
        url: activeTab.url,
        favicon: activeTab.favicon,
        folderId: ROOT_FOLDER_ID,
        createdAt: now,
        updatedAt: now,
      });
    }
  };

  const isSecureUrl = activeTab?.url?.startsWith('https://');
  const dropdownItems = urlInput.trim() ? suggestions : recentSearches.slice(0, 6);

  return (
    <div className="relative z-30 shrink-0 select-none bg-[#17191C]">
      {/* Toolbar 1: Tab Strip (42px) */}
      <div className="h-[42px] bg-[#17191C] border-b border-white/[0.09] px-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {/* Brand Mark */}
        <button
          type="button"
          onClick={() => onNavigateUrl(activeTab.id, 'about:blank')}
          title="Slate Browser"
          className="h-[28px] w-[28px] shrink-0 flex items-center justify-center rounded-[7px] border border-white/[0.09] bg-white/[0.04] text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M14 2.5L25.5 14L14 25.5L2.5 14L14 2.5Z"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M14 8.5L19.5 14L14 19.5L8.5 14L14 8.5Z"
              fill="currentColor"
            />
          </svg>
        </button>

        {/* Draggable Tabs */}
        <div className="flex items-center gap-1.5 flex-1 min-w-0 h-full overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const title =
              tab.url === 'about:blank'
                ? 'New Tab'
                : tab.title || tab.url || 'New Tab';
            return (
              <div
                key={tab.id}
                draggable
                onDragStart={() => setDragTabId(tab.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={() => {
                  if (dragTabId && dragTabId !== tab.id) {
                    onReorderTabs(dragTabId, tab.id);
                  }
                  setDragTabId(null);
                }}
                onDragEnd={() => setDragTabId(null)}
                onClick={() => onSelectTab(tab.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTabContextMenu({ tabId: tab.id, x: e.clientX, y: e.clientY });
                }}
                className={`group relative flex items-center gap-2 h-[30px] px-3 min-w-[110px] max-w-[220px] shrink-0 cursor-pointer rounded-[8px] text-[12px] font-medium tracking-[-0.01em] transition-colors ${
                  isActive
                    ? 'bg-[#303236] border border-white/[0.09] text-[#ECEDEF] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]'
                    : 'bg-[#1C1E21]/70 border border-transparent text-[#96999F] hover:bg-[#35383C] hover:text-[#ECEDEF]'
                }`}
              >
                {tab.isLoading ? (
                  <span className="w-3 h-3 rounded-full border-2 border-[#FF8A24] border-t-transparent animate-spin shrink-0" />
                ) : tab.favicon && tab.favicon !== '🌐' && tab.favicon.startsWith('http') ? (
                  <img
                    src={tab.favicon}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-3.5 h-3.5 rounded-[3px] shrink-0 object-contain"
                  />
                ) : (
                  <Globe className="w-[13px] h-[13px] text-[#96999F] shrink-0" />
                )}

                <span className="truncate flex-1">{title}</span>

                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    title="Close tab"
                    aria-label={`Close ${title}`}
                    className="w-4 h-4 flex items-center justify-center rounded-[4px] text-[#96999F] opacity-70 group-hover:opacity-100 hover:bg-white/[0.08] hover:text-[#ECEDEF] transition-colors shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-px left-3 right-3 h-[2px] rounded-[2px] bg-[#FF8A24]"
                  />
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => onOpenNewTab('about:blank')}
            title="New Tab (Ctrl+T)"
            aria-label="New Tab"
            className="w-[26px] h-[26px] shrink-0 flex items-center justify-center rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <Plus className="w-[13px] h-[13px]" />
          </button>
        </div>
      </div>

      {/* Toolbar 2: Navigation Toolbar (48px) */}
      <div className="relative h-[48px] bg-[#222427] border-b border-white/[0.09] px-[14px] flex items-center gap-3">
        {/* Back, Forward, Refresh, Home grouped capsule */}
        <div className="flex items-center gap-[2px] bg-black/20 p-[3px] border border-white/[0.09] rounded-[8px] shrink-0">
          <button
            type="button"
            onClick={() => onBack(activeTab.id)}
            disabled={
              activeTab?.canGoBack === false ||
              (browserConnection === 'offline' && activeTab?.historyIndex <= 0)
            }
            title="Back"
            aria-label="Back"
            className="w-[26px] h-[26px] flex items-center justify-center rounded-[6px] text-[#ECEDEF] hover:bg-[#35383C] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <ArrowLeft className="w-[14px] h-[14px]" />
          </button>

          <button
            type="button"
            onClick={() => onForward(activeTab.id)}
            disabled={
              activeTab?.canGoForward === false ||
              (browserConnection === 'offline' &&
                activeTab?.historyIndex >= (activeTab?.history?.length || 1) - 1)
            }
            title="Forward"
            aria-label="Forward"
            className="w-[26px] h-[26px] flex items-center justify-center rounded-[6px] text-[#ECEDEF] hover:bg-[#35383C] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
          >
            <ArrowRight className="w-[14px] h-[14px]" />
          </button>

          <button
            type="button"
            onClick={() => onRefresh(activeTab.id)}
            title="Reload"
            aria-label="Reload"
            className="w-[26px] h-[26px] flex items-center justify-center rounded-[6px] text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <RotateCw
              className={`w-[13px] h-[13px] ${activeTab?.isLoading ? 'animate-spin text-[#FF8A24]' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={() => onNavigateUrl(activeTab.id, 'about:blank')}
            title="Home"
            aria-label="Home"
            className="w-[26px] h-[26px] flex items-center justify-center rounded-[6px] text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
          >
            <Home className="w-[14px] h-[14px]" />
          </button>
        </div>

        {/* URL Console */}
        <div ref={addressContainerRef} className="relative flex-1 min-w-[180px]">
          <form onSubmit={handleAddressSubmit}>
            <div className="h-[34px] w-full flex items-center gap-[9px] px-3 rounded-[9px] bg-[#292B2F] border border-white/[0.09] shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)] focus-within:border-[#FF8A24] focus-within:shadow-[0_0_0_1px_#FF8A24,0_0_12px_rgba(255,138,36,0.12)] transition-all">
              <button
                type="button"
                onClick={onOpenSettings}
                title="Site permissions and connection info"
                className="shrink-0 text-[#96999F] hover:text-[#ECEDEF] transition-colors"
              >
                {isSecureUrl ? (
                  <Lock className="w-[13px] h-[13px]" />
                ) : (
                  <Globe className="w-[13px] h-[13px]" />
                )}
              </button>

              <input
                data-slate-address-bar="true"
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={(e) => {
                  setIsAddressFocused(true);
                  setShowSuggestions(true);
                  e.currentTarget.select();
                }}
                onBlur={() => {
                  setIsAddressFocused(false);
                }}
                onKeyDown={handleAddressKeyDown}
                placeholder="Search or enter URL"
                className="w-full bg-transparent text-[12.5px] tracking-[-0.01em] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
              />

              {zoom !== 100 && (
                <button
                  type="button"
                  onClick={() => onZoomChange(100)}
                  title="Reset zoom"
                  className="px-1.5 py-0.5 rounded-[5px] text-[11px] font-mono tabular-nums text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] shrink-0"
                >
                  {zoom}%
                </button>
              )}

              <button
                type="button"
                onClick={toggleBookmark}
                title={activeBookmark ? 'Remove bookmark' : 'Bookmark this page'}
                aria-label={activeBookmark ? 'Remove bookmark' : 'Bookmark this page'}
                className={`p-1 rounded-[5px] transition-colors shrink-0 ${
                  activeBookmark
                    ? 'text-[#FF8A24] hover:bg-[#35383C]'
                    : 'text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]'
                }`}
              >
                <Star className={`w-[13px] h-[13px] ${activeBookmark ? 'fill-current' : ''}`} />
              </button>
            </div>
          </form>

          {/* Suggestions Dropdown */}
          {showSuggestions && dropdownItems.length > 0 && (
            <div className="absolute left-0 right-0 top-[38px] z-50 rounded-[10px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] py-1 shadow-2xl">
              {dropdownItems.map((item, idx) => {
                const isSelected = idx === selectedSuggestionIndex;
                return (
                  <button
                    key={`${item}-${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      navigateFromInput(item);
                    }}
                    onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                      isSelected
                        ? 'bg-[#35383C] text-[#ECEDEF]'
                        : 'text-[#ECEDEF] hover:bg-[#35383C]'
                    }`}
                  >
                    {urlInput.trim() ? (
                      <Search className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                    )}
                    <span className="truncate">{item}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Controls: AI Badge Button & Three-Dot Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleAiSidebar}
            title="Toggle Slate AI Assistant"
            aria-pressed={aiSidebarOpen}
            className={`h-[30px] px-3 flex items-center gap-1.5 rounded-[8px] text-[11.5px] font-semibold tracking-[0.03em] border transition-colors ${
              aiSidebarOpen || isAiActive
                ? 'bg-[#FF8A24]/20 border-[#FF8A24]/60 text-[#FF8A24]'
                : 'bg-[#FF8A24]/12 border-[#FF8A24]/30 text-[#FF8A24] hover:bg-[#FF8A24]/20'
            }`}
          >
            <Sparkles className="w-[13px] h-[13px]" />
            <span>AI</span>
            {isAiActive && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF8A24]" />
            )}
          </button>

          <button
            type="button"
            data-slate-menu-trigger="true"
            onClick={() => setIsMenuOpen((open) => !open)}
            title="Customize and control Slate Browser"
            aria-label="Browser menu"
            aria-expanded={isMenuOpen}
            className={`w-[28px] h-[28px] flex items-center justify-center rounded-[7px] border border-white/[0.09] transition-colors ${
              isMenuOpen
                ? 'bg-[#35383C] text-[#ECEDEF]'
                : 'text-[#ECEDEF] hover:bg-[#35383C]'
            }`}
          >
            <MoreVertical className="w-[14px] h-[14px]" />
          </button>
        </div>

        <BrowserMenu
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          workspaceLayout={workspaceLayout}
          onSelectLayout={onSelectLayout}
          zoom={zoom}
          onZoomChange={onZoomChange}
          onNewTab={() => onOpenNewTab('about:blank')}
          onNewWindow={onNewWindow}
          onOpenHistory={onOpenHistory}
          onOpenDownloads={onOpenDownloads}
          onOpenBookmarks={onOpenBookmarksManager}
          onToggleFindInPage={onToggleFindInPage}
          onPrint={onPrint}
          onScreenshot={onScreenshot}
          onToggleAiSidebar={onToggleAiSidebar}
          aiSidebarOpen={aiSidebarOpen}
          onOpenAutomation={onOpenAutomation}
          onOpenResearch={onOpenResearch}
          onOpenExtraction={onOpenExtraction}
          onToggleDevTools={onToggleDevTools}
          onOpenSettings={onOpenSettings}
          onOpenAbout={onOpenAbout}
          showBookmarksBar={showBookmarksBar}
          onToggleBookmarksBar={onToggleBookmarksBar}
        />
      </div>

      {/* Optional Bookmarks Bar */}
      {showBookmarksBar && bookmarkState.bookmarks.length > 0 && (
        <div className="h-[30px] bg-[#17191C] border-b border-white/[0.09] px-3 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {bookmarkState.bookmarks.slice(0, 12).map((bm) => (
            <button
              key={bm.id}
              type="button"
              onClick={() => onOpenBookmark(bm, false)}
              title={bm.url}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[12px] text-[#ECEDEF] hover:bg-[#35383C] shrink-0 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#96999F]" />
              <span className="max-w-[140px] truncate">{bm.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Optional Find in Page Bar */}
      {findInPageOpen && (
        <div className="absolute right-4 top-[96px] z-40 flex items-center gap-2 h-10 px-3 rounded-[10px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] shadow-2xl">
          <Search className="w-4 h-4 text-[#96999F]" />
          <input
            type="text"
            value={findQuery}
            onChange={(e) => onFindQueryChange(e.target.value)}
            placeholder="Find in page..."
            autoFocus
            className="w-48 bg-transparent text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
          />
          <span className="text-[12px] font-mono tabular-nums text-[#96999F]">
            {findQuery ? `${findMatchCount} matches` : ''}
          </span>
          <button
            type="button"
            onClick={onToggleFindInPage}
            className="p-1 rounded-[5px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            aria-label="Close find bar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab Right-Click Context Menu */}
      {tabContextMenu && (
        <div
          style={{ left: tabContextMenu.x, top: tabContextMenu.y }}
          className="fixed z-50 w-48 rounded-[10px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] p-1 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => {
              onOpenNewTab('about:blank');
              setTabContextMenu(null);
            }}
            className="w-full px-3 py-1.5 rounded-[6px] text-left text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C]"
          >
            New tab
          </button>
          <button
            type="button"
            onClick={() => {
              onRefresh(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="w-full px-3 py-1.5 rounded-[6px] text-left text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C]"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => {
              const target = tabs.find((t) => t.id === tabContextMenu.tabId);
              if (target) onOpenNewTab(target.url);
              setTabContextMenu(null);
            }}
            className="w-full px-3 py-1.5 rounded-[6px] text-left text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C]"
          >
            Duplicate
          </button>
          {tabs.length > 1 && (
            <>
              <div className="my-1 border-t border-white/[0.09]" />
              <button
                type="button"
                onClick={() => {
                  onCloseTab(tabContextMenu.tabId);
                  setTabContextMenu(null);
                }}
                className="w-full px-3 py-1.5 rounded-[6px] text-left text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C]"
              >
                Close tab
              </button>
              <button
                type="button"
                onClick={() => {
                  tabs
                    .filter((t) => t.id !== tabContextMenu.tabId)
                    .forEach((t) => onCloseTab(t.id));
                  setTabContextMenu(null);
                }}
                className="w-full px-3 py-1.5 rounded-[6px] text-left text-[12.5px] text-[#ECEDEF] hover:bg-[#35383C]"
              >
                Close other tabs
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
