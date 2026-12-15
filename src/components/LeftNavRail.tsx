import React from 'react';
import { 
  Globe, 
  Sparkles, 
  Database, 
  Link2, 
  Folder, 
  Brain, 
  Settings, 
  ChevronsLeft,
  ChevronsRight,
  Bot,
  Bookmark,
  Workflow,
  Wrench
} from 'lucide-react';

export type NavRailTab = 'browser' | 'bookmarks' | 'research' | 'data' | 'sources' | 'files' | 'workflows' | 'memory' | 'tools' | 'settings';
export type NavItemKey = NavRailTab;

interface LeftNavRailProps {
  activeTab?: NavRailTab;
  onSelectTab?: (item: NavRailTab) => void;
  activeItem?: NavItemKey;
  onSelectNav?: (item: NavItemKey) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const LeftNavRail: React.FC<LeftNavRailProps> = ({
  activeTab,
  onSelectTab,
  activeItem,
  onSelectNav,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const currentActive = activeTab || activeItem || 'browser';
  const handleSelect = (key: NavRailTab) => {
    if (onSelectTab) onSelectTab(key);
    if (onSelectNav) onSelectNav(key);
  };
  const navItems: Array<{ key: NavItemKey; label: string; icon: any }> = [
    { key: 'browser', label: 'Browser', icon: Globe },
    { key: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
    { key: 'research', label: 'Research', icon: Sparkles },
    { key: 'data', label: 'Data', icon: Database },
    { key: 'sources', label: 'Sources', icon: Link2 },
    { key: 'files', label: 'Files', icon: Folder },
    { key: 'workflows', label: 'Workflows', icon: Workflow },
    { key: 'memory', label: 'Memory', icon: Brain },
    { key: 'tools', label: 'Tools', icon: Wrench },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className={`${isCollapsed ? 'w-12' : 'w-14 sm:w-16'} bg-slate-950 border-r border-slate-800 flex flex-col items-center py-3 justify-between shrink-0 z-20 font-sans select-none transition-[width] duration-200`}>
      {/* Top Slate Browser logo icon */}
      <div className="flex flex-col items-center space-y-4 w-full">
        <div 
          onClick={() => handleSelect('browser')}
          className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 via-indigo-600 to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20 cursor-pointer hover:scale-105 transition"
          title="SLATE BROWSER - AI-POWERED WEB BROWSER"
        >
          <Bot className="w-5 h-5 text-white" />
        </div>

        <div className="w-8 h-[1px] bg-slate-800" />

        {/* Navigation Buttons Stack */}
        <div className="flex flex-col items-center space-y-2.5 w-full px-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentActive === item.key;

            return (
              <button
                key={item.key}
                onClick={() => handleSelect(item.key)}
                className={`w-full py-2.5 rounded-2xl flex flex-col items-center justify-center transition-all relative group ${
                  isActive
                    ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/60 shadow-md shadow-cyan-950/50'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80'
                }`}
                title={item.label}
              >
                {/* Active Left Indicator Bar */}
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 bg-cyan-400 rounded-r-full shadow-sm shadow-cyan-400" />
                )}

                <Icon className={`w-5 h-5 ${isActive ? 'text-cyan-400 animate-pulse' : 'text-slate-400 group-hover:text-slate-200'}`} />
                {!isCollapsed && <span className="text-[9px] font-semibold tracking-tight mt-1 scale-95 opacity-90">{item.label}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Collapse Toggle */}
      <div className="flex flex-col items-center space-y-2 w-full px-2">
        <div className="w-8 h-[1px] bg-slate-800" />
        <button
          onClick={onToggleCollapse}
          className="p-2 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-slate-900 transition"
          title={isCollapsed ? 'Expand Navigation Rail' : 'Collapse Navigation Rail'}
        >
          {isCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </button>
      </div>
    </aside>
  );
};
