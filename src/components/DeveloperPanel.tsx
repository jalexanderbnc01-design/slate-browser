import React, { useState } from 'react';
import {
  X,
  Search,
  Copy,
  Download,
  Camera,
  ExternalLink,
  AlertTriangle,
  Check,
  Crosshair,
  Plus,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ActionTraceEntry,
  AgentLogEntry,
  BrowserTab,
  ContextMenuInspection,
  DownloadArtifact,
  ExtractedRecord,
  PageElement,
} from '../types';
import {
  getOsirisApiBase,
  type BrowserConnection,
  type BrowserDiagnostics,
  type RenderingDiagnostics,
  type RenderingPreset,
  type RenderingSettings,
} from '../services/browserSession';

export type DeveloperTabId =
  | 'elements'
  | 'console'
  | 'network'
  | 'rendering'
  | 'screenshots'
  | 'data'
  | 'sources'
  | 'files'
  | 'activity'
  | 'trace';

interface DeveloperPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeTabId: DeveloperTabId;
  onTabChange: (tab: DeveloperTabId) => void;
  browserTab: BrowserTab;
  auditedElements: PageElement[];
  browserConnection: BrowserConnection;
  browserDiagnostics?: BrowserDiagnostics;
  renderingSettings?: RenderingSettings | null;
  renderingDiagnostics?: RenderingDiagnostics | null;
  onUpdateRenderingSettings?: (settings: Partial<RenderingSettings>) => void;
  extractedRecords: ExtractedRecord[];
  logs: AgentLogEntry[];
  traces?: ActionTraceEntry[];
  downloads?: DownloadArtifact[];
  activeSchemaName?: string;
  showElementOverlay: boolean;
  onToggleElementOverlay: () => void;
  onElementClick: (element: PageElement) => void;
  onExtractSimilar: (element: PageElement) => void;
  onDeleteRecord: (id: string) => void;
  onAddRecord: (record: Omit<ExtractedRecord, 'id' | 'extractedAt'>) => void;
  onNavigateUrl: (url: string) => void;
  onCaptureScreenshot: () => void;
  onOpenSchemaModal: () => void;
  onOpenCodeModal: () => void;
  inspectedElement?: ContextMenuInspection['element'] | null;
  onClearInspectedElement?: () => void;
}

export const DeveloperPanel: React.FC<DeveloperPanelProps> = ({
  isOpen,
  onClose,
  activeTabId,
  onTabChange,
  browserTab,
  auditedElements,
  browserConnection,
  browserDiagnostics,
  renderingSettings,
  renderingDiagnostics,
  onUpdateRenderingSettings,
  extractedRecords,
  logs,
  traces = [],
  downloads = [],
  activeSchemaName = 'Extracted Dataset',
  showElementOverlay,
  onToggleElementOverlay,
  onElementClick,
  onExtractSimilar,
  onDeleteRecord,
  onAddRecord,
  onNavigateUrl,
  onCaptureScreenshot,
  onOpenSchemaModal,
  onOpenCodeModal,
  inspectedElement = null,
  onClearInspectedElement,
}) => {
  const [elementFilter, setElementFilter] = useState('');
  const [dataFilter, setDataFilter] = useState('');
  const [copiedSelector, setCopiedSelector] = useState<string | null>(null);
  const [screenshotNonce, setScreenshotNonce] = useState(() => Date.now());
  const [showAddRow, setShowAddRow] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualCategory, setManualCategory] = useState('Research');
  const [manualNote, setManualNote] = useState('');

  if (!isOpen) return null;

  const allFiles = downloads.length > 0 ? downloads : browserTab.downloadableFiles || [];

  const tabs: Array<{ id: DeveloperTabId; label: string; count?: number }> = [
    { id: 'elements', label: 'Page Elements', count: auditedElements.length },
    { id: 'console', label: 'Console', count: browserDiagnostics?.consoleErrors ?? 0 },
    { id: 'network', label: 'Network', count: browserDiagnostics?.networkErrors ?? 0 },
    { id: 'rendering', label: 'Rendering Diagnostics' },
    { id: 'screenshots', label: 'Screenshots' },
    { id: 'data', label: 'Data', count: extractedRecords.length },
    { id: 'sources', label: 'Sources' },
    { id: 'files', label: 'Files', count: allFiles.length },
    { id: 'activity', label: 'Activity', count: logs.length },
    { id: 'trace', label: 'AI Execution Trace', count: traces.length },
  ];

  const filteredElements = auditedElements.filter((el) =>
    `${el.tag} ${el.label} ${el.selector}`
      .toLowerCase()
      .includes(elementFilter.toLowerCase())
  );

  const filteredRecords = extractedRecords.filter((rec) =>
    JSON.stringify(rec).toLowerCase().includes(dataFilter.toLowerCase())
  );

  const sourceRecords = Array.from(
    new Map<string, ExtractedRecord>(
      extractedRecords
        .filter((r) => r.sourceUrl)
        .map((r) => [r.sourceUrl, r])
    ).values()
  );

  const copyText = (text: string, id: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedSelector(id);
    window.setTimeout(() => setCopiedSelector(null), 1500);
  };

  const exportToCSV = () => {
    if (extractedRecords.length === 0) return;
    const keys = Array.from(
      new Set<string>(extractedRecords.flatMap((r) => Object.keys(r.data || {})))
    );
    const headers = ['Title', 'Category', 'Source URL', 'Extracted At', ...keys];
    const rows = [
      headers.join(','),
      ...extractedRecords.map((r) =>
        [
          `"${String(r.title || '').replace(/"/g, '""')}"`,
          `"${String(r.category || '').replace(/"/g, '""')}"`,
          `"${String(r.sourceUrl || '').replace(/"/g, '""')}"`,
          `"${String(r.extractedAt || '').replace(/"/g, '""')}"`,
          ...keys.map((k) => `"${String(r.data?.[k] ?? '').replace(/"/g, '""')}"`),
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slate_dataset_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportToJSON = () => {
    if (extractedRecords.length === 0) return;
    const blob = new Blob([JSON.stringify(extractedRecords, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slate_dataset_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const playwrightTrace = logs
    .filter((l) => l.action)
    .map((l) => {
      const act = l.action!;
      if (act.type === 'goto') return `await page.goto(${JSON.stringify(act.url)});`;
      if (act.type === 'click')
        return `await page.locator(${JSON.stringify(act.selector || '')}).click();`;
      if (act.type === 'type')
        return `await page.locator(${JSON.stringify(act.selector || '')}).fill(${JSON.stringify(act.text || '')});`;
      if (act.type === 'scroll')
        return `await page.mouse.wheel(0, ${act.amount || 300});`;
      if (act.type === 'back') return `await page.goBack();`;
      if (act.type === 'forward') return `await page.goForward();`;
      return `// ${act.type}: ${l.message}`;
    })
    .join('\n');

  const screenshotUrl = browserTab?.id
    ? `${getOsirisApiBase()}/api/browser/tabs/${encodeURIComponent(
        browserTab.id
      )}/screenshot.png?t=${screenshotNonce}`
    : '';

  return (
    <section
      aria-label="Developer Tools"
      className="h-full w-full flex flex-col bg-[#222427] border-t border-white/[0.09] text-[#ECEDEF] select-none overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="h-[38px] px-2 border-b border-white/[0.09] flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-0.5">
          {tabs.map((tab) => {
            const active = activeTabId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-2.5 py-1 rounded-[6px] text-[12.5px] font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#303236] text-[#FF8A24]'
                    : 'text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close Developer Panel"
          aria-label="Close Developer Panel"
          className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3 bg-[#17191C] slate-scrollbar">
        {activeTabId === 'elements' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus-within:border-[#FF8A24] flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#96999F]" />
                <input
                  type="text"
                  value={elementFilter}
                  onChange={(e) => setElementFilter(e.target.value)}
                  placeholder="Filter elements by tag, label, or selector..."
                  className="w-full bg-transparent text-[12.5px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={onToggleElementOverlay}
                className={`h-8 px-3 rounded-[7px] border text-[12.5px] flex items-center gap-1.5 transition-colors ${
                  showElementOverlay
                    ? 'bg-[#303236] border-[#FF8A24]/60 text-[#FF8A24]'
                    : 'bg-[#222427] border-white/[0.09] text-[#ECEDEF] hover:bg-[#35383C]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{showElementOverlay ? 'Hide page tags' : 'Highlight tags on page'}</span>
              </button>
            </div>

            {inspectedElement && (
              <div className="rounded-[9px] border border-[#FF8A24]/45 bg-[#222427] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Crosshair className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" />
                    <span className="font-mono text-[12px] font-semibold text-[#FF8A24]">
                      &lt;{inspectedElement.tag}&gt;
                    </span>
                    <span className="text-[12.5px] font-medium text-[#ECEDEF] truncate">
                      {inspectedElement.label || inspectedElement.selector}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {inspectedElement.bounding && (
                      <span className="font-mono text-[11px] text-[#96999F] tabular-nums">
                        {inspectedElement.bounding.width}×{inspectedElement.bounding.height} @ ({inspectedElement.bounding.x}, {inspectedElement.bounding.y})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText(inspectedElement.selector, 'inspected-sel')}
                      className="px-2 py-0.5 rounded-[5px] bg-[#17191C] hover:bg-[#35383C] text-[11px] text-[#ECEDEF] flex items-center gap-1"
                    >
                      {copiedSelector === 'inspected-sel' ? <Check className="w-3 h-3 text-[#FF8A24]" /> : <Copy className="w-3 h-3" />}
                      <span>Copy selector</span>
                    </button>
                    {onClearInspectedElement && (
                      <button
                        type="button"
                        onClick={onClearInspectedElement}
                        aria-label="Clear inspected element"
                        className="p-1 rounded-[5px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="font-mono text-[11.5px] text-[#96999F] break-all">
                  {inspectedElement.selector}
                </div>
                {inspectedElement.attributes && Object.keys(inspectedElement.attributes).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/[0.06]">
                    {Object.entries(inspectedElement.attributes).map(([k, v]) => (
                      <span
                        key={k}
                        className="px-1.5 py-0.5 rounded-[4px] bg-[#17191C] border border-white/[0.07] font-mono text-[10.5px] text-[#96999F] max-w-xs truncate"
                      >
                        <span className="text-[#ECEDEF]">{k}</span>=&quot;{v}&quot;
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {filteredElements.length === 0 ? (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-6 text-center text-[13px] text-[#96999F]">
                No page elements detected on the current tab.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {filteredElements.map((el) => (
                  <div
                    key={`${el.id}-${el.selector}`}
                    className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-2.5 flex flex-col justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onElementClick(el)}
                      className="text-left space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-mono text-[#FF8A24] font-medium">
                          #{el.id} &lt;{el.tag}&gt;
                        </span>
                        {el.isBroken ? (
                          <span className="text-rose-400">404 broken link</span>
                        ) : (
                          <span className="font-mono text-[#96999F] tabular-nums">
                            {el.bounding
                              ? `${Math.round(el.bounding.width)}×${Math.round(
                                  el.bounding.height
                                )}`
                              : ''}
                          </span>
                        )}
                      </div>
                      <div className="text-[13px] text-[#ECEDEF] truncate">
                        {el.label || el.selector}
                      </div>
                      <div className="font-mono text-[11.5px] text-[#96999F] truncate">
                        {el.selector}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => copyText(el.selector, `sel-${el.id}`)}
                        className="px-2 py-1 rounded-[5px] bg-[#17191C] hover:bg-[#35383C] text-[11.5px] text-[#96999F] hover:text-[#ECEDEF] flex items-center gap-1"
                      >
                        {copiedSelector === `sel-${el.id}` ? (
                          <Check className="w-3 h-3 text-[#FF8A24]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copy selector</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExtractSimilar(el)}
                        className="px-2 py-1 rounded-[5px] bg-[#17191C] hover:bg-[#35383C] text-[11.5px] text-[#96999F] hover:text-[#ECEDEF]"
                      >
                        Extract similar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTabId === 'console' && (
          <div className="space-y-3">
            <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <div>
                <span className="text-[#96999F]">Engine: </span>
                <span className="text-[#ECEDEF]">
                  {browserDiagnostics?.engine || 'Waiting for runtime diagnostics'}
                </span>
              </div>
              <div className="font-mono tabular-nums">
                <span className="text-[#96999F]">Console errors: </span>
                <span className="text-[#ECEDEF]">
                  {browserDiagnostics?.consoleErrors ?? 0}
                </span>
              </div>
            </div>

            {browserDiagnostics?.errors?.length ? (
              <div className="space-y-2">
                {browserDiagnostics.errors.map((err, idx) => (
                  <div
                    key={`${err.type}-${idx}`}
                    className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3 space-y-1 text-[12.5px]"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-[#FF8A24]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{err.type}</span>
                    </div>
                    <div className="text-[#ECEDEF]">{err.detail}</div>
                    <div className="text-[#96999F]">{err.resolution}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-4 text-[12.5px] text-[#96999F]">
                No console errors reported for this session. Live stdout/console line streaming is not attached to the current runtime.
              </div>
            )}
          </div>
        )}

        {activeTabId === 'network' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3">
                <div className="text-[11.5px] text-[#96999F]">Connection</div>
                <div className="text-[13.5px] font-medium text-[#ECEDEF] mt-0.5 capitalize">
                  {browserConnection}
                </div>
              </div>
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3">
                <div className="text-[11.5px] text-[#96999F]">Last HTTP status</div>
                <div className="font-mono text-[13.5px] font-medium text-[#ECEDEF] mt-0.5 tabular-nums">
                  {browserDiagnostics?.lastHttpStatus ?? 'N/A'}
                </div>
              </div>
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3">
                <div className="text-[11.5px] text-[#96999F]">Failed requests</div>
                <div className="font-mono text-[13.5px] font-medium text-[#ECEDEF] mt-0.5 tabular-nums">
                  {browserDiagnostics?.networkErrors ?? 0}
                </div>
              </div>
            </div>
            <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3 text-[12.5px] space-y-1">
              <div className="text-[#ECEDEF] font-medium">
                Active URL: {browserDiagnostics?.currentUrl || browserTab.url}
              </div>
              <div className="text-[#96999F]">
                Security: {browserDiagnostics?.security || 'Endpoint guard active'} · Cookies:{' '}
                {browserDiagnostics?.cookies || 'Managed by runtime'}
              </div>
            </div>
          </div>
        )}

        {activeTabId === 'rendering' && (
          <div className="space-y-4">
            {/* Presets and Controls Bar */}
            <div className="p-3.5 rounded-[10px] bg-[#17191C] border border-white/[0.09] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                <div>
                  <div className="text-[13px] font-semibold text-[#FF8A24] flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Chromium Screencast & Rendering Pipeline</span>
                  </div>
                  <p className="text-[11.5px] text-[#96999F] mt-0.5">
                    Hardware-accelerated CDP image capture with sub-pixel DPR synchronization and lossless stream support.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'high_quality', label: 'High Quality (92%)' },
                      { id: 'lossless', label: 'Lossless (PNG)' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'performance', label: 'Performance' },
                    ] as const
                  ).map((preset) => {
                    const active = (renderingSettings?.preset || 'high_quality') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateRenderingSettings?.({ preset: preset.id })}
                        className={`px-2.5 py-1 text-[11.5px] rounded-[6px] font-medium transition-colors ${
                          active
                            ? 'bg-[#FF8A24] text-[#111214] font-semibold shadow-sm'
                            : 'bg-[#222427] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Live Metric Gauges */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
                <div className="p-3 rounded-[8px] bg-[#222427]/70 border border-white/[0.06]">
                  <div className="text-[11px] font-medium text-[#96999F] flex items-center justify-between">
                    <span>Measured Frame Rate</span>
                  </div>
                  <div className="text-[20px] font-mono font-semibold text-[#ECEDEF] mt-1 tabular-nums">
                    {renderingDiagnostics?.measuredFps ?? 0} <span className="text-[12px] text-[#96999F] font-normal">FPS</span>
                  </div>
                  <div className="text-[11px] text-[#96999F] mt-0.5">
                    Configured Target: {renderingSettings?.targetFps ?? renderingDiagnostics?.targetFps ?? 30} FPS
                  </div>
                </div>

                <div className="p-3 rounded-[8px] bg-[#222427]/70 border border-white/[0.06]">
                  <div className="text-[11px] font-medium text-[#96999F] flex items-center justify-between">
                    <span>Frame Latency</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                      (renderingDiagnostics?.frameLatencyMs ?? 0) < 35
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-400'
                    }`}>
                      {(renderingDiagnostics?.frameLatencyMs ?? 0) < 35 ? 'Low' : 'Elevated'}
                    </span>
                  </div>
                  <div className="text-[20px] font-mono font-semibold text-[#ECEDEF] mt-1 tabular-nums">
                    {renderingDiagnostics?.frameLatencyMs ?? 0} <span className="text-[12px] text-[#96999F] font-normal">ms</span>
                  </div>
                  <div className="text-[11px] text-[#96999F] mt-0.5">
                    CDP capture to client paint
                  </div>
                </div>

                <div className="p-3 rounded-[8px] bg-[#222427]/70 border border-white/[0.06]">
                  <div className="text-[11px] font-medium text-[#96999F]">
                    Streaming Bandwidth
                  </div>
                  <div className="text-[20px] font-mono font-semibold text-[#ECEDEF] mt-1 tabular-nums">
                    {renderingDiagnostics?.bandwidthKbps ?? 0} <span className="text-[12px] text-[#96999F] font-normal">KB/s</span>
                  </div>
                  <div className="text-[11px] text-[#96999F] mt-0.5">
                    Avg Frame: {Math.round((renderingDiagnostics?.avgFrameSizeBytes ?? 0) / 1024)} KB
                  </div>
                </div>

                <div className="p-3 rounded-[8px] bg-[#222427]/70 border border-white/[0.06]">
                  <div className="text-[11px] font-medium text-[#96999F]">
                    Format & Dropped Frames
                  </div>
                  <div className="text-[20px] font-mono font-semibold text-[#ECEDEF] mt-1 uppercase">
                    {renderingDiagnostics?.format || renderingSettings?.format || 'JPEG'} <span className="text-[12px] text-[#96999F] font-normal">
                      {(renderingDiagnostics?.format || renderingSettings?.format) === 'png'
                        ? 'Lossless'
                        : `${renderingDiagnostics?.effectiveQuality ?? renderingDiagnostics?.quality ?? renderingSettings?.quality ?? 92}%`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#96999F] mt-0.5">
                    Target: {(renderingSettings?.format || 'jpeg') === 'png' ? 'PNG' : `${renderingSettings?.quality ?? 92}%`} · Dropped: {renderingDiagnostics?.droppedFramesCount ?? 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Comprehensive Specifications & Coordinate Fidelity Table */}
            <div className="p-3.5 rounded-[10px] bg-[#17191C] border border-white/[0.09] space-y-2.5">
              <div className="text-[12.5px] font-semibold text-[#ECEDEF] flex items-center justify-between">
                <span>Configured Targets vs. Measured Rendering Pipeline</span>
                <span className="text-[11px] font-mono text-[#96999F]">
                  {renderingSettings?.autoResolution !== false ? 'Auto Viewport Sync' : 'Manual Resolution'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-[12px] text-[#96999F]">
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Chromium Viewport (CSS Pixels):</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingDiagnostics?.viewportWidth ?? 0} × {renderingDiagnostics?.viewportHeight ?? 0} px
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Captured Frame Resolution:</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingDiagnostics?.frameWidth ?? 0} × {renderingDiagnostics?.frameHeight ?? 0} px
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Displayed Frame / Canvas Buffer:</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingDiagnostics?.displayWidth ?? 0}×{renderingDiagnostics?.displayHeight ?? 0} (Buf: {renderingDiagnostics?.canvasWidth ?? 0}×{renderingDiagnostics?.canvasHeight ?? 0})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Device Pixel Ratio (Target / Measured):</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {(renderingSettings?.dprScale ?? 0) === 0 ? 'Auto' : `${renderingSettings?.dprScale}×`} / {(renderingDiagnostics?.devicePixelRatio ?? 1).toFixed(1)}×
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Scaling Ratio:</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingDiagnostics?.scalingRatio ? `${renderingDiagnostics.scalingRatio}× (${renderingDiagnostics.scalingRatio === 1 ? '1:1 Native' : 'Proportional'})` : '1.000×'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Transport & Adaptation:</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingDiagnostics?.source === 'cdp' ? 'CDP Screencast' : 'Screenshot'} · {renderingSettings?.adaptiveQuality !== false ? 'Adaptive' : 'Fixed'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Total Frames Delivered:</span>
                  <span className="font-mono text-[#ECEDEF] tabular-nums">
                    {renderingDiagnostics?.totalFramesSent ?? 0} frames
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/[0.04]">
                  <span>Inactive Throttling:</span>
                  <span className="font-mono text-[#ECEDEF]">
                    {renderingSettings?.throttleInactive !== false ? 'Enabled (Auto-Pause)' : 'Disabled'}
                  </span>
                </div>
              </div>
            </div>

            {/* Desktop Native Rendering Architecture Note */}
            <div className="p-3 rounded-[9px] bg-[#17191C]/70 border border-white/[0.06] text-[12px] text-[#96999F] flex items-start gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#FF8A24] mt-1.5 shrink-0" />
              <div>
                <span className="text-[#ECEDEF] font-medium">Desktop Packaging Architecture:</span>
                {' '}When packaged as a standalone desktop binary via Electron, Slate leverages <code className="text-[#FF8A24] font-mono">WebContentsView</code> for zero-copy direct GPU rendering at full host monitor refresh rates, bypassing screencast compression while preserving the existing security sandbox and operator capabilities.
              </div>
            </div>
          </div>
        )}

        {activeTabId === 'screenshots' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[#96999F]">
                Live capture of the current browser viewport
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCaptureScreenshot();
                    setScreenshotNonce(Date.now());
                  }}
                  className="h-8 px-3 rounded-[7px] bg-[#FF8A24] text-[#111214] text-[12.5px] font-medium flex items-center gap-1.5 hover:opacity-90"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Capture screenshot</span>
                </button>
                {screenshotUrl && (
                  <a
                    href={screenshotUrl}
                    download={`slate_screenshot_${Date.now()}.png`}
                    className="h-8 px-3 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF] flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </a>
                )}
              </div>
            </div>

            {screenshotUrl ? (
              <div className="rounded-[10px] border border-white/[0.09] bg-[#222427] p-2 flex justify-center">
                <img
                  src={screenshotUrl}
                  alt="Captured page screenshot"
                  className="max-h-60 rounded-[6px] object-contain border border-white/[0.09]"
                />
              </div>
            ) : (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-6 text-center text-[13px] text-[#96999F]">
                No active tab screenshot available.
              </div>
            )}
          </div>
        )}

        {activeTabId === 'data' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus-within:border-[#FF8A24]">
                  <Search className="w-3.5 h-3.5 text-[#96999F]" />
                  <input
                    type="text"
                    value={dataFilter}
                    onChange={(e) => setDataFilter(e.target.value)}
                    placeholder="Filter dataset..."
                    className="w-40 bg-transparent text-[12.5px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
                  />
                </div>
                <span className="text-[12px] text-[#96999F] hidden sm:inline">
                  {activeSchemaName}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddRow((open) => !open)}
                  className="h-8 px-2.5 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add record</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSchemaModal}
                  className="h-8 px-2.5 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF] flex items-center gap-1"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Schema</span>
                </button>
                <button
                  type="button"
                  onClick={exportToCSV}
                  disabled={extractedRecords.length === 0}
                  className="h-8 px-2.5 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={exportToJSON}
                  disabled={extractedRecords.length === 0}
                  className="h-8 px-2.5 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF] disabled:opacity-40 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>

            {showAddRow && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!manualTitle.trim()) return;
                  onAddRecord({
                    title: manualTitle.trim(),
                    category: manualCategory.trim() || 'Note',
                    data: manualNote.trim() ? { notes: manualNote.trim() } : {},
                    sourceUrl: browserTab.url || 'about:blank',
                    tags: ['manual'],
                  });
                  setManualTitle('');
                  setManualNote('');
                  setShowAddRow(false);
                }}
                className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-2.5 flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Title"
                  required
                  className="h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12.5px] text-[#ECEDEF] flex-1 min-w-[140px]"
                />
                <input
                  type="text"
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  placeholder="Category"
                  className="h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12.5px] text-[#ECEDEF] w-32"
                />
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="Details"
                  className="h-8 px-2.5 rounded-[7px] bg-[#292B2F] border border-white/[0.09] focus:border-[#FF8A24] focus:outline-none text-[12.5px] text-[#ECEDEF] flex-1 min-w-[160px]"
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-[7px] bg-[#FF8A24] text-[#111214] text-[12.5px] font-medium hover:opacity-90"
                >
                  Save
                </button>
              </form>
            )}

            <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-white/[0.09] text-[#96999F]">
                    <th className="py-2 px-3 font-medium">Title</th>
                    <th className="py-2 px-3 font-medium">Category</th>
                    <th className="py-2 px-3 font-medium">Details</th>
                    <th className="py-2 px-3 font-medium">Source</th>
                    <th className="py-2 px-3 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 px-3 text-center text-[#96999F]"
                      >
                        No extracted records yet. Use Extract data in the AI Assistant to collect structured data from a webpage.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#35383C]/40">
                        <td className="py-2 px-3 font-medium text-[#ECEDEF]">
                          {rec.title}
                        </td>
                        <td className="py-2 px-3 text-[#96999F]">{rec.category}</td>
                        <td className="py-2 px-3 text-[#96999F] max-w-md truncate font-mono text-[12px]">
                          {JSON.stringify(rec.data)}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onNavigateUrl(rec.sourceUrl)}
                            className="inline-flex items-center gap-1 text-[#FF8A24] hover:underline"
                          >
                            <span className="max-w-[160px] truncate">
                              {rec.sourceUrl}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="p-1 text-[#96999F] hover:text-rose-400"
                            aria-label="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTabId === 'sources' && (
          <div className="space-y-2">
            {sourceRecords.length === 0 ? (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-6 text-center text-[13px] text-[#96999F]">
                No source URLs recorded yet.
              </div>
            ) : (
              sourceRecords.map((rec) => (
                <div
                  key={rec.sourceUrl}
                  className="rounded-[9px] border border-white/[0.09] bg-[#222427] px-3 py-2 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="text-[#ECEDEF] truncate">{rec.title}</div>
                    <div className="text-[12px] text-[#96999F] truncate">
                      {rec.sourceUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateUrl(rec.sourceUrl)}
                    className="px-2.5 py-1 rounded-[6px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#ECEDEF] shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {activeTabId === 'files' && (
          <div className="space-y-2">
            {allFiles.length === 0 ? (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-6 text-center text-[13px] text-[#96999F]">
                No downloaded files or workspace artifacts in this session.
              </div>
            ) : (
              allFiles.map((file, idx) => (
                <div
                  key={`${file.id || file.name}-${idx}`}
                  className="rounded-[9px] border border-white/[0.09] bg-[#222427] px-3 py-2 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="text-[#ECEDEF] truncate">{file.name}</div>
                    {file.sourcePageUrl && (
                      <div className="text-[11px] text-[#96999F] truncate">
                        {file.sourcePageUrl}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[12px] text-[#96999F] tabular-nums">
                      {file.type} · {file.size}
                    </span>
                    {file.fileRef && (
                      <a
                        href={`${getOsirisApiBase()}${file.fileRef}`}
                        download={file.name}
                        className="px-2 py-1 rounded-[6px] bg-[#17191C] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#FF8A24] flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save</span>
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTabId === 'activity' && (
          <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] divide-y divide-white/[0.06]">
            {logs.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#96999F]">
                No browser or AI activity recorded yet.
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="px-3 py-2 flex items-start justify-between gap-3 text-[12.5px]"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#FF8A24] capitalize mr-2">
                      {log.type}
                    </span>
                    <span className="text-[#ECEDEF]">{log.message}</span>
                  </div>
                  <span className="font-mono text-[11.5px] text-[#96999F] tabular-nums shrink-0">
                    {log.timestamp}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTabId === 'trace' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-[#96999F]">
                Verified browser execution trace ({traces.length} records)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText(playwrightTrace || '// No actions recorded', 'trace')}
                  className="h-8 px-2.5 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12px] text-[#ECEDEF] flex items-center gap-1"
                >
                  {copiedSelector === 'trace' ? (
                    <Check className="w-3.5 h-3.5 text-[#FF8A24]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy script</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCodeModal}
                  className="h-8 px-2.5 rounded-[7px] bg-[#FF8A24] text-[#111214] text-[12px] font-medium hover:opacity-90"
                >
                  Full script
                </button>
              </div>
            </div>

            {traces.length > 0 && (
              <div className="rounded-[9px] border border-white/[0.09] bg-[#222427] overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-white/[0.09] text-[#96999F]">
                      <th className="py-2 px-2.5 font-medium">Action</th>
                      <th className="py-2 px-2.5 font-medium">Target</th>
                      <th className="py-2 px-2.5 font-medium">Status</th>
                      <th className="py-2 px-2.5 font-medium">Verification</th>
                      <th className="py-2 px-2.5 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {traces.slice(0, 40).map((entry) => (
                      <tr key={entry.actionId} className="hover:bg-[#35383C]/30">
                        <td className="py-1.5 px-2.5 font-mono text-[#FF8A24] uppercase">
                          {entry.actionType}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#ECEDEF] max-w-[180px] truncate">
                          {entry.targetElement}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-[#96999F]">
                          {entry.executionStatus} · {entry.approvalStatus}
                        </td>
                        <td className={`py-1.5 px-2.5 font-mono ${
                          entry.verificationStatus === 'verified'
                            ? 'text-emerald-400'
                            : entry.verificationStatus === 'failed'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}>
                          {entry.verificationStatus}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#96999F] max-w-[260px] truncate">
                          {entry.result}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <pre className="rounded-[9px] border border-white/[0.09] bg-[#222427] p-3 font-mono text-[12px] text-[#ECEDEF] overflow-x-auto leading-relaxed">
              <code>
                {playwrightTrace ||
                  '// Run an AI task or browser action to record an execution trace.'}
              </code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
