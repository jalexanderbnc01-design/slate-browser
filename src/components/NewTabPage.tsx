import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  X,
  SlidersHorizontal,
  Globe,
  ArrowUpRight,
  Trash2,
} from 'lucide-react';
import type { BookmarkRecord, BookmarkState } from '../services/bookmarks';

export interface NewTabShortcut {
  id: string;
  title: string;
  url: string;
}

export interface RecentVisit {
  url: string;
  title: string;
  visitedAt: string;
}

interface NewTabPageProps {
  onNavigate: (url: string) => void;
  bookmarkState: BookmarkState;
  recentVisits: RecentVisit[];
  onClearRecentVisits?: () => void;
}

const SHORTCUTS_KEY = 'slate.browser.newtab.shortcuts.v1';
const PREFS_KEY = 'slate.browser.newtab.prefs.v1';

const DEFAULT_SHORTCUTS: NewTabShortcut[] = [
  { id: 'sc-google', title: 'Google', url: 'https://www.google.com' },
  { id: 'sc-github', title: 'GitHub', url: 'https://github.com' },
  { id: 'sc-wikipedia', title: 'Wikipedia', url: 'https://www.wikipedia.org' },
  { id: 'sc-iter', title: 'ITER', url: 'https://www.iter.org' },
];

interface NewTabPrefs {
  showShortcuts: boolean;
  showFavorites: boolean;
  showRecent: boolean;
}

const DEFAULT_PREFS: NewTabPrefs = {
  showShortcuts: true,
  showFavorites: true,
  showRecent: true,
};

function loadShortcuts(): NewTabShortcut[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SHORTCUTS_KEY) || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SHORTCUTS;
}

function loadPrefs(): NewTabPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (saved && typeof saved === 'object') return { ...DEFAULT_PREFS, ...saved };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PREFS;
}

function getHostnameLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export const NewTabPage: React.FC<NewTabPageProps> = ({
  onNavigate,
  bookmarkState,
  recentVisits,
  onClearRecentVisits,
}) => {
  const [query, setQuery] = useState('');
  const [shortcuts, setShortcuts] = useState<NewTabShortcut[]>(loadShortcuts);
  const [prefs, setPrefs] = useState<NewTabPrefs>(loadPrefs);
  const [showAddShortcut, setShowAddShortcut] = useState(false);
  const [shortcutTitle, setShortcutTitle] = useState('');
  const [shortcutUrl, setShortcutUrl] = useState('');
  const [showCustomize, setShowCustomize] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(shortcuts));
    } catch {
      // ignore
    }
  }, [shortcuts]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    let target = trimmed;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      target =
        trimmed.includes('.') && !trimmed.includes(' ')
          ? `https://${trimmed}`
          : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
    }
    onNavigate(target);
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = shortcutUrl.trim();
    if (!rawUrl) return;
    const formattedUrl =
      rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
        ? rawUrl
        : `https://${rawUrl}`;
    const title = shortcutTitle.trim() || getHostnameLabel(formattedUrl);
    setShortcuts((prev) => [
      ...prev,
      { id: `sc-${Date.now()}`, title, url: formattedUrl },
    ]);
    setShortcutTitle('');
    setShortcutUrl('');
    setShowAddShortcut(false);
  };

  const removeShortcut = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setShortcuts((prev) => prev.filter((item) => item.id !== id));
  };

  const favoriteBookmarks: BookmarkRecord[] = bookmarkState.bookmarks.slice(0, 6);
  const visibleRecent = recentVisits
    .filter((item) => item.url && item.url !== 'about:blank')
    .slice(0, 5);

  return (
    <div className="relative flex-1 min-h-0 w-full overflow-y-auto bg-transparent text-[#ECEDEF] flex flex-col items-center justify-center p-6 sm:p-10 slate-scrollbar">
      {/* Frosted Graphite Glass Hero Container */}
      <div className="relative z-10 w-full max-w-[620px] flex flex-col items-center bg-[#26282C]/65 backdrop-blur-[18px] border border-white/[0.09] rounded-[20px] px-7 py-10 sm:px-[44px] sm:py-[48px] shadow-[0_24px_60px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]">
        {/* Centered Slate Glass Emblem + Wordmark */}
        <div className="mb-7 flex items-center gap-[14px] select-none">
          <div className="w-[44px] h-[44px] rounded-[12px] bg-white/[0.05] border border-white/[0.14] flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.35)]">
            <svg
              width="24"
              height="24"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="text-[#FF8A24]"
            >
              <path
                d="M14 2.5L25.5 14L14 25.5L2.5 14L14 2.5Z"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M14 8L20 14L14 20L8 14L14 8Z"
                fill="currentColor"
              />
            </svg>
          </div>
          <span className="text-[42px] font-semibold tracking-[-0.03em] leading-none text-[#ECEDEF]">
            Slate
          </span>
        </div>

        {/* Search & URL Input Field */}
        <form onSubmit={handleSubmit} className="w-full mb-7">
          <div className="flex items-center gap-3 w-full h-[52px] px-[18px] rounded-[14px] bg-[#292B2F] border border-white/[0.09] shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)] focus-within:border-[#FF8A24] focus-within:shadow-[0_0_0_1px_#FF8A24,0_0_16px_rgba(255,138,36,0.12)] transition-all">
            <Search className="w-4 h-4 text-[#96999F] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or enter a URL"
              autoFocus
              className="w-full bg-transparent text-[15px] tracking-[-0.01em] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] transition-colors"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>

        {/* Website Shortcuts */}
        {prefs.showShortcuts && (
          <div className="w-full flex flex-wrap items-center justify-center gap-2.5">
            {shortcuts.map((shortcut) => (
              <div
                key={shortcut.id}
                className="group relative flex items-center"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(shortcut.url)}
                  className="flex items-center gap-2 h-[38px] px-4 rounded-[10px] bg-white/[0.04] border border-white/[0.09] hover:bg-[#35383C] hover:border-white/[0.14] text-[12.5px] font-medium tracking-[-0.01em] text-[#ECEDEF] transition-colors"
                >
                  <Globe className="w-[13px] h-[13px] text-[#96999F] shrink-0" />
                  <span className="max-w-[120px] truncate">{shortcut.title}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => removeShortcut(shortcut.id, e)}
                  title={`Remove ${shortcut.title}`}
                  className="absolute -top-1 -right-1 hidden group-hover:flex items-center justify-center w-4 h-4 rounded-full bg-[#17191C] border border-white/[0.09] text-[#96999F] hover:text-[#ECEDEF] hover:bg-black"
                >
                  <X className="w-[9px] h-[9px]" />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setShowAddShortcut(true)}
              title="Add shortcut"
              aria-label="Add shortcut"
              className="flex items-center justify-center w-[38px] h-[38px] rounded-[10px] bg-transparent border border-dashed border-white/[0.09] hover:border-[#96999F] text-[#96999F] hover:text-[#ECEDEF] transition-colors"
            >
              <Plus className="w-[14px] h-[14px]" />
            </button>
          </div>
        )}

        {/* Favorite Websites (shown cleanly when user has bookmarks) */}
        {prefs.showFavorites && favoriteBookmarks.length > 0 && (
          <div className="w-full mt-7 pt-6 border-t border-white/[0.09]">
            <div className="mb-2.5 px-0.5 text-[12px] font-medium text-[#96999F]">
              Favorites
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {favoriteBookmarks.map((bookmark) => (
                <button
                  key={bookmark.id}
                  type="button"
                  onClick={() => onNavigate(bookmark.url)}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-white/[0.04] border border-white/[0.09] hover:bg-[#35383C] hover:border-white/[0.14] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-medium text-[#ECEDEF]">
                      {bookmark.name}
                    </div>
                    <div className="truncate text-[11px] text-[#96999F]">
                      {getHostnameLabel(bookmark.url)}
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recently Visited Websites */}
        {prefs.showRecent && visibleRecent.length > 0 && (
          <div className="w-full mt-6 pt-5 border-t border-white/[0.09]">
            <div className="mb-2.5 px-0.5 flex items-center justify-between text-[12px] font-medium text-[#96999F]">
              <span>Recently visited</span>
              {onClearRecentVisits && (
                <button
                  type="button"
                  onClick={onClearRecentVisits}
                  className="text-[11.5px] text-[#96999F] hover:text-[#ECEDEF] transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="divide-y divide-white/[0.07] rounded-[12px] border border-white/[0.09] bg-[#17191C]/60 overflow-hidden">
              {visibleRecent.map((visit) => (
                <button
                  key={visit.url}
                  type="button"
                  onClick={() => onNavigate(visit.url)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#35383C]/70 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Globe className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                    <span className="truncate text-[12.5px] text-[#ECEDEF]">
                      {visit.title || getHostnameLabel(visit.url)}
                    </span>
                    <span className="truncate text-[11.5px] text-[#96999F] hidden sm:inline">
                      {getHostnameLabel(visit.url)}
                    </span>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#96999F] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add Shortcut Modal */}
      {showAddShortcut && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddShortcut}
            className="w-full max-w-sm rounded-[14px] bg-[#222427] border border-white/[0.09] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-[#ECEDEF]">Add shortcut</h3>
              <button
                type="button"
                onClick={() => setShowAddShortcut(false)}
                className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block text-[12px] text-[#96999F]">
                Name
                <input
                  type="text"
                  value={shortcutTitle}
                  onChange={(e) => setShortcutTitle(e.target.value)}
                  placeholder="e.g. GitHub"
                  className="mt-1 w-full h-9 px-3 rounded-[8px] bg-[#292B2F] border border-white/[0.09] text-[13px] text-[#ECEDEF] focus:outline-none focus:border-[#FF8A24]"
                />
              </label>
              <label className="block text-[12px] text-[#96999F]">
                URL
                <input
                  type="text"
                  value={shortcutUrl}
                  onChange={(e) => setShortcutUrl(e.target.value)}
                  placeholder="https://github.com"
                  required
                  className="mt-1 w-full h-9 px-3 rounded-[8px] bg-[#292B2F] border border-white/[0.09] text-[13px] text-[#ECEDEF] focus:outline-none focus:border-[#FF8A24]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddShortcut(false)}
                className="px-3.5 py-1.5 rounded-[7px] text-[12.5px] text-[#96999F] hover:bg-[#35383C] hover:text-[#ECEDEF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-[7px] text-[12.5px] font-semibold bg-[#FF8A24] text-[#111214] hover:opacity-90"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dock Customize Button (bottom-right frosted pill) */}
      <div className="fixed bottom-6 right-6 z-20">
        {showCustomize && (
          <div className="mb-2.5 w-64 rounded-[12px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] p-3.5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#ECEDEF]">Customize New Tab</span>
              <button
                type="button"
                onClick={() => setShowCustomize(false)}
                className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2 text-[12.5px] text-[#ECEDEF]">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Show shortcuts</span>
                <input
                  type="checkbox"
                  checked={prefs.showShortcuts}
                  onChange={(e) => setPrefs((p) => ({ ...p, showShortcuts: e.target.checked }))}
                  className="accent-[#FF8A24]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Show favorites</span>
                <input
                  type="checkbox"
                  checked={prefs.showFavorites}
                  onChange={(e) => setPrefs((p) => ({ ...p, showFavorites: e.target.checked }))}
                  className="accent-[#FF8A24]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Show recently visited</span>
                <input
                  type="checkbox"
                  checked={prefs.showRecent}
                  onChange={(e) => setPrefs((p) => ({ ...p, showRecent: e.target.checked }))}
                  className="accent-[#FF8A24]"
                />
              </label>
            </div>
            <div className="pt-2 border-t border-white/[0.09] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShortcuts(DEFAULT_SHORTCUTS)}
                className="text-[12px] text-[#96999F] hover:text-[#ECEDEF] flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Reset shortcuts
              </button>
              <button
                type="button"
                onClick={() => setShowAddShortcut(true)}
                className="text-[12px] text-[#FF8A24] hover:underline"
              >
                + Add site
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowCustomize((open) => !open)}
          className="flex items-center gap-2 h-9 px-4 rounded-[8px] bg-[#26282C]/65 backdrop-blur-[14px] border border-white/[0.09] hover:bg-[#35383C] hover:border-white/[0.14] text-[12px] font-medium text-[#ECEDEF] shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-colors"
        >
          <SlidersHorizontal className="w-[13px] h-[13px] text-[#FF8A24]" />
          <span>Customize</span>
        </button>
      </div>
    </div>
  );
};
