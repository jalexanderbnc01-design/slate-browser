import React, { useEffect, useState } from 'react';
import { 
  Table, 
  Download, 
  Copy, 
  Trash2, 
  Plus, 
  Search, 
  Check, 
  ExternalLink,
  FileJson,
  FileText,
  Tag,
  CheckSquare,
  Square,
  Sliders,
  Sparkles,
  Layers,
  Database,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Minimize2,
  X,
  Filter,
  Columns,
  Link2,
  Folder,
  Terminal,
  FileDown
} from 'lucide-react';
import { ExtractedRecord, ExtractionPresetField } from '../types';

export type DrawerHeight = 'collapsed' | '25%' | '50%' | '100%';
export type DrawerTab = 'data' | 'sources' | 'files' | 'activity';

interface DataExtractionTableProps {
  records: ExtractedRecord[];
  onDeleteRecord: (id: string) => void;
  onAddRecord: (record: Omit<ExtractedRecord, 'id' | 'extractedAt'>) => void;
  onNavigateUrl: (url: string) => void;
  onClose: () => void;
  activeSchemaName?: string;
  logs?: any[];
  initialHeight?: DrawerHeight;
  fixedHeight?: number;
  onHeightChange?: (height: DrawerHeight) => void;
}

export const DataExtractionTable: React.FC<DataExtractionTableProps> = ({
  records,
  onDeleteRecord,
  onAddRecord,
  onNavigateUrl,
  onClose,
  activeSchemaName = 'General Web Research Dataset',
  logs = [],
  initialHeight = '25%',
  fixedHeight,
  onHeightChange,
}) => {
  const [drawerHeight, setDrawerHeight] = useState<DrawerHeight>(initialHeight);
  const [activeTab, setActiveTab] = useState<DrawerTab>('data');
  const [filterText, setFilterText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => { onHeightChange?.(drawerHeight); /* callback reports the persisted drawer mode */ }, [drawerHeight]);

  // Default Extraction Checklist Tags
  const [checklist, setChecklist] = useState<ExtractionPresetField[]>([
    { id: '1', label: 'Page title', enabled: true, category: 'metadata' },
    { id: '2', label: 'URL', enabled: true, category: 'metadata' },
    { id: '3', label: 'Author', enabled: true, category: 'metadata' },
    { id: '4', label: 'Publish date', enabled: true, category: 'metadata' },
    { id: '5', label: 'Summary', enabled: true, category: 'content' },
    { id: '6', label: 'Key points', enabled: true, category: 'content' },
    { id: '7', label: 'Prices', enabled: true, category: 'data' },
    { id: '8', label: 'Tables', enabled: true, category: 'structure' },
  ]);

  // Form state for adding manual record
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Research Entity');
  const [newKey1, setNewKey1] = useState('project');
  const [newValue1, setNewValue1] = useState('');

  const toggleChecklistItem = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  };

  const filtered = records.filter((r) => {
    const jsonStr = JSON.stringify(r).toLowerCase();
    return jsonStr.includes(filterText.toLowerCase());
  });

  const dynamicKeys: string[] = Array.from(
    new Set(records.flatMap((r) => Object.keys(r.data || {})))
  );
  const sourceRecords = Array.from(new Map<string, ExtractedRecord>(
    records.filter((record) => record.sourceUrl).map((record) => [record.sourceUrl, record])
  ).values());

  const exportToCSV = () => {
    if (records.length === 0) return;
    const baseHeaders = ['Title', 'Category', 'Source URL', 'Extracted At'];
    const allHeaders = [...baseHeaders, ...dynamicKeys];

    const csvRows = [
      allHeaders.join(','),
      ...records.map((r) => {
        const rowData = [
          `"${r.title || ''}"`,
          `"${r.category || ''}"`,
          `"${r.sourceUrl || ''}"`,
          `"${r.extractedAt || ''}"`,
          ...dynamicKeys.map((k) => `"${r.data?.[k] || ''}"`),
        ];
        return rowData.join(',');
      }),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osiris_research_dataset_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportToJSON = () => {
    if (records.length === 0) return;
    const jsonStr = JSON.stringify(records, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osiris_research_export_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const copyAsMarkdown = () => {
    if (records.length === 0) return;
    let md = `# ${activeSchemaName}\n\n`;
    md += `| Title | Category | ${dynamicKeys.join(' | ')} | Source |\n`;
    md += `| --- | --- | ${dynamicKeys.map(() => '---').join(' | ')} | --- |\n`;

    records.forEach((r) => {
      const dynamicVals = dynamicKeys.map((k) => r.data?.[k] || '-').join(' | ');
      md += `| ${r.title} | ${r.category} | ${dynamicVals} | [Link](${r.sourceUrl}) |\n`;
    });

    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle) return;

    const customData: Record<string, any> = {};
    if (newKey1 && newValue1) customData[newKey1] = newValue1;

    onAddRecord({
      title: newTitle,
      category: newCategory,
      data: customData,
      sourceUrl: 'manual://slate-browser',
      tags: ['manual', 'custom'],
    });

    setNewTitle('');
    setNewValue1('');
    setShowAddModal(false);
  };

  // Compute container height CSS style
  const getHeightStyle = () => {
    switch (drawerHeight) {
      case 'collapsed':
        return 'h-10';
      case '25%':
        return 'h-64 sm:h-72';
      case '50%':
        return 'h-[50vh]';
      case '100%':
        return 'h-[calc(100vh-120px)]';
    }
  };

  return (
    <div
      style={fixedHeight ? { height: fixedHeight } : undefined}
      className={`bg-slate-950/95 border border-slate-800 rounded-2xl flex flex-col transition-all duration-300 shadow-2xl overflow-hidden font-sans ${fixedHeight ? '' : getHeightStyle()}`}
    >
      {/* Drawer Header Bar */}
      <div className="h-10 px-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between shrink-0 select-none">
        {/* Left Drawer Tabs */}
        <div className="flex items-center space-x-1">
          <button
            onClick={() => {
              setActiveTab('data');
              if (drawerHeight === 'collapsed') setDrawerHeight('25%');
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              activeTab === 'data' && drawerHeight !== 'collapsed'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Data</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
              activeTab === 'data' && drawerHeight !== 'collapsed' ? 'bg-slate-950 text-cyan-300 font-bold' : 'bg-slate-800 text-slate-400'
            }`}>
              {records.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('sources');
              if (drawerHeight === 'collapsed') setDrawerHeight('25%');
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              activeTab === 'sources' && drawerHeight !== 'collapsed'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Sources</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
              activeTab === 'sources' && drawerHeight !== 'collapsed' ? 'bg-slate-950 text-cyan-300 font-bold' : 'bg-slate-800 text-slate-400'
            }`}>
              {sourceRecords.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('files');
              if (drawerHeight === 'collapsed') setDrawerHeight('25%');
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              activeTab === 'files' && drawerHeight !== 'collapsed'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Files</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
              activeTab === 'files' && drawerHeight !== 'collapsed' ? 'bg-slate-950 text-cyan-300 font-bold' : 'bg-slate-800 text-slate-400'
            }`}>
              0
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('activity');
              if (drawerHeight === 'collapsed') setDrawerHeight('25%');
            }}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
              activeTab === 'activity' && drawerHeight !== 'collapsed'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Activity</span>
          </button>
        </div>

        {/* Right Drawer Controls */}
        <div className="flex items-center space-x-2">
          {drawerHeight !== 'collapsed' && activeTab === 'data' && (
            <>
              {/* Filter Input */}
              <div className="hidden sm:flex items-center bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-0.5 space-x-1.5 text-xs">
                <Filter className="w-3 h-3 text-slate-500" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter..."
                  className="bg-transparent text-slate-200 text-xs focus:outline-none w-24 sm:w-32"
                />
              </div>

              {/* Columns Toggle */}
              <button
                onClick={() => setShowChecklist(!showChecklist)}
                className="flex items-center space-x-1 text-xs text-slate-400 hover:text-slate-200 bg-slate-950 border border-slate-800 px-2.5 py-0.5 rounded-lg transition"
              >
                <Columns className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden md:inline">Columns</span>
              </button>

              {/* Export Dropdown / Actions */}
              <button
                onClick={exportToCSV}
                className="flex items-center space-x-1 text-xs font-bold text-slate-200 hover:text-white bg-slate-950 border border-slate-800 px-2.5 py-0.5 rounded-lg transition"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export ▼</span>
              </button>
            </>
          )}

          {/* Height Resize Controls */}
          <div className="flex items-center space-x-1 border-l border-slate-800 pl-2">
            {drawerHeight === 'collapsed' ? (
              <button
                onClick={() => setDrawerHeight('25%')}
                className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                title="Expand Drawer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  onClick={() =>
                    setDrawerHeight((prev) =>
                      prev === '25%' ? '50%' : prev === '50%' ? '100%' : '25%'
                    )
                  }
                  className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                  title="Toggle Height (25% / 50% / Full)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setDrawerHeight('collapsed')}
                  className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                  title="Collapse Drawer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Drawer Body Content */}
      {drawerHeight !== 'collapsed' && (
        <div className="flex-1 overflow-auto p-3 sm:p-4 space-y-3 custom-scrollbar">
          {activeTab === 'data' && (
            <>
              {/* Columns checklist if opened */}
              {showChecklist && (
                <div className="bg-slate-900 border border-cyan-500/40 p-3 rounded-xl space-y-2 mb-3">
                  <div className="flex items-center justify-between text-xs font-mono font-bold text-cyan-300">
                    <span>VISIBLE DATASET FIELDS</span>
                    <button
                      onClick={() => setShowChecklist(false)}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                    {checklist.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => toggleChecklistItem(item.id)}
                        className={`p-1.5 rounded-lg border cursor-pointer select-none flex items-center space-x-2 ${
                          item.enabled
                            ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200 font-semibold'
                            : 'bg-slate-950 border-slate-800 text-slate-500'
                        }`}
                      >
                        {item.enabled ? (
                          <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-600" />
                        )}
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Data Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-900/40">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-mono font-bold text-[10px] uppercase tracking-wider">
                      <th className="p-3">Project / Entity</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Location</th>
                      <th className="p-3">Budget</th>
                      <th className="p-3">Partners</th>
                      <th className="p-3">Start</th>
                      <th className="p-3">Target</th>
                      <th className="p-3">Source</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-sans">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="p-6 text-center text-slate-500 italic">
                          No records match filter. Click RUN or Extract Mode to scrape live data.
                        </td>
                      </tr>
                    ) : (
                      filtered.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-900/80 transition">
                          <td className="p-3 font-bold text-slate-100 font-mono">{r.title}</td>
                          <td className="p-3 text-slate-300">
                            {r.data?.type || r.category || 'Tokamak'}
                          </td>
                          <td className="p-3">
                            <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-emerald-950 text-emerald-300 border border-emerald-800/80">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                              <span>{r.data?.status || 'Construction'}</span>
                            </span>
                          </td>
                          <td className="p-3 text-slate-300">{r.data?.location || '—'}</td>
                          <td className="p-3 font-mono font-semibold text-emerald-400">{r.data?.budget || '—'}</td>
                          <td className="p-3 text-slate-400">{r.data?.partners || '—'}</td>
                          <td className="p-3 text-slate-400 font-mono">{r.data?.start || '—'}</td>
                          <td className="p-3 text-slate-400 font-mono">{r.data?.target || '—'}</td>
                          <td className="p-3 font-mono text-[11px]">
                            <button
                              onClick={() => onNavigateUrl(r.sourceUrl)}
                              className="text-cyan-400 hover:underline inline-flex items-center space-x-1"
                            >
                              <span>{r.sourceUrl.replace('https://', '').split('/')[0]}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => onDeleteRecord(r.id)}
                              className="text-slate-500 hover:text-rose-400 transition"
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

              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono pt-1">
                <span>Showing 1 to {filtered.length} of {records.length} records</span>
                <span>{records.length > 0 ? 'All loaded records are shown.' : 'No records yet.'}</span>
              </div>
            </>
          )}

          {activeTab === 'sources' && (
            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                {sourceRecords.length} Recorded Source{sourceRecords.length === 1 ? '' : 's'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-mono">
                {sourceRecords.length === 0 ? <p className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-slate-500">No extracted records have a source yet.</p> : sourceRecords.map((record) => (
                  <div key={record.sourceUrl} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                    <div className="flex items-center space-x-2 truncate">
                      <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-slate-200 truncate">{record.sourceUrl}</span>
                    </div>
                    <span className="text-[10px] text-cyan-300 bg-cyan-950 px-2 py-0.5 rounded font-bold border border-cyan-800/80">RECORDED</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                No Downloaded Artifacts
              </h3>
              <p className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs text-slate-500">No browser downloads have been attached to this workspace.</p>
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-2 font-mono text-xs">
              <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
                Agent Execution Timeline
              </h3>
              <div className="space-y-1 bg-slate-900 p-3 rounded-xl border border-slate-800 max-h-48 overflow-y-auto">
                {logs.length === 0 ? (
                  <p className="text-slate-500 italic font-sans text-xs">No active logs recorded yet.</p>
                ) : (
                  logs.map((l) => (
                    <div key={l.id} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-800/60 last:border-0">
                      <span className="text-cyan-400 font-bold">[{l.timestamp}] {l.type.toUpperCase()}</span>
                      <span className="text-slate-300 font-sans truncate max-w-lg">{l.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
