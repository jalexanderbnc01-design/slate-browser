import React, { useState } from 'react';
import { 
  Bot, 
  Play, 
  Pause, 
  RotateCcw, 
  Terminal, 
  Target, 
  Globe, 
  Database, 
  ShieldCheck, 
  Sparkles,
  Layers,
  FileText,
  Compass,
  Cpu,
  Search,
  CheckCircle2,
  ListFilter,
  FileDown,
  Edit2,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Brain,
  X
} from 'lucide-react';
import { AgentActivity, AbilityCategory } from '../types';

interface AgentActivityPanelProps {
  activity: AgentActivity;
  onUpdateGoal: (newGoal: string) => void;
  onStepAgent: () => void;
  onToggleAutoRun: () => void;
  onResetAgent: () => void;
  isStepLoading: boolean;
  onOpenPermissions: () => void;
  onOpenCode: () => void;
  onSelectAbility: (ability: AbilityCategory) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const AgentActivityPanel: React.FC<AgentActivityPanelProps> = ({
  activity,
  onUpdateGoal,
  onStepAgent,
  onToggleAutoRun,
  onResetAgent,
  isStepLoading,
  onOpenPermissions,
  onOpenCode,
  onSelectAbility,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [goalInput, setGoalInput] = useState(activity.goal);
  const [isEditingGoal, setIsEditingGoal] = useState(false);

  // Collapsible Accordion States
  const [isActivityExpanded, setIsActivityExpanded] = useState(true);
  const [isAbilitiesExpanded, setIsAbilitiesExpanded] = useState(false);
  const [isPermissionsExpanded, setIsPermissionsExpanded] = useState(false);
  const [isMemoryExpanded, setIsMemoryExpanded] = useState(false);

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (goalInput.trim()) {
      onUpdateGoal(goalInput.trim());
      setIsEditingGoal(false);
    }
  };

  const abilities: Array<{ key: AbilityCategory; label: string; desc: string; icon: any }> = [
    { key: 'BROWSE', label: 'BROWSE', desc: 'Search, Open page, Follow link, Scroll', icon: Globe },
    { key: 'UNDERSTAND', label: 'UNDERSTAND', desc: 'Read page, Layout, Tables, Compare info', icon: Cpu },
    { key: 'EXTRACT', label: 'EXTRACT', desc: 'Text, Links, Tables, Metadata, Entities', icon: ListFilter },
    { key: 'RESEARCH', label: 'RESEARCH', desc: 'Search sources, Citations, Cross-reference', icon: Search },
    { key: 'ORGANIZE', label: 'ORGANIZE', desc: 'Create datasets, Group sources, Export', icon: FileText },
  ];

  return (
    <div className="h-full w-full min-w-0 bg-slate-950 border-l border-slate-800 flex flex-col shrink-0 z-20 font-sans select-none overflow-hidden">
      {/* Sidebar Header */}
      <div className="h-12 bg-slate-950 px-4 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex min-w-0 items-center space-x-2">
          <div className="w-5 h-5 rounded-md bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
            <Bot className="w-3.5 h-3.5" />
          </div>
          <h2 className={`text-xs font-extrabold uppercase tracking-wider text-slate-100 font-mono ${isCollapsed ? 'hidden' : ''}`}>
            SLATE AGENT
          </h2>
        </div>

        <div className="flex items-center space-x-2">
          <button type="button" onClick={onToggleCollapse} title={isCollapsed ? 'Expand Slate Agent' : 'Collapse Slate Agent'} className="rounded p-1 text-slate-500 hover:text-cyan-300">{isCollapsed ? <ChevronsLeft className="h-3.5 w-3.5" /> : <ChevronsRight className="h-3.5 w-3.5" />}</button>
          <span className={`flex items-center space-x-1.5 px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${
            activity.isAutoRunning
              ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/80'
              : 'bg-slate-900 text-slate-400 border-slate-800'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${activity.isAutoRunning ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`} />
            <span>{activity.isAutoRunning ? 'ACTIVE' : 'PAUSED'}</span>
          </span>
        </div>
      </div>

      {!isCollapsed && <div className="flex-1 p-4 space-y-4 overflow-y-auto custom-scrollbar">
        {/* 1. GOAL CARD */}
        <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-400 tracking-wider font-mono">
            <span>GOAL</span>
            <button
              onClick={() => setIsEditingGoal(!isEditingGoal)}
              className="text-slate-400 hover:text-cyan-300 transition"
              title="Edit Agent Goal"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {isEditingGoal ? (
            <form onSubmit={handleGoalSubmit} className="space-y-2 mt-1">
              <textarea
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                rows={3}
                className="w-full bg-slate-950 border border-cyan-500/80 rounded-xl p-2.5 text-xs text-slate-100 focus:outline-none font-sans"
              />
              <button
                type="submit"
                className="w-full bg-cyan-500 text-slate-950 font-extrabold text-xs py-1.5 rounded-xl transition hover:bg-cyan-400 shadow-md"
              >
                Save Goal
              </button>
            </form>
          ) : (
            <p className="text-xs font-semibold text-slate-200 leading-snug">
              {activity.goal || 'No active investigation.'}
            </p>
          )}
        </div>

        {/* 2. CURRENT ACTION CARD */}
        <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-3.5 space-y-1">
          <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider font-mono block">
            CURRENT ACTION
          </span>
          <p className="text-xs font-bold text-cyan-300 truncate">
            {activity.status || 'No active investigation'}
          </p>
        </div>

        {/* 3. THREE STAT CARDS (Sources, Data Items, Files) */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-3 text-center">
            <p className="text-lg font-extrabold font-mono text-slate-100">
              {activity.sourcesCount}
            </p>
            <span className="text-[10px] font-medium text-slate-400 block mt-0.5">
              Sources
            </span>
          </div>

          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-3 text-center">
            <p className="text-lg font-extrabold font-mono text-slate-100">
              {activity.dataPointsCount}
            </p>
            <span className="text-[10px] font-medium text-slate-400 block mt-0.5">
              Data Items
            </span>
          </div>

          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-3 text-center">
            <p className="text-lg font-extrabold font-mono text-slate-100">
              {activity.filesCount}
            </p>
            <span className="text-[10px] font-medium text-slate-400 block mt-0.5">
              Files
            </span>
          </div>
        </div>

        {/* 4. ACCORDION 1: ACTIVITY TIMELINE */}
        <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/50">
          <button
            onClick={() => setIsActivityExpanded(!isActivityExpanded)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-mono text-slate-300 hover:text-white transition bg-slate-900/80"
          >
            <span className="flex items-center space-x-2">
              {isActivityExpanded ? (
                <ChevronDown className="w-4 h-4 text-cyan-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
              <span className="uppercase tracking-wider">ACTIVITY</span>
            </span>
            <span className="text-[10px] text-slate-500 font-normal">
              {activity.logs.length} events
            </span>
          </button>

          {isActivityExpanded && (
            <div className="p-3 border-t border-slate-800/80 space-y-3 font-mono text-xs">
              {activity.logs.length === 0 ? (
                <p className="py-1 text-[11px] text-slate-500">No activity recorded yet.</p>
              ) : (
                activity.logs.slice(-6).map((log) => (
                  <div key={log.id} className="flex items-start space-x-2 text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-slate-500 text-[10px]">{log.timestamp}</span>
                        <span className="font-bold text-slate-200 uppercase">{log.type}</span>
                      </div>
                      <p className="text-slate-300 font-sans text-[11px] leading-snug">{log.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* 5. ACCORDION 2: ABILITIES */}
        <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/50">
          <button
            onClick={() => setIsAbilitiesExpanded(!isAbilitiesExpanded)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-mono text-slate-300 hover:text-white transition bg-slate-900/80"
          >
            <span className="flex items-center space-x-2">
              {isAbilitiesExpanded ? (
                <ChevronDown className="w-4 h-4 text-cyan-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
              <span className="uppercase tracking-wider">ABILITIES</span>
            </span>
          </button>

          {isAbilitiesExpanded && (
            <div className="p-3 border-t border-slate-800/80 space-y-1.5">
              {abilities.map((ab) => {
                const Icon = ab.icon;
                const isActive = activity.activeAbility === ab.key;
                return (
                  <div
                    key={ab.key}
                    onClick={() => onSelectAbility(ab.key)}
                    className={`p-2 rounded-xl border text-xs cursor-pointer transition flex items-center justify-between ${
                      isActive
                        ? 'bg-cyan-950 border-cyan-500 text-cyan-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center space-x-2">
                      <Icon className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="font-bold font-mono text-[11px]">{ab.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-500">{ab.desc.split(',')[0]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 6. ACCORDION 3: PERMISSIONS */}
        <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/50">
          <button
            onClick={() => setIsPermissionsExpanded(!isPermissionsExpanded)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-mono text-slate-300 hover:text-white transition bg-slate-900/80"
          >
            <span className="flex items-center space-x-2">
              {isPermissionsExpanded ? (
                <ChevronDown className="w-4 h-4 text-cyan-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
              <span className="uppercase tracking-wider">PERMISSIONS</span>
            </span>
          </button>

          {isPermissionsExpanded && (
            <div className="p-3 border-t border-slate-800/80 space-y-1.5 text-xs font-mono">
              <div className="flex items-center justify-between text-emerald-400">
                <span>Navigate & Read</span>
                <span>✓ Allowed</span>
              </div>
              <div className="flex items-center justify-between text-emerald-400">
                <span>Extract Data</span>
                <span>✓ Allowed</span>
              </div>
              <div className="flex items-center justify-between text-amber-400">
                <span>Submit Forms</span>
                <span>Requires Approval</span>
              </div>
              <button
                onClick={onOpenPermissions}
                className="w-full mt-2 text-center text-[10px] text-cyan-400 hover:underline"
              >
                Manage Guardrails
              </button>
            </div>
          )}
        </div>

        {/* 7. ACCORDION 4: MEMORY */}
        <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/50">
          <button
            onClick={() => setIsMemoryExpanded(!isMemoryExpanded)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-mono text-slate-300 hover:text-white transition bg-slate-900/80"
          >
            <span className="flex items-center space-x-2">
              {isMemoryExpanded ? (
                <ChevronDown className="w-4 h-4 text-cyan-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
              <span className="uppercase tracking-wider">MEMORY</span>
            </span>
          </button>

          {isMemoryExpanded && (
            <div className="p-3 border-t border-slate-800/80 text-xs font-mono text-slate-400">
              <p className="text-[11px] leading-relaxed">
                Persistent Memory initialized. Saved 3 domains, 86 entity records, 14 source citations.
              </p>
            </div>
          )}
        </div>
      </div>}

      {/* Bottom Pause / Step Action Bar */}
      {!isCollapsed && <div className="p-4 bg-slate-950 border-t border-slate-800/80 shrink-0 space-y-2">
        <button
          onClick={onToggleAutoRun}
          className={`w-full py-2.5 rounded-2xl text-xs font-bold transition flex items-center justify-center space-x-2 border shadow-lg ${
            activity.isAutoRunning
              ? 'bg-red-950/80 hover:bg-red-900 border-red-500/80 text-red-200'
              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400'
          }`}
        >
          {activity.isAutoRunning ? (
            <>
              <Pause className="w-4 h-4 text-red-300" />
              <span>Pause Agent</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 text-slate-950 fill-current" />
              <span>Resume Autonomous Agent</span>
            </>
          )}
        </button>
      </div>}
    </div>
  );
};
