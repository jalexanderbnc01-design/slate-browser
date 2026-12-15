import React, { useState } from 'react';
import { Activity, Bot, CheckCircle2, Code2, Database, Download, Gauge, Globe, Layers3, LockKeyhole, Network, Play, Search, Settings2, Sparkles, Table2, TestTube2, Wand2, XCircle } from 'lucide-react';
import type { AgentMode, AiCursorState, BrowserTab, CursorPosition, PageElement } from '../types';
import { LiveBrowserSurface } from './LiveBrowserSurface';
import { ResizeHandle } from './ResizeHandle';
import type { BrowserConnection, BrowserDiagnostics, OsirisBrowserClient } from '../services/browserSession';

export type WebsiteViewMode = 'website' | 'testing' | 'inspector' | 'data' | 'automation' | 'research';

interface ViewModeWorkspaceProps {
  mode: WebsiteViewMode;
  activeTab?: BrowserTab;
  auditedElements: PageElement[];
  activeActionTargetId?: number;
  activeActionText?: string;
  showElementOverlay: boolean;
  browserConnection: BrowserConnection;
  browserDiagnostics?: BrowserDiagnostics;
  browserClient: OsirisBrowserClient;
  agentMode: AgentMode;
  isAgentRunning: boolean;
  onRunAgent: () => void;
  onExtractSimilar: (element: PageElement) => void;
  onElementClick: (element: PageElement) => void;
  cursorPosition: CursorPosition;
  cursorState: AiCursorState;
  cursorVisible: boolean;
  cursorClicking: boolean;
  showCursorTarget: boolean;
  showCursorLabels: boolean;
  workspacePanelCollapsed?: boolean;
  workspacePanelWidth?: number;
  onToggleWorkspacePanel?: () => void;
  onResizeWorkspacePanel?: (width: number) => void;
  onResetWorkspacePanel?: () => void;
}

const modeMeta: Record<WebsiteViewMode, { label: string; description: string; icon: React.ElementType }> = {
  website: { label: 'WEBSITE', description: 'Normal browsing surface', icon: Globe },
  testing: { label: 'TESTING', description: 'Diagnostics and viewport tools', icon: TestTube2 },
  inspector: { label: 'INSPECTOR', description: 'DOM and accessibility inspection', icon: Code2 },
  data: { label: 'DATA', description: 'Structured extraction workspace', icon: Database },
  automation: { label: 'AUTOMATION', description: 'Existing agent automation controls', icon: Wand2 },
  research: { label: 'RESEARCH', description: 'Slate AI research workspace', icon: Sparkles },
};

const StatusPill: React.FC<{ ok: boolean; children: React.ReactNode }> = ({ ok, children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-bold ${ok ? 'border-emerald-500/40 bg-emerald-950/70 text-emerald-300' : 'border-amber-500/40 bg-amber-950/50 text-amber-300'}`}>
    {ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
    {children}
  </span>
);

const InspectorTree: React.FC<{ node: any; depth?: number }> = ({ node, depth = 0 }) => {
  if (!node || depth > 7) return null;
  const children = Array.isArray(node.children) ? node.children : [];
  return (
    <div className="space-y-1" style={{ marginLeft: depth * 10 }}>
      <div className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300">
        <span className="text-cyan-300">&lt;{node.tag || 'node'}&gt;</span>
        {node.id && <span className="ml-2 text-amber-300">#{node.id}</span>}
        {node.role && <span className="ml-2 text-purple-300">role={node.role}</span>}
        {node.label && <span className="ml-2 text-slate-500">{node.label}</span>}
      </div>
      {children.map((child: any, index: number) => <InspectorTree key={`${depth}-${index}`} node={child} depth={depth + 1} />)}
    </div>
  );
};

const LivePane: React.FC<ViewModeWorkspaceProps> = ({ activeTab, auditedElements, activeActionTargetId, activeActionText, showElementOverlay, browserConnection, browserClient, cursorPosition, cursorState, cursorVisible, cursorClicking, showCursorTarget, showCursorLabels }) => (
  <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
    <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2 text-[10px] font-mono">
        <Globe className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <span className="truncate font-bold text-slate-200">{activeTab?.title || 'Live website'}</span>
        <span className="hidden truncate text-cyan-400/70 md:inline">{activeTab?.url}</span>
      </div>
      <StatusPill ok={browserConnection === 'live'}>{browserConnection === 'live' ? 'CHROMIUM LIVE' : browserConnection.toUpperCase()}</StatusPill>
    </div>
    <LiveBrowserSurface
      client={browserClient}
      connection={browserConnection}
      elements={auditedElements}
      showElementOverlay={showElementOverlay}
      activeTargetId={activeActionTargetId}
      activeActionText={activeActionText}
      cursorPosition={cursorPosition}
      cursorState={cursorState}
      cursorVisible={cursorVisible}
      cursorClicking={cursorClicking}
      showCursorTarget={showCursorTarget}
      showCursorLabels={showCursorLabels}
    />
  </section>
);

export const ViewModeWorkspace: React.FC<ViewModeWorkspaceProps> = (props) => {
  const { mode, activeTab, auditedElements, agentMode, isAgentRunning, onRunAgent, onExtractSimilar, onElementClick } = props;
  const [device, setDevice] = useState('DESKTOP');
  const [width, setWidth] = useState(1440);
  const [height, setHeight] = useState(900);
  const [inspectorTab, setInspectorTab] = useState<'elements' | 'dom'>('elements');
  const [filter, setFilter] = useState('');
  const visibleElements = auditedElements.filter((element) => `${element.tag} ${element.label} ${element.selector}`.toLowerCase().includes(filter.toLowerCase()));
  const MetaIcon = modeMeta[mode].icon;
  const workspacePanelWidth = props.workspacePanelWidth || 320;
  const workspacePanelCollapsed = props.workspacePanelCollapsed || false;
  const diagnosticsUnavailable = props.browserConnection === 'live' && !props.browserDiagnostics;

  const applyDevice = (name: string) => {
    const sizes: Record<string, [number, number]> = {
      DESKTOP: [1440, 900], LAPTOP: [1280, 800], TABLET: [834, 1112], MOBILE: [390, 844],
    };
    const [nextWidth, nextHeight] = sizes[name];
    setDevice(name);
    setWidth(nextWidth);
    setHeight(nextHeight);
    props.browserClient.setViewport(nextWidth, nextHeight);
  };

  const rightPanel = mode === 'testing' ? (
    <div className="flex h-full flex-col gap-3 overflow-auto p-3">
      <div className="flex items-center gap-2 text-xs font-bold text-cyan-300"><TestTube2 className="h-4 w-4" /> TESTING TOOLS</div>
      <div className="grid grid-cols-2 gap-1.5">{['DESKTOP', 'LAPTOP', 'TABLET', 'MOBILE'].map((name) => <button key={name} onClick={() => applyDevice(name)} className={`rounded border px-2 py-2 text-[9px] font-bold ${device === name ? 'border-cyan-400 bg-cyan-950 text-cyan-200' : 'border-slate-800 bg-slate-950 text-slate-400'}`}>{name}</button>)}</div>
      <div className="grid grid-cols-2 gap-2"><label className="text-[9px] text-slate-500">WIDTH<input type="number" value={width} onChange={(e) => setWidth(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-200" /></label><label className="text-[9px] text-slate-500">HEIGHT<input type="number" value={height} onChange={(e) => setHeight(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-200" /></label></div>
      <button onClick={() => props.browserClient.setViewport(width, height)} className="rounded border border-cyan-500/50 bg-cyan-950 px-2 py-2 text-[10px] font-bold text-cyan-200">APPLY VIEWPORT</button>
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-2"><div className="flex items-center justify-between text-[9px] font-bold tracking-widest text-slate-500"><span>LIVE DIAGNOSTICS</span>{diagnosticsUnavailable && <span className="text-amber-300">NOT REPORTED</span>}</div><div className="flex justify-between text-[10px]"><span>Engine</span><StatusPill ok={props.browserConnection === 'live'}>{props.browserDiagnostics?.engine || (diagnosticsUnavailable ? 'CONNECTED · NO SNAPSHOT' : 'WAITING')}</StatusPill></div><div className="flex justify-between text-[10px]"><span>Rendering</span><span className="text-right text-[9px] text-slate-400">{props.browserDiagnostics?.rendering || (diagnosticsUnavailable ? 'NOT REPORTED' : 'WAITING')}</span></div><div className="flex justify-between text-[10px]"><span>JavaScript console</span><StatusPill ok={!props.browserDiagnostics?.consoleErrors}>{props.browserDiagnostics ? `${props.browserDiagnostics.consoleErrors} ERRORS` : (diagnosticsUnavailable ? 'NOT REPORTED' : 'WAITING')}</StatusPill></div><div className="flex justify-between text-[10px]"><span>Network requests</span><StatusPill ok={!props.browserDiagnostics?.networkErrors}>{props.browserDiagnostics ? `${props.browserDiagnostics.networkErrors} FAILED` : (diagnosticsUnavailable ? 'NOT REPORTED' : 'WAITING')}</StatusPill></div><div className="flex justify-between text-[10px]"><span>HTTP status</span><span className="text-slate-300">{props.browserDiagnostics?.lastHttpStatus || (diagnosticsUnavailable ? 'NOT REPORTED' : 'N/A')}</span></div>{props.browserDiagnostics?.errors.map((error) => <div key={`${error.type}-${error.detail}`} className="rounded border border-amber-500/30 bg-amber-950/20 p-2 text-[9px] text-amber-200"><div className="font-bold">{error.type}</div><div>{error.detail}</div><div className="mt-1 text-amber-300/80">{error.resolution}</div></div>)}</div>
      <div className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-[10px] text-slate-400"><div className="mb-1 flex items-center gap-1 text-slate-300"><Activity className="h-3 w-3 text-cyan-400" /> TEST HISTORY</div>No test executions recorded. Results are never simulated.</div>
    </div>
  ) : mode === 'inspector' ? (
    <div className="flex h-full min-h-0 flex-col overflow-hidden p-3">
      <div className="mb-2 flex items-center justify-between"><div className="flex items-center gap-2 text-xs font-bold text-cyan-300"><Code2 className="h-4 w-4" /> INSPECTOR</div><div className="flex gap-1"><button onClick={() => setInspectorTab('elements')} className={`rounded px-2 py-1 text-[9px] ${inspectorTab === 'elements' ? 'bg-cyan-950 text-cyan-200' : 'text-slate-500'}`}>ELEMENTS</button><button onClick={() => setInspectorTab('dom')} className={`rounded px-2 py-1 text-[9px] ${inspectorTab === 'dom' ? 'bg-cyan-950 text-cyan-200' : 'text-slate-500'}`}>DOM TREE</button></div></div>
      {inspectorTab === 'elements' ? <div className="min-h-0 flex-1 space-y-1 overflow-auto">{visibleElements.map((element) => <div key={element.id} className="rounded border border-slate-800 bg-slate-950 p-2 hover:border-cyan-500/60"><button onClick={() => onElementClick(element)} className="w-full text-left"><div className="flex justify-between text-[9px] text-cyan-300"><span>#{element.id} &lt;{element.tag}&gt;</span><span>{element.bounding ? `${Math.round(element.bounding.width)}x${Math.round(element.bounding.height)}` : 'SIZE N/A'}</span></div><div className="mt-1 truncate text-[10px] text-slate-200">{element.label || element.selector}</div><div className="truncate text-[9px] text-slate-500">{element.selector}</div></button><div className="mt-1 flex gap-1"><button onClick={() => void navigator.clipboard?.writeText(element.selector)} className="rounded border border-cyan-500/30 px-1.5 py-1 text-[8px] text-cyan-300">COPY SELECTOR</button><span className="rounded border border-slate-800 px-1.5 py-1 text-[8px] text-slate-600">HTML UNAVAILABLE</span></div></div>)}</div> : <div className="min-h-0 flex-1 overflow-auto">{activeTab?.domTree ? <InspectorTree node={activeTab.domTree} /> : <div className="rounded border border-amber-500/30 bg-amber-950/30 p-2 text-[10px] text-amber-200">DOM tree is unavailable from the current observation. Page Elements remains available.</div>}</div>}
    </div>
  ) : mode === 'data' ? (
    <div className="flex h-full min-h-0 flex-col overflow-hidden p-3"><div className="mb-2 flex items-center justify-between"><div className="flex items-center gap-2 text-xs font-bold text-cyan-300"><Database className="h-4 w-4" /> DATA PREVIEW</div><StatusPill ok={props.browserConnection === 'live'}>{auditedElements.length} LIVE FIELDS</StatusPill></div><textarea readOnly value={activeTab?.pageContentText || 'No page text is available from the current observation.'} className="mb-2 min-h-24 w-full resize-none rounded border border-slate-800 bg-slate-950 p-2 text-[10px] leading-relaxed text-slate-300" /><div className="min-h-0 flex-1 space-y-1 overflow-auto">{visibleElements.map((element) => <div key={element.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950 p-2"><div className="min-w-0"><div className="truncate text-[10px] font-semibold text-slate-200">{element.label || element.tag}</div><div className="truncate text-[9px] text-slate-500">{element.selector}</div></div><button onClick={() => onExtractSimilar(element)} className="shrink-0 rounded border border-cyan-500/40 px-2 py-1 text-[9px] text-cyan-300">EXTRACT</button></div>)}</div><div className="mt-2 rounded border border-slate-800 bg-slate-950 p-2 text-[9px] text-slate-500">Saved records and CSV/JSON export remain in the existing Data drawer; this preview does not create a second dataset.</div></div>
  ) : mode === 'automation' ? (
    <div className="flex h-full flex-col gap-3 overflow-auto p-3"><div className="flex items-center gap-2 text-xs font-bold text-cyan-300"><Wand2 className="h-4 w-4" /> AUTOMATION WORKFLOW</div><div className="rounded border border-slate-800 bg-slate-950 p-2 text-[10px] text-slate-400"><div className="mb-2 flex items-center justify-between"><span>Existing agent decision engine</span><StatusPill ok={props.browserConnection === 'live'}>{props.browserConnection === 'live' ? 'CONNECTED' : 'WAITING'}</StatusPill></div><p>Automation uses the existing Slate Browser Bridge and permissions. A separate action recorder is not configured.</p></div><button disabled={isAgentRunning} onClick={onRunAgent} className="flex items-center justify-center gap-2 rounded border border-cyan-500/50 bg-cyan-950 px-2 py-2 text-[10px] font-bold text-cyan-200 disabled:opacity-50"><Play className="h-3 w-3" /> {isAgentRunning ? 'AGENT RUNNING' : 'RUN EXISTING AGENT STEP'}</button><div className="rounded border border-amber-500/30 bg-amber-950/20 p-2 text-[10px] text-amber-200">Record actions, saved workflow playback, and step timelines are NOT CONFIGURED in this module.</div><div className="text-[9px] text-slate-500">Agent mode: {agentMode.toUpperCase()}</div></div>
  ) : (
    <div className="flex h-full flex-col gap-3 overflow-auto p-3"><div className="flex items-center gap-2 text-xs font-bold text-cyan-300"><Sparkles className="h-4 w-4" /> SLATE AI RESEARCH</div><div className="rounded border border-slate-800 bg-slate-950 p-3"><div className="mb-2 text-[9px] font-bold tracking-widest text-slate-500">CURRENT SOURCE</div><div className="truncate text-[11px] text-slate-200">{activeTab?.title || 'Untitled page'}</div><div className="truncate text-[9px] text-cyan-400">{activeTab?.url || 'URL unavailable'}</div><div className="mt-2 text-[9px] text-slate-500">Facts remain sourced from the live page observation. AI interpretation is kept in the existing Agent activity stream.</div></div><button disabled={isAgentRunning} onClick={onRunAgent} className="flex items-center justify-center gap-2 rounded border border-cyan-500/50 bg-cyan-950 px-2 py-2 text-[10px] font-bold text-cyan-200 disabled:opacity-50"><Bot className="h-3 w-3" /> {isAgentRunning ? 'RESEARCHING' : 'ASK SLATE AI TO ANALYZE'}</button><div className="rounded border border-slate-800 bg-slate-950 p-2 text-[10px] text-slate-400"><div className="mb-1 flex items-center gap-1 text-slate-300"><Search className="h-3 w-3 text-cyan-400" /> SOURCE TRACKING</div><div>1 current URL · timestamped by existing activity logs</div><div className="mt-1">Compare sources and Slate Notes saving require their existing surfaces.</div></div></div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-slate-950 p-2">
      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2"><div className="flex items-center gap-2"><MetaIcon className="h-4 w-4 text-cyan-400" /><div><div className="text-[11px] font-bold tracking-widest text-slate-200">{modeMeta[mode].label}</div><div className="text-[9px] text-slate-500">{modeMeta[mode].description}</div></div></div><div className="text-[9px] font-mono text-slate-500">SHARED SESSION · {activeTab?.url || 'NO URL'}</div></div>
      <div className="flex min-h-0 flex-1 gap-2"><LivePane {...props} /><div className="hidden min-h-0 shrink-0 md:flex" style={{ width: workspacePanelCollapsed ? 40 : workspacePanelWidth }}><ResizeHandle direction="horizontal" value={workspacePanelWidth} min={240} max={520} onResize={(width) => props.onResizeWorkspacePanel?.(width)} onReset={() => props.onResetWorkspacePanel?.()} label="Workspace panel splitter" /><aside className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">{workspacePanelCollapsed ? <button type="button" onClick={props.onToggleWorkspacePanel} title="Expand workspace panel" className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500 hover:text-cyan-300"><span className="[writing-mode:vertical-rl] text-[9px] font-bold tracking-widest">TOOLS</span><span className="text-xs">‹</span></button> : <div className="relative flex h-full min-w-0 flex-col"><button type="button" onClick={props.onToggleWorkspacePanel} title="Collapse workspace panel" className="absolute right-2 top-2 z-10 rounded border border-slate-700 bg-slate-950/80 px-1.5 py-1 text-[10px] text-slate-400 hover:text-cyan-300">›</button>{rightPanel}</div>}</aside></div></div>
      {(mode === 'testing' || mode === 'automation' || mode === 'research') && <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[9px] text-slate-500"><Activity className="h-3 w-3 text-cyan-400" /> Existing Slate services only · no simulated console, network, workflow, or research results.</div>}
    </div>
  );
};
