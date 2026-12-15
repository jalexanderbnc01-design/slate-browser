import React, { useState, useEffect, useRef } from 'react';
import { getOsirisApiBase } from '../services/browserSession';
import { 
  Bot, 
  Search, 
  Bell, 
  User, 
  Sparkles, 
  Sliders, 
  Code2, 
  Table, 
  Loader2,
  ArrowUpLeft,
  Globe,
  History,
  Clock,
  Trash2,
  X,
  Flame,
  TrendingUp,
  RefreshCw,
  ChevronDown
} from 'lucide-react';

interface TrendingTopic {
  id: string;
  topic: string;
  category: string;
  searches: string;
  growth: string;
  query: string;
}
import { AgentMode } from '../types';
import { ExtractionMenu } from './ExtractionMenu';

interface HeaderNavbarProps {
  mode: AgentMode;
  setMode: (mode: AgentMode) => void;
  onOpenPermissions: () => void;
  onOpenCode: () => void;
  onToggleTable: () => void;
  showTable: boolean;
  extractedCount: number;
  onSelectPresetGoal: (goal: string, url: string, customPrompt?: string) => void;
  isAutoRunning: boolean;
  isExtractModeActive: boolean;
  onToggleExtractMode: () => void;
  onOpenSchemaModal: () => void;
  onQuickExtract: (toolId: string) => void;
  onRunAgent: () => void;
  currentUrl?: string;
  onNavigate?: (url: string) => void;
  showLayoutMenu: boolean;
  onToggleLayoutMenu: () => void;
  layoutMenu?: React.ReactNode;
}

export const HeaderNavbar: React.FC<HeaderNavbarProps> = ({
  mode,
  setMode,
  onOpenPermissions,
  onOpenCode,
  onToggleTable,
  showTable,
  extractedCount,
  onSelectPresetGoal,
  isAutoRunning,
  isExtractModeActive,
  onToggleExtractMode,
  onOpenSchemaModal,
  onQuickExtract,
  onRunAgent,
  currentUrl,
  onNavigate,
  showLayoutMenu,
  onToggleLayoutMenu,
  layoutMenu,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  // Trending Topics State
  const [trendingTopics, setTrendingTopics] = useState<TrendingTopic[]>([]);
  const [isLoadingTrending, setIsLoadingTrending] = useState(false);

  // Recent Search Queries History
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('google_recent_searches');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // Ignore parse error
    }
    return [];
  });

  const searchContainerRef = useRef<HTMLDivElement>(null);

  const saveRecentQuery = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((q) => q.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 10);
      try {
        localStorage.setItem('google_recent_searches', JSON.stringify(updated));
      } catch (e) {
        // Ignore storage errors
      }
      return updated;
    });
  };

  const removeRecentQuery = (queryToRemove: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((q) => q !== queryToRemove);
      try {
        localStorage.setItem('google_recent_searches', JSON.stringify(updated));
      } catch (e) {
        // Ignore storage errors
      }
      return updated;
    });
  };

  const clearAllRecentQueries = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRecentSearches([]);
    try {
      localStorage.removeItem('google_recent_searches');
    } catch (e) {
      // Ignore storage errors
    }
  };

  // Fixture trending content is deliberately disabled. The browser only shows
  // stored user history and results returned by an explicitly entered query.
  useEffect(() => {
    setTrendingTopics([]);
    setIsLoadingTrending(false);
  }, []);

  // Debounce user input (250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch search suggestions when debounced query changes
  useEffect(() => {
    if (!debouncedQuery) {
      setSuggestions([]);
      setSelectedIndex(-1);
      return;
    }

    let isMounted = true;
    setIsLoadingSuggestions(true);

    const fetchSuggestions = async () => {
      try {
        const res = await fetch(`${getOsirisApiBase()}/api/search/suggestions?q=${encodeURIComponent(debouncedQuery)}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data.suggestions) && data.suggestions.length > 0) {
            setSuggestions(data.suggestions);
            setShowSuggestions(true);
            setSelectedIndex(-1);
          }
        } else {
          throw new Error('Suggestions endpoint failed');
        }
      } catch (err) {
        if (isMounted) {
          setSuggestions([debouncedQuery]);
          setShowSuggestions(true);
          setSelectedIndex(-1);
        }
      } finally {
        if (isMounted) setIsLoadingSuggestions(false);
      }
    };

    fetchSuggestions();

    return () => {
      isMounted = false;
    };
  }, [debouncedQuery]);

  // Click outside listener to hide suggestions dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const triggerNavigation = (rawTarget: string) => {
    const query = rawTarget.trim();
    if (!query) return;

    saveRecentQuery(query);

    let targetUrl: string;
    if (query.startsWith('http://') || query.startsWith('https://')) {
      targetUrl = query;
    } else if (query.includes('.') && !query.includes(' ')) {
      targetUrl = `https://${query}`;
    } else {
      targetUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    }

    setShowSuggestions(false);
    setSelectedIndex(-1);

    if (onNavigate) {
      onNavigate(targetUrl);
    } else {
      onSelectPresetGoal(`Search Google for "${query}"`, targetUrl);
    }
    setSearchQuery('');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (debouncedQuery && selectedIndex >= 0 && suggestions[selectedIndex]) {
      triggerNavigation(suggestions[selectedIndex]);
    } else if (!debouncedQuery && selectedIndex >= 0) {
      if (selectedIndex < recentSearches.length) triggerNavigation(recentSearches[selectedIndex]);
    } else {
      triggerNavigation(searchQuery);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const totalCount = debouncedQuery
      ? suggestions.length
      : recentSearches.length;

    if (!showSuggestions || totalCount === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < totalCount - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : totalCount - 1));
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }
  };

  return (
    <header className="h-14 bg-slate-950 border-b border-slate-800 text-slate-100 px-4 flex items-center justify-between gap-4 shrink-0 z-30 font-sans select-none">
      {/* Brand Badge */}
      <div className="flex items-center space-x-3 shrink-0">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-600 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
            <Bot className="w-4.5 h-4.5" />
          </div>
          <span className="font-extrabold text-sm tracking-wide text-slate-100 font-mono flex items-center space-x-1.5">
            <span className="flex flex-col leading-tight">
              <span>SLATE BROWSER</span>
              <span className="text-[9px] tracking-widest text-cyan-400/80">AI-POWERED WEB BROWSER</span>
            </span>
            <span className="bg-cyan-950 text-cyan-300 border border-cyan-500/50 text-[10px] font-bold px-1.5 py-0.2 rounded-md">
              PRO
            </span>
          </span>
        </div>
      </div>

      {/* Main Global Search & Navigation Bar with Debounced Suggestions & Recent Searches */}
      <div ref={searchContainerRef} className="hidden">
        <form onSubmit={handleSearchSubmit} className="w-full flex items-center">
          <div className="w-full flex items-center bg-slate-900/90 border border-slate-800 focus-within:border-cyan-500 rounded-2xl px-3.5 py-1.5 space-x-2.5 transition shadow-inner">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setShowSuggestions(true)}
              onKeyDown={handleKeyDown}
              placeholder="Search Google or enter URL..."
              className="w-full bg-transparent text-xs sm:text-sm text-slate-100 focus:outline-none placeholder:text-slate-500 font-sans"
            />
            {isLoadingSuggestions && (
              <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
            )}
            <button
              type="submit"
              className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-3.5 py-1 rounded-xl text-xs uppercase tracking-wider transition shrink-0 shadow-md shadow-cyan-500/20 flex items-center space-x-1"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </div>
        </form>

        {/* Dropdown for Recent Searches (when empty input) or Live Auto-Complete Suggestions */}
        {showSuggestions && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl py-2 z-50 overflow-hidden backdrop-blur-md">
            {!debouncedQuery ? (
              /* Recent Searches View when search input is empty */
              <div>
                <div className="px-3.5 py-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800/80 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-cyan-400">
                    <History className="w-3.5 h-3.5" />
                    <span>Recent Searches</span>
                  </div>
                  {recentSearches.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllRecentQueries}
                      className="text-slate-500 hover:text-red-400 transition flex items-center space-x-1 lowercase text-[10px]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear all</span>
                    </button>
                  )}
                </div>

                {recentSearches.length === 0 ? (
                  <div className="px-4 py-2 text-xs text-slate-500 italic text-center">
                    No recent search history.
                  </div>
                ) : (
                  <ul className="max-h-48 overflow-y-auto py-1">
                    {recentSearches.map((item, idx) => {
                      const isSelected = selectedIndex === idx;
                      return (
                        <li
                          key={idx}
                          onClick={() => triggerNavigation(item)}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          className={`px-3.5 py-1.5 text-xs font-medium cursor-pointer transition flex items-center justify-between group ${
                            isSelected
                              ? 'bg-cyan-950/80 text-cyan-200 border-l-2 border-cyan-400 pl-3'
                              : 'text-slate-300 hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                            <Clock className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 shrink-0 transition" />
                            <span className="truncate">{item}</span>
                          </div>
                          <div className="flex items-center space-x-1 shrink-0">
                            <button
                              type="button"
                              title="Remove from history"
                              onClick={(e) => removeRecentQuery(item, e)}
                              className="p-1 text-slate-500 hover:text-red-400 rounded transition opacity-60 hover:opacity-100"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Trending Search Topics Section */}
                <div className="border-t border-slate-800/80 mt-1 pt-2">
                  <div className="px-3.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-400 flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                      <span>Trending Search Topics</span>
                    </div>
                    {isLoadingTrending && (
                      <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
                    )}
                  </div>

                  <ul className="max-h-56 overflow-y-auto py-1">
                    {trendingTopics.map((trend, tIdx) => {
                      const itemIdx = recentSearches.length + tIdx;
                      const isSelected = selectedIndex === itemIdx;

                      return (
                        <li
                          key={trend.id}
                          onClick={() => triggerNavigation(trend.query)}
                          onMouseEnter={() => setSelectedIndex(itemIdx)}
                          className={`px-3.5 py-2 text-xs font-medium cursor-pointer transition flex items-center justify-between group ${
                            isSelected
                              ? 'bg-amber-950/60 text-amber-200 border-l-2 border-amber-400 pl-3'
                              : 'text-slate-200 hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                            <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <div className="flex flex-col min-w-0">
                              <span className="truncate font-medium text-slate-100">{trend.topic}</span>
                              <span className="text-[10px] text-slate-400 font-sans flex items-center space-x-2">
                                <span>{trend.category}</span>
                                <span>•</span>
                                <span className="text-slate-400">{trend.searches}</span>
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-1 shrink-0">
                            <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/80 border border-amber-500/30 px-1.5 py-0.5 rounded">
                              {trend.growth}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            ) : (
              /* Live Auto-Complete Suggestions View when typing */
              <div>
                <div className="px-3.5 py-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-800/80 flex items-center justify-between">
                  <span>Google Search Suggestions</span>
                  <span className="text-cyan-400">↑↓ to navigate · Enter to select</span>
                </div>
                <ul className="max-h-64 overflow-y-auto py-1">
                  {suggestions.map((item, idx) => {
                    const isUrl = item.startsWith('http://') || item.startsWith('https://') || (item.includes('.') && !item.includes(' '));
                    const isSelected = selectedIndex === idx;
                    const isRecent = recentSearches.some(
                      (r) => r.toLowerCase() === item.toLowerCase()
                    );

                    return (
                      <li
                        key={idx}
                        onClick={() => triggerNavigation(item)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`px-3.5 py-2 text-xs font-medium cursor-pointer transition flex items-center justify-between ${
                          isSelected
                            ? 'bg-cyan-950/80 text-cyan-200 border-l-2 border-cyan-400 pl-3'
                            : 'text-slate-200 hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                          {isRecent ? (
                            <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          ) : isUrl ? (
                            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          ) : (
                            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{item}</span>
                        </div>
                        <div className="flex items-center space-x-1 shrink-0">
                          {isRecent && (
                            <span className="text-[9px] bg-cyan-950 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.2 rounded font-mono uppercase">
                              Recent
                            </span>
                          )}
                          <ArrowUpLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Controls: Mode Switcher, Tool Drawers, Notifications, User Profile */}
      <div className="flex items-center space-x-3 shrink-0">
        {/* Mode Switcher Pills */}
        <div className="flex items-center space-x-1 bg-slate-900 border border-slate-800 p-1 rounded-xl text-xs font-semibold">
          <button
            onClick={() => setMode('assist')}
            className={`px-3 py-1 rounded-lg transition ${
              mode === 'assist'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Assist
          </button>

          <button
            onClick={() => setMode('agent')}
            className={`px-3 py-1 rounded-lg transition ${
              mode === 'agent'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Agent
          </button>

          <button
            onClick={() => setMode('autonomous')}
            className={`px-3 py-1 rounded-lg transition ${
              mode === 'autonomous'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Autonomous
          </button>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={onToggleLayoutMenu}
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold tracking-wider transition ${showLayoutMenu ? 'border-cyan-500 bg-cyan-950 text-cyan-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-cyan-500 hover:text-cyan-300'}`}
            title="Open layout controls"
            aria-haspopup="menu"
            aria-expanded={showLayoutMenu}
          >
            <span className="hidden sm:inline">LAYOUT</span>
            <ChevronDown className={`h-3 w-3 transition-transform ${showLayoutMenu ? 'rotate-180' : ''}`} />
          </button>
          {showLayoutMenu && layoutMenu}
        </div>

        {/* Secondary Tool Drawer Buttons */}
        <div className="flex items-center space-x-1 border-l border-slate-800 pl-3">
          <ExtractionMenu
            extractModeActive={isExtractModeActive}
            isAgentRunning={isAutoRunning}
            extractedCount={extractedCount}
            onQuickExtract={onQuickExtract}
            onRunAgent={onRunAgent}
            onOpenSchema={onOpenSchemaModal}
            onToggleExtractMode={onToggleExtractMode}
          />
        </div>

        {/* User Bell & Profile Badge */}
        <div className="flex items-center space-x-2 border-l border-slate-800 pl-3">
          <button className="relative p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
          </button>

          <div className="w-8 h-8 rounded-full bg-purple-950 border border-purple-500/60 flex items-center justify-center text-purple-300 font-bold text-xs shadow-md">
            O
          </div>
        </div>
      </div>
    </header>
  );
};
