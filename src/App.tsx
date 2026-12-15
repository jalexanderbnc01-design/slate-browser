import React, { useState, useEffect, useRef, useMemo } from 'react';
import type {
  ActionTraceEntry,
  ActionVerificationResult,
  BrowserTab,
  BrowserTask,
  ContextMenuInspection,
  DownloadArtifact,
  PageElement,
  AgentActivity,
  AgentPermissions,
  AgentMode,
  ExtractedRecord,
  PendingSafetyApproval,
  BrowserAction,
  AgentLogEntry,
  CustomSchema,
  AiCursorState,
  CursorPosition,
  RecordedStep,
  RecordedWorkflow,
  ResearchArtifact,
} from './types';
import { BrowserTopChrome } from './components/BrowserTopChrome';
import { type WorkspaceLayoutMode } from './components/BrowserMenu';
import { NewTabPage, type RecentVisit } from './components/NewTabPage';
import { LiveBrowserSurface } from './components/LiveBrowserSurface';
import { type ContextMenuActionId } from './components/BrowserContextMenu';
import { AiSidebar, type AiQuickActionType, type AiSidebarTabId } from './components/AiSidebar';
import { DeveloperPanel, type DeveloperTabId } from './components/DeveloperPanel';
import { SafetyModal } from './components/SafetyModal';
import { PlaywrightCodeModal } from './components/PlaywrightCodeModal';
import { PermissionsDrawer } from './components/PermissionsDrawer';
import { CustomSchemaModal } from './components/CustomSchemaModal';
import { ResizeHandle } from './components/ResizeHandle';
import { BookmarksManager } from './components/BookmarksManager';
import { HistoryModal, AboutModal } from './components/BrowserDialogs';
import { PageSourceModal, PrintPreviewModal } from './components/PageSourceModal';
import { auditPageElements } from './services/linkChecker';
import {
  loadBookmarkState,
  persistBookmarkState,
  type BookmarkFolder,
  type BookmarkRecord,
  type BookmarkState,
} from './services/bookmarks';
import {
  OsirisBrowserClient,
  type BrowserDiagnostics,
  type BrowserConnection,
  type LiveBrowserObservation,
  type LiveBrowserState,
  type RenderingDiagnostics,
  type RenderingSettings,
} from './services/browserSession';

const PERMISSIONS_STORAGE_KEY = 'osiris.browser.permissions.v1';
const UI_LAYOUT_STORAGE_KEY = 'slate.browser.ui-layout.v2';
const RECENT_VISITS_STORAGE_KEY = 'slate.browser.recent-visits.v1';

const DEFAULT_PERMISSIONS: AgentPermissions = {
  useStoredAuthorization: false,
  navigate: true,
  search: true,
  readPages: true,
  openTabs: true,
  fillForms: true,
  submitApplications: false,
  makePurchases: false,
  deleteData: false,
};

interface UiLayoutPrefs {
  workspaceLayout: WorkspaceLayoutMode;
  aiSidebarOpen: boolean;
  aiSidebarWidth: number;
  devPanelOpen: boolean;
  devPanelHeight: number;
  showBookmarksBar: boolean;
}

const DEFAULT_UI_LAYOUT: UiLayoutPrefs = {
  workspaceLayout: 'browse',
  aiSidebarOpen: false,
  aiSidebarWidth: 340,
  devPanelOpen: false,
  devPanelHeight: 280,
  showBookmarksBar: false,
};

function loadUiLayout(): UiLayoutPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(UI_LAYOUT_STORAGE_KEY) || '{}');
    return { ...DEFAULT_UI_LAYOUT, ...saved };
  } catch {
    return DEFAULT_UI_LAYOUT;
  }
}

function loadRecentVisits(): RecentVisit[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_VISITS_STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function loadPermissions(): AgentPermissions {
  try {
    const saved = JSON.parse(localStorage.getItem(PERMISSIONS_STORAGE_KEY) || '{}');
    return { ...DEFAULT_PERMISSIONS, ...saved };
  } catch {
    return { ...DEFAULT_PERMISSIONS };
  }
}

function isLockedEndpointError(error: unknown) {
  const candidate = error as { code?: string; message?: string; status?: number };
  return (
    candidate?.code === 'OSIRIS_LOCKED_ENDPOINT_BLOCKED' ||
    (candidate?.status === 403 &&
      /locked API endpoint|locked endpoint|authorization-required/i.test(
        candidate?.message || ''
      )) ||
    /OSIRIS blocked a locked API endpoint|Blocked locked endpoint/i.test(
      candidate?.message || String(error)
    )
  );
}

function describeLockedEndpoint(error: unknown) {
  const candidate = error as { url?: string; reason?: string; message?: string };
  return candidate?.reason
    ? `${candidate.reason}${candidate.url ? ` · ${candidate.url}` : ''}`
    : candidate?.message || String(error);
}

export default function App() {
  const browserClientRef = useRef<OsirisBrowserClient | null>(null);
  if (!browserClientRef.current) {
    browserClientRef.current = new OsirisBrowserClient();
  }
  const browserClient = browserClientRef.current;

  const [browserConnection, setBrowserConnection] =
    useState<BrowserConnection>('starting');
  const [browserStatus, setBrowserStatus] = useState('Connecting browser session...');
  const [browserDiagnostics, setBrowserDiagnostics] = useState<
    BrowserDiagnostics | undefined
  >();

  // Layout & Browser Chrome State (Defaults to Browse Mode: 2 toolbars + viewport)
  const [uiLayout, setUiLayout] = useState<UiLayoutPrefs>(loadUiLayout);
  const [devPanelTab, setDevPanelTab] = useState<DeveloperTabId>('elements');
  const [zoom, setZoom] = useState<number>(100);
  const [findInPageOpen, setFindInPageOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');

  // Tabs & Navigation
  const initialUrl = 'about:blank';
  const initialTab: BrowserTab = {
    id: 'tab-1',
    title: 'New Tab',
    url: initialUrl,
    history: [initialUrl],
    historyIndex: 0,
    elements: [],
    isLoading: false,
    pageContentText: '',
    downloadableFiles: [],
  };

  const [tabs, setTabs] = useState<BrowserTab[]>([initialTab]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');
  const [auditedElementsByTab, setAuditedElementsByTab] = useState<
    Record<string, PageElement[]>
  >({});

  // Bookmarks & Recent Visits
  const [bookmarkState, setBookmarkState] =
    useState<BookmarkState>(loadBookmarkState);
  const [recentVisits, setRecentVisits] =
    useState<RecentVisit[]>(loadRecentVisits);

  // Modals & Drawers
  const [showBookmarksManager, setShowBookmarksManager] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showPermissionsDrawer, setShowPermissionsDrawer] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showSchemaModal, setShowSchemaModal] = useState(false);
  const [pendingSafetyApproval, setPendingSafetyApproval] =
    useState<PendingSafetyApproval | null>(null);
  const [slateEvidenceConnected, setSlateEvidenceConnected] = useState(false);
  const [inspectedElement, setInspectedElement] = useState<ContextMenuInspection['element'] | null>(null);
  const [pageSourceModal, setPageSourceModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
    html: string;
    truncated: boolean;
    loading: boolean;
  }>({ isOpen: false, url: '', title: '', html: '', truncated: false, loading: false });
  const [printPreviewModal, setPrintPreviewModal] = useState<{
    isOpen: boolean;
    pdfUrl: string;
    pageTitle: string;
  }>({ isOpen: false, pdfUrl: '', pageTitle: '' });
  const internalClipboardRef = useRef<string>('');

  // AI Mode, Permissions, Extraction & Visual Overlay
  const [mode, setMode] = useState<AgentMode>('assist');
  const [activeSidebarTab, setActiveSidebarTab] = useState<AiSidebarTabId>('assist');
  const [permissions, setPermissions] =
    useState<AgentPermissions>(loadPermissions);
  const [showElementOverlay, setShowElementOverlay] = useState(false);
  const [isExtractModeActive, setIsExtractModeActive] = useState(false);
  const [activeActionTargetId, setActiveActionTargetId] = useState<
    number | undefined
  >(undefined);
  const [extractedRecords, setExtractedRecords] = useState<ExtractedRecord[]>([]);
  const [isStepLoading, setIsStepLoading] = useState(false);
  const [isAutoRunning, setIsAutoRunning] = useState(false);

  // Operator Store State (Tasks, Traces, Workflows, Research, Downloads)
  const [tasks, setTasks] = useState<BrowserTask[]>([]);
  const [activeTask, setActiveTask] = useState<BrowserTask | null>(null);
  const [traces, setTraces] = useState<ActionTraceEntry[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedSteps, setRecordedSteps] = useState<RecordedStep[]>([]);
  const [workflows, setWorkflows] = useState<RecordedWorkflow[]>([]);
  const [researchArtifacts, setResearchArtifacts] = useState<ResearchArtifact[]>([]);
  const [downloads, setDownloads] = useState<DownloadArtifact[]>([]);
  const [renderingSettings, setRenderingSettings] = useState<RenderingSettings | null>(null);
  const [renderingDiagnostics, setRenderingDiagnostics] = useState<RenderingDiagnostics | null>(null);

  const interruptedRef = useRef(false);
  const isRecordingRef = useRef(false);
  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  // AI Cursor Telemetry (visible only when AI is actively targeting/stepping)
  const [cursorPosition, setCursorPosition] = useState<CursorPosition>({ x: 180, y: 180 });
  const [cursorState, setCursorState] = useState<AiCursorState>('idle');

  const [activity, setActivity] = useState<AgentActivity>({
    goal: '',
    currentUrl: initialUrl,
    currentTabId: 'tab-1',
    status: 'Ready',
    sourcesCount: 0,
    dataPointsCount: 0,
    filesCount: 0,
    nextAction: '',
    logs: [],
    permissions,
    mode: 'assist',
    extractedRecords: [],
    autoStepIntervalMs: 3500,
    isAutoRunning: false,
    isExtractModeActive: false,
    activeAbility: 'BROWSE',
  });

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const auditedElements =
    auditedElementsByTab[activeTab?.id] || activeTab?.elements || [];

  useEffect(() => {
    setInspectedElement(null);
  }, [activeTabId, activeTab?.url]);

  useEffect(() => {
    const refreshEvidenceStatus = () => {
      void browserClient.getSlateEvidenceStatus()
        .then((s) => setSlateEvidenceConnected(Boolean(s.connected)))
        .catch(() => undefined);
    };
    window.addEventListener('focus', refreshEvidenceStatus);
    return () => window.removeEventListener('focus', refreshEvidenceStatus);
  }, [browserClient]);

  // Persist layout preferences
  useEffect(() => {
    try {
      localStorage.setItem(UI_LAYOUT_STORAGE_KEY, JSON.stringify(uiLayout));
    } catch {
      // optional
    }
  }, [uiLayout]);

  // Persist recent visits
  useEffect(() => {
    try {
      localStorage.setItem(
        RECENT_VISITS_STORAGE_KEY,
        JSON.stringify(recentVisits)
      );
    } catch {
      // optional
    }
  }, [recentVisits]);

  const updateUiLayout = (changes: Partial<UiLayoutPrefs>) => {
    setUiLayout((prev) => ({ ...prev, ...changes }));
  };

  const selectWorkspaceLayout = (layout: WorkspaceLayoutMode) => {
    if (layout === 'browse') {
      updateUiLayout({
        workspaceLayout: 'browse',
        aiSidebarOpen: false,
        devPanelOpen: false,
      });
    } else if (layout === 'ai') {
      updateUiLayout({
        workspaceLayout: 'ai',
        aiSidebarOpen: true,
        devPanelOpen: false,
      });
    } else {
      updateUiLayout({
        workspaceLayout: 'developer',
        devPanelOpen: true,
      });
    }
  };

  const recordVisit = (url: string, title?: string) => {
    if (!url || url === 'about:blank') return;
    setRecentVisits((prev) => {
      const filtered = prev.filter((item) => item.url !== url);
      return [
        { url, title: title || url, visitedAt: new Date().toISOString() },
        ...filtered,
      ].slice(0, 30);
    });
  };

  const updatePermissions = (nextPermissions: AgentPermissions) => {
    const authorizationChanged =
      nextPermissions.useStoredAuthorization !== permissions.useStoredAuthorization;
    setPermissions(nextPermissions);
    try {
      localStorage.setItem(
        PERMISSIONS_STORAGE_KEY,
        JSON.stringify(nextPermissions)
      );
    } catch {
      // optional
    }
    if (authorizationChanged) {
      void browserClient
        .setAuthorization(nextPermissions.useStoredAuthorization)
        .catch((error) => {
          setBrowserStatus(
            error instanceof Error ? error.message : String(error)
          );
        });
    }
  };

  const handleUpdateRenderingSettings = async (patch: Partial<RenderingSettings>) => {
    try {
      const updated = await browserClient.updateRenderingSettings(patch);
      setRenderingSettings(updated);
    } catch (err) {
      console.error('Failed to update rendering settings:', err);
    }
  };

  const updateBookmarks = (
    updater: (previous: BookmarkState) => BookmarkState
  ) => {
    setBookmarkState((previous) => {
      const next = updater(previous);
      persistBookmarkState(next);
      return next;
    });
  };

  const saveBookmark = (bookmark: BookmarkRecord) =>
    updateBookmarks((previous) => {
      const duplicate = previous.bookmarks.find(
        (item) => item.url === bookmark.url && item.id !== bookmark.id
      );
      if (duplicate) {
        return {
          ...previous,
          bookmarks: previous.bookmarks.map((item) =>
            item.id === duplicate.id
              ? { ...bookmark, id: duplicate.id, createdAt: duplicate.createdAt }
              : item
          ),
        };
      }
      return {
        ...previous,
        bookmarks: [
          ...previous.bookmarks.filter((item) => item.id !== bookmark.id),
          bookmark,
        ],
      };
    });

  const deleteBookmark = (id: string) =>
    updateBookmarks((previous) => ({
      ...previous,
      bookmarks: previous.bookmarks.filter((bookmark) => bookmark.id !== id),
    }));

  const createBookmarkFolder = (folder: BookmarkFolder) =>
    updateBookmarks((previous) => ({
      ...previous,
      folders: [...previous.folders, folder],
    }));

  // Audit links in background when active tab elements change
  useEffect(() => {
    let active = true;
    if (!activeTab?.id || !activeTab.elements?.length) return;
    void auditPageElements(activeTab.elements).then((audited) => {
      if (active) {
        setAuditedElementsByTab((prev) => ({
          ...prev,
          [activeTab.id]: audited,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab?.id, activeTab?.elements]);

  // Connect live OsirisBrowserClient
  useEffect(() => {
    const onState = (event: Event) => {
      const state = (event as CustomEvent<LiveBrowserState>).detail;
      if (typeof state.authorizationEnabled === 'boolean') {
        setPermissions((previous) =>
          previous.useStoredAuthorization === state.authorizationEnabled
            ? previous
            : { ...previous, useStoredAuthorization: state.authorizationEnabled }
        );
      }
      setBrowserConnection(state.connection === 'paused' ? 'paused' : 'live');
      if (state.diagnostics) setBrowserDiagnostics(state.diagnostics);

      setTabs((previous) => {
        const orderIndex = new Map<string, number>(
          previous.map((t, idx) => [t.id, idx])
        );
        const mapped = state.tabs.map((runtimeTab) => {
          const existing = previous.find((tab) => tab.id === runtimeTab.id);
          const history = existing?.history?.length
            ? [...existing.history]
            : [runtimeTab.url];
          if (!history.includes(runtimeTab.url)) history.push(runtimeTab.url);
          return {
            id: runtimeTab.id,
            title:
              runtimeTab.url === 'about:blank'
                ? 'New Tab'
                : runtimeTab.title || runtimeTab.url,
            url: runtimeTab.url,
            favicon: runtimeTab.favicon || existing?.favicon,
            history,
            historyIndex: Math.max(0, history.indexOf(runtimeTab.url)),
            elements: existing?.elements || [],
            isLoading: runtimeTab.loading,
            pageContentText: existing?.pageContentText || '',
            downloadableFiles: existing?.downloadableFiles || [],
            canGoBack: runtimeTab.canGoBack,
            canGoForward: runtimeTab.canGoForward,
            domTree: existing?.domTree || null,
          };
        });
        return mapped.sort((a, b) => {
          const ia = orderIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER;
          const ib = orderIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER;
          return ia - ib;
        });
      });

      if (state.activeTabId) setActiveTabId(state.activeTabId);
    };

    const onDom = (event: Event) => {
      const observation = (event as CustomEvent<LiveBrowserObservation>).detail;
      setTabs((previous) =>
        previous.map((tab) =>
          tab.id === observation.tabId
            ? {
                ...tab,
                url: observation.url,
                title:
                  observation.url === 'about:blank'
                    ? 'New Tab'
                    : observation.title || tab.title,
                elements: observation.elements || [],
                pageContentText: observation.textSummary || '',
                intelligence: observation.intelligence || tab.intelligence,
                domTree: observation.domTree,
                isLoading: false,
              }
            : tab
        )
      );
      if (observation.url && observation.url !== 'about:blank') {
        recordVisit(observation.url, observation.title);
      }
      setActivity((previous) => ({
        ...previous,
        currentUrl: observation.url,
        currentTabId: observation.tabId,
      }));
    };

    const onStatus = (event: Event) => {
      const status = (
        event as CustomEvent<{ connection: BrowserConnection; message: string }>
      ).detail;
      setBrowserConnection(status.connection);
      setBrowserStatus(status.message);
    };

    const onError = (event: Event) => {
      const detail = (event as CustomEvent<{ message: string }>).detail;
      setBrowserStatus(detail.message);
    };

    const onOperatorSync = (event: Event) => {
      const payload = (event as CustomEvent<{
        tasks?: BrowserTask[];
        traces?: ActionTraceEntry[];
        workflows?: RecordedWorkflow[];
        artifacts?: ResearchArtifact[];
        downloads?: DownloadArtifact[];
      }>).detail;
      if (Array.isArray(payload.tasks)) setTasks(payload.tasks);
      if (Array.isArray(payload.traces)) setTraces(payload.traces);
      if (Array.isArray(payload.workflows)) setWorkflows(payload.workflows);
      if (Array.isArray(payload.artifacts)) setResearchArtifacts(payload.artifacts);
      if (Array.isArray(payload.downloads)) setDownloads(payload.downloads);
    };

    const onRecordingEvent = (event: Event) => {
      if (!isRecordingRef.current) return;
      const ev = (event as CustomEvent<Partial<RecordedStep> & { type: string }>).detail;
      if (!ev || !ev.type) return;
      const stepType = (
        ['goto', 'click', 'type', 'select', 'scroll', 'switch_tab', 'download', 'wait'].includes(ev.type)
          ? ev.type
          : 'click'
      ) as RecordedStep['type'];
      const newStep: RecordedStep = {
        id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: stepType,
        label: ev.label || `${stepType} ${ev.selector || ev.url || ''}`.trim(),
        url: ev.url,
        selector: ev.selector,
        value: ev.redacted ? '[REDACTED]' : ev.value,
        option: ev.option,
        direction: ev.direction,
        amount: ev.amount,
        tabId: ev.tabId,
        timestamp: new Date().toISOString(),
        redacted: Boolean(ev.redacted),
      };
      setRecordedSteps((prev) => {
        const last = prev[prev.length - 1];
        if (
          last &&
          last.type === 'type' &&
          newStep.type === 'type' &&
          last.selector &&
          last.selector === newStep.selector &&
          !newStep.redacted
        ) {
          return [...prev.slice(0, -1), newStep];
        }
        return [...prev, newStep];
      });
    };

    const onRenderingSettings = (e: Event) => {
      setRenderingSettings((e as CustomEvent<RenderingSettings>).detail);
    };
    const onRenderingDiagnostics = (e: Event) => {
      setRenderingDiagnostics((e as CustomEvent<RenderingDiagnostics>).detail);
    };

    browserClient.addEventListener('state', onState);
    browserClient.addEventListener('dom', onDom);
    browserClient.addEventListener('status', onStatus);
    browserClient.addEventListener('error', onError);
    browserClient.addEventListener('operatorSync', onOperatorSync);
    browserClient.addEventListener('recording', onRecordingEvent);
    browserClient.addEventListener('renderingSettings', onRenderingSettings);
    browserClient.addEventListener('renderingDiagnostics', onRenderingDiagnostics);

    void browserClient
      .connect()
      .then(async () => {
        await browserClient.setAuthorization(permissions.useStoredAuthorization);
        const [diagnostics, slateState, rSettings, rDiagnostics, evidenceStatus] = await Promise.all([
          browserClient.getDiagnostics().catch(() => null),
          browserClient.getSlateState().catch(() => null),
          browserClient.getRenderingSettings().catch(() => null),
          browserClient.getRenderingDiagnostics().catch(() => null),
          browserClient.getSlateEvidenceStatus().catch(() => null),
        ]);
        if (diagnostics) setBrowserDiagnostics(diagnostics);
        if (rSettings) setRenderingSettings(rSettings);
        if (rDiagnostics) setRenderingDiagnostics(rDiagnostics);
        if (evidenceStatus) setSlateEvidenceConnected(Boolean(evidenceStatus.connected));
        if (slateState) {
          setTasks(slateState.tasks || []);
          setTraces(slateState.traces || []);
          setWorkflows(slateState.workflows || []);
          setResearchArtifacts(slateState.artifacts || []);
          setDownloads(slateState.downloads || []);
        }
      })
      .catch((error) => {
        setBrowserConnection('offline');
        setBrowserStatus(
          error instanceof Error ? error.message : String(error)
        );
      });

    return () => {
      browserClient.removeEventListener('state', onState);
      browserClient.removeEventListener('dom', onDom);
      browserClient.removeEventListener('status', onStatus);
      browserClient.removeEventListener('error', onError);
      browserClient.removeEventListener('operatorSync', onOperatorSync);
      browserClient.removeEventListener('recording', onRecordingEvent);
      browserClient.removeEventListener('renderingSettings', onRenderingSettings);
      browserClient.removeEventListener('renderingDiagnostics', onRenderingDiagnostics);
      browserClient.destroy();
    };
  }, [browserClient]);

  // Browser-scoped keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const modifier = e.ctrlKey || e.metaKey;
      if (e.key === 'F12') {
        e.preventDefault();
        setUiLayout((prev) => ({ ...prev, devPanelOpen: !prev.devPanelOpen }));
        return;
      }
      if (modifier && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindInPageOpen(true);
        return;
      }
      if (modifier && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHistoryModal((open) => !open);
        return;
      }
      if (modifier && e.key.toLowerCase() === 't') {
        e.preventDefault();
        void handleOpenNewTab('about:blank');
        return;
      }
      if (modifier && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleOpenNewTab('about:blank');
        return;
      }
      if (modifier && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (activeTabId) void handleCloseTab(activeTabId);
        return;
      }
      if (modifier && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        document
          .querySelector<HTMLInputElement>('[data-slate-address-bar="true"]')
          ?.focus();
        return;
      }
      if (modifier && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setZoom((z) => Math.min(200, z + 10));
        return;
      }
      if (modifier && e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(50, z - 10));
        return;
      }
      if (modifier && e.key === '0') {
        e.preventDefault();
        setZoom(100);
        return;
      }
      if (modifier && e.key === 'Tab' && tabs.length > 1) {
        e.preventDefault();
        const currentIndex = Math.max(
          0,
          tabs.findIndex((tab) => tab.id === activeTabId)
        );
        const delta = e.shiftKey ? -1 : 1;
        const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
        handleSelectTab(tabs[nextIndex].id);
        return;
      }
      if (modifier && /^[1-9]$/.test(e.key)) {
        e.preventDefault();
        const index = Number(e.key) === 9 ? tabs.length - 1 : Number(e.key) - 1;
        if (tabs[index]) handleSelectTab(tabs[index].id);
        return;
      }
      if (e.key === 'Escape') {
        setFindInPageOpen(false);
        setShowSchemaModal(false);
        setShowPermissionsDrawer(false);
        setShowCodeModal(false);
        setShowHistoryModal(false);
        setShowAboutModal(false);
        setShowBookmarksManager(false);
        setPageSourceModal((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
        setPrintPreviewModal((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTabId, tabs]);

  const addLogEntry = (entry: Omit<AgentLogEntry, 'id' | 'timestamp'>) => {
    const newLog: AgentLogEntry = {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
    };
    setActivity((prev) => ({
      ...prev,
      logs: [newLog, ...prev.logs],
    }));
  };

  const loadPageContent = async (tabId: string, targetUrl: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, isLoading: true } : t))
    );
    try {
      await browserClient.navigate(tabId, targetUrl);
      setBrowserConnection('live');
      const diagnostics = await browserClient.getDiagnostics(tabId).catch(() => null);
      if (diagnostics) setBrowserDiagnostics(diagnostics);
      if (targetUrl !== 'about:blank') {
        recordVisit(targetUrl);
      }
    } catch (error) {
      if (isLockedEndpointError(error)) {
        const detail = describeLockedEndpoint(error);
        setBrowserConnection('paused');
        setBrowserStatus(`Blocked protected endpoint · ${detail}`);
        setTabs((prev) =>
          prev.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t))
        );
        addLogEntry({
          type: 'safety',
          message: 'Blocked protected API endpoint before navigation.',
          details: detail,
        });
        return;
      }
      setBrowserConnection('offline');
      setBrowserStatus(error instanceof Error ? error.message : String(error));
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const history = t.history.includes(targetUrl)
            ? t.history
            : [...t.history.slice(0, t.historyIndex + 1), targetUrl];
          return {
            ...t,
            title: targetUrl === 'about:blank' ? 'New Tab' : 'Unavailable page',
            url: targetUrl,
            elements: [],
            pageContentText: '',
            history,
            historyIndex: history.indexOf(targetUrl),
            isLoading: false,
          };
        })
      );
    }
  };

  const handleOpenNewTab = async (url = 'about:blank') => {
    if (browserConnection !== 'offline') {
      try {
        await browserClient.openTab(url);
        return;
      } catch (error) {
        if (isLockedEndpointError(error)) {
          const detail = describeLockedEndpoint(error);
          addLogEntry({
            type: 'safety',
            message: 'Refused to open protected endpoint in a new tab.',
            details: detail,
          });
          return;
        }
        setBrowserConnection('offline');
        setBrowserStatus(error instanceof Error ? error.message : String(error));
      }
    }
    const newId = `tab-${Date.now()}`;
    const newTab: BrowserTab = {
      id: newId,
      title: url === 'about:blank' ? 'New Tab' : url,
      url,
      history: [url],
      historyIndex: 0,
      elements: [],
      isLoading: false,
      pageContentText: '',
      downloadableFiles: [],
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = async (tabId: string) => {
    if (tabs.length <= 1) return;
    if (browserConnection !== 'offline') {
      try {
        await browserClient.closeTab(tabId);
        return;
      } catch (error) {
        setBrowserStatus(error instanceof Error ? error.message : String(error));
      }
    }
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeTabId === tabId) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  const handleReorderTabs = (fromId: string, toId: string) => {
    setTabs((prev) => {
      const fromIndex = prev.findIndex((t) => t.id === fromId);
      const toIndex = prev.findIndex((t) => t.id === toId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleBack = async (tabId: string) => {
    if (browserConnection !== 'offline') {
      await browserClient
        .history(tabId, 'back')
        .catch((error) =>
          setBrowserStatus(error instanceof Error ? error.message : String(error))
        );
      return;
    }
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab || tab.historyIndex <= 0) return;
    const prevUrl = tab.history[tab.historyIndex - 1];
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              historyIndex: t.historyIndex - 1,
              url: prevUrl,
              title: prevUrl === 'about:blank' ? 'New Tab' : prevUrl,
              elements: [],
              pageContentText: '',
            }
          : t
      )
    );
  };

  const handleForward = async (tabId: string) => {
    if (browserConnection !== 'offline') {
      await browserClient
        .history(tabId, 'forward')
        .catch((error) =>
          setBrowserStatus(error instanceof Error ? error.message : String(error))
        );
      return;
    }
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab || tab.historyIndex >= tab.history.length - 1) return;
    const nextUrl = tab.history[tab.historyIndex + 1];
    setTabs((prev) =>
      prev.map((t) =>
        t.id === tabId
          ? {
              ...t,
              historyIndex: t.historyIndex + 1,
              url: nextUrl,
              title: nextUrl === 'about:blank' ? 'New Tab' : nextUrl,
              elements: [],
              pageContentText: '',
            }
          : t
      )
    );
  };

  const handleSelectTab = (tabId: string) => {
    setActiveTabId(tabId);
    if (browserConnection !== 'offline') {
      void browserClient
        .activateTab(tabId)
        .catch((error) =>
          setBrowserStatus(error instanceof Error ? error.message : String(error))
        );
    }
  };

  const handleUserInterrupt = (reason: string) => {
    interruptedRef.current = true;
    setIsAutoRunning(false);
    setIsStepLoading(false);
    setActiveActionTargetId(undefined);
    setCursorState('interrupted');
    window.setTimeout(() => {
      setCursorState((curr) => (curr === 'interrupted' ? 'idle' : curr));
    }, 900);

    addLogEntry({
      type: 'safety',
      message: `AI paused by user: ${reason}`,
    });
    setActivity((prev) => ({
      ...prev,
      status: `Paused (${reason})`,
    }));

    if (activeTask && ['running', 'awaiting_approval', 'pending'].includes(activeTask.status)) {
      const updatedTask: BrowserTask = {
        ...activeTask,
        status: 'interrupted',
        currentAction: reason,
        updatedAt: new Date().toISOString(),
      };
      setActiveTask(updatedTask);
      void browserClient.updateTask(activeTask.id, {
        status: 'interrupted',
        currentAction: reason,
      }).catch(() => undefined);
    }
  };

  const requiresSafetyGate = (action: BrowserAction, targetEl?: PageElement): PendingSafetyApproval | null => {
    if (action.type === 'ask_permission') {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: 'Confirm browser operator action',
        description: action.actionDetails || action.reasoning || 'The AI assistant is requesting confirmation before proceeding.',
        riskLevel: action.riskLevel === 'high' ? 'high' : 'medium',
        impactCategory: 'submit_application',
      };
    }
    if (action.type === 'download') {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: 'Confirm file download',
        description: `Allow Slate AI to download a file from ${activeTab.url}.`,
        riskLevel: 'medium',
        impactCategory: 'download',
      };
    }
    if (action.type === 'type' && !permissions.fillForms) {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: 'Confirm form input',
        description: `Allow Slate AI to enter text into ${action.selector || targetEl?.label || 'input field'}.`,
        riskLevel: 'medium',
        impactCategory: 'submit_application',
      };
    }
    const labelText = `${targetEl?.label || ''} ${action.actionDetails || ''}`.toLowerCase();
    const isDelete = /\b(delete|remove|erase|drop|destroy)\b/.test(labelText);
    const isPurchase = /\b(purchase|buy|checkout|pay|order)\b/.test(labelText);
    if (isDelete && !permissions.deleteData) {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: `Confirm deletion: ${targetEl?.label || action.selector || 'record'}`,
        description: `Slate AI is requesting approval to trigger a destructive action on ${activeTab.url}.`,
        riskLevel: 'high',
        impactCategory: 'delete_data',
      };
    }
    if (isPurchase && !permissions.makePurchases) {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: `Confirm purchase: ${targetEl?.label || action.selector || 'checkout'}`,
        description: `Slate AI is requesting approval for a financial/checkout action on ${activeTab.url}.`,
        riskLevel: 'high',
        impactCategory: 'purchase',
      };
    }
    if ((targetEl?.risk === 'high' || action.riskLevel === 'high') && !permissions.submitApplications) {
      return {
        id: `approve-${Date.now()}`,
        action,
        title: `Confirm high-impact action: ${targetEl?.label || action.type}`,
        description: `Slate AI is requesting approval to execute ${action.type} on "${targetEl?.label || action.selector || activeTab.url}".`,
        riskLevel: 'high',
        impactCategory: 'submit_application',
      };
    }
    return null;
  };

  const mapActionToCursorState = (type: BrowserAction['type']): AiCursorState => {
    switch (type) {
      case 'click':
      case 'download':
        return 'clicking';
      case 'type':
        return 'typing';
      case 'select':
        return 'selecting';
      case 'scroll':
        return 'scrolling';
      case 'wait':
        return 'waiting';
      case 'goto':
      case 'open_tab':
        return 'searching';
      case 'read_page':
      case 'extract_data':
      case 'extract_table':
      case 'extract_similar':
      case 'take_screenshot':
        return 'reading';
      default:
        return 'targeting';
    }
  };

  const executeLiveAction = async (
    action: BrowserAction,
    label?: string,
    options: { taskId?: string; bypassSafety?: boolean; approvalStatus?: ActionTraceEntry['approvalStatus'] } = {}
  ): Promise<{ ok: boolean; verification?: ActionVerificationResult; awaitingApproval?: boolean }> => {
    if (browserConnection === 'offline') {
      addLogEntry({
        type: 'error',
        message: 'Browser session is offline; action could not be executed.',
      });
      return { ok: false };
    }

    const targetEl =
      auditedElements.find((e) => e.id === action.element_id) ||
      auditedElements.find((e) => action.selector && e.selector === action.selector);

    if (!options.bypassSafety) {
      const gate = requiresSafetyGate(action, targetEl);
      if (gate) {
        setPendingSafetyApproval({ ...gate, taskId: options.taskId });
        setIsAutoRunning(false);
        addLogEntry({
          type: 'safety',
          message: `Waiting for approval: ${gate.title}`,
          details: gate.description,
        });
        return { ok: false, awaitingApproval: true };
      }
    }

    if (targetEl?.id) {
      setActiveActionTargetId(targetEl.id);
    }
    if (targetEl?.bounding) {
      setCursorPosition({
        x: targetEl.bounding.x + targetEl.bounding.width / 2,
        y: targetEl.bounding.y + targetEl.bounding.height / 2,
      });
    }
    setCursorState(mapActionToCursorState(action.type));

    const actionId = `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const taskId = options.taskId || activeTask?.id || 'manual';
    const targetDesc = targetEl?.label || action.selector || action.url || action.type;

    try {
      const payload = await browserClient.execute(action, activeTabId);
      const outcome = (payload as any)?.outcome;
      const verification: ActionVerificationResult = outcome?.verification || {
        verified: true,
        status: 'verified',
        summary: label || `Executed ${action.type} (${activeTab.url})`,
        checks: ['Canonical browser runtime confirmed state update'],
        beforeUrl: activeTab.url,
        afterUrl: outcome?.observation?.url || (payload as any)?.tab?.url || activeTab.url,
      };

      const traceEntry: ActionTraceEntry = {
        actionId,
        taskId,
        tabId: outcome?.observation?.tabId || activeTabId,
        tabUrl: outcome?.observation?.url || activeTab.url,
        actionType: action.type,
        targetElement: targetDesc,
        selector: action.selector || targetEl?.selector,
        coordinates: targetEl?.bounding
          ? {
              x: Math.round(targetEl.bounding.x + targetEl.bounding.width / 2),
              y: Math.round(targetEl.bounding.y + targetEl.bounding.height / 2),
            }
          : undefined,
        executionStatus: verification.status === 'failed' ? 'failed' : 'completed',
        approvalStatus: options.approvalStatus || 'auto_approved',
        result: verification.summary,
        verificationStatus: verification.status,
        verificationDetails: verification.checks.join(' · '),
        timestamp: new Date().toISOString(),
      };
      void browserClient.appendTrace(traceEntry).catch(() => undefined);

      // Persist structured outputs (tables, screenshots, downloads) into Research Workspace
      if (action.type === 'extract_table' && outcome?.extractedTable) {
        const tbl = outcome.extractedTable as { headers: string[]; rows: string[][] };
        handleAddRecord({
          title: `Table from ${activeTab.title || activeTab.url}`,
          category: 'Table',
          data: { headers: tbl.headers, rowCount: tbl.rows.length, rows: tbl.rows.slice(0, 10) },
          sourceUrl: activeTab.url,
          tags: ['table', 'verified'],
        });
        void browserClient.addResearchArtifact({
          kind: 'table',
          title: `Extracted Table (${tbl.rows.length} rows)`,
          sourceUrl: activeTab.url,
          sourceTitle: activeTab.title || activeTab.url,
          tableData: { headers: tbl.headers, rows: tbl.rows },
          tags: ['table'],
        }).catch(() => undefined);
      } else if (action.type === 'take_screenshot' && outcome?.screenshotRef) {
        void browserClient.addResearchArtifact({
          kind: 'screenshot',
          title: `Screenshot: ${activeTab.title || activeTab.url}`,
          sourceUrl: activeTab.url,
          sourceTitle: activeTab.title || activeTab.url,
          fileRef: outcome.screenshotRef,
          tags: ['screenshot'],
        }).catch(() => undefined);
      } else if (action.type === 'download' && outcome?.download) {
        const dl = outcome.download as DownloadArtifact;
        setDownloads((prev) => [dl, ...prev.filter((d) => d.id !== dl.id)]);
        void browserClient.addResearchArtifact({
          kind: 'download',
          title: `Download: ${dl.name}`,
          sourceUrl: activeTab.url,
          sourceTitle: activeTab.title || activeTab.url,
          content: `${dl.type} · ${dl.size}`,
          fileRef: dl.fileRef,
          tags: ['download'],
        }).catch(() => undefined);
      }

      addLogEntry({
        type: verification.verified ? 'action' : 'error',
        message: label || verification.summary,
        details: verification.checks.join(' · '),
        action,
      });

      return { ok: verification.status !== 'failed', verification };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const traceEntry: ActionTraceEntry = {
        actionId,
        taskId,
        tabId: activeTabId,
        tabUrl: activeTab.url,
        actionType: action.type,
        targetElement: targetDesc,
        selector: action.selector || targetEl?.selector,
        executionStatus: 'failed',
        approvalStatus: options.approvalStatus || 'auto_approved',
        result: msg,
        verificationStatus: 'failed',
        timestamp: new Date().toISOString(),
        errorDetails: msg,
      };
      void browserClient.appendTrace(traceEntry).catch(() => undefined);
      addLogEntry({
        type: 'error',
        message: msg,
      });
      return {
        ok: false,
        verification: {
          verified: false,
          status: 'failed',
          summary: msg,
          checks: ['Execution threw error'],
          beforeUrl: activeTab.url,
          afterUrl: activeTab.url,
        },
      };
    } finally {
      window.setTimeout(() => setActiveActionTargetId(undefined), 750);
    }
  };

  const handleElementClick = (element: PageElement, bypassSafety = false) => {
    if (element.isBroken) {
      addLogEntry({
        type: 'safety',
        message: `Bypassed broken link (404): "${element.label}"`,
      });
      setActivity((prev) => ({
        ...prev,
        status: `Skipped broken 404 link: ${element.label}`,
      }));
      return;
    }

    void executeLiveAction(
      {
        type: 'click',
        element_id: element.id,
        selector: element.selector,
        riskLevel: element.risk,
      },
      `Clicked [${element.id}] "${element.label || element.selector}"`,
      { bypassSafety }
    );
  };

  const handleExtractSimilar = (element: PageElement) => {
    void executeLiveAction(
      {
        type: 'extract_similar',
        element_id: element.id,
        selector: element.selector,
      },
      `Extracted similar elements for [${element.id}]`
    );
  };

  const handleAddRecord = (
    rec: Omit<ExtractedRecord, 'id' | 'extractedAt'>
  ) => {
    const newRecord: ExtractedRecord = {
      ...rec,
      id: `rec-${Date.now()}`,
      extractedAt: new Date().toLocaleTimeString(),
    };
    setExtractedRecords((prev) => [newRecord, ...prev]);
    setActivity((prev) => ({
      ...prev,
      dataPointsCount:
        prev.dataPointsCount + Object.keys(rec.data || {}).length + 1,
    }));
  };

  const handleDeleteRecord = (id: string) => {
    setExtractedRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleStepAgent = async (goalOverride?: string) => {
    if (isStepLoading) return;
    interruptedRef.current = false;
    const effectiveGoal = goalOverride ?? activity.goal;

    // Create or reuse bounded task
    let currentTask = activeTask;
    const shouldCreateNew =
      !currentTask ||
      ['completed', 'cancelled', 'failed'].includes(currentTask.status) ||
      (goalOverride && goalOverride !== currentTask.objective);

    if (shouldCreateNew) {
      currentTask = {
        id: `task-${Date.now().toString(36)}`,
        description: effectiveGoal || 'Inspect and assist on active webpage',
        objective: effectiveGoal || 'Understand active webpage',
        mode,
        tabId: activeTabId,
        status: 'running',
        currentAction: 'Observing webpage intelligence',
        progressPct: 10,
        stepCount: 0,
        maxSteps: 12,
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        maxDurationMs: 120000,
        actionIds: [],
        collectedResults: [],
        errors: [],
        completionVerified: false,
      };
    } else if (currentTask) {
      const elapsed = Date.now() - Date.parse(currentTask.startedAt);
      if (currentTask.stepCount >= currentTask.maxSteps || elapsed > currentTask.maxDurationMs) {
        const boundedTask: BrowserTask = {
          ...currentTask,
          status: 'paused',
          currentAction: 'Reached step or time limit',
          updatedAt: new Date().toISOString(),
          verificationSummary: `Paused after ${currentTask.stepCount} steps (${Math.round(elapsed / 1000)}s).`,
        };
        setActiveTask(boundedTask);
        setIsAutoRunning(false);
        void browserClient.upsertTask(boundedTask).catch(() => undefined);
        addLogEntry({
          type: 'safety',
          message: boundedTask.verificationSummary || 'Task reached execution limit.',
        });
        return;
      }
      currentTask = {
        ...currentTask,
        status: 'running',
        mode,
        tabId: activeTabId,
        updatedAt: new Date().toISOString(),
      };
    }

    setActiveTask(currentTask);
    void browserClient.upsertTask(currentTask).catch(() => undefined);

    setIsStepLoading(true);
    setCursorState('thinking');

    try {
      const decision = await browserClient.requestAgentDecision({
        goal: effectiveGoal,
        tabId: activeTabId,
        currentUrl: activeTab.url,
        title: activeTab.title,
        textSummary: activeTab.pageContentText,
        elements: auditedElements,
        mode,
        permissions,
        historyLogs: activity.logs,
        extractedCount: extractedRecords.length,
        customSchema: activity.currentSchema,
      });

      if (interruptedRef.current) return;

      if (decision.thought || decision.answer) {
        addLogEntry({
          type: 'thought',
          message: decision.answer || decision.thought,
          details: decision.answer && decision.thought ? decision.thought : undefined,
        });
      }

      setActivity((prev) => ({
        ...prev,
        goal: effectiveGoal,
        status: decision.statusMessage || 'Task step evaluated',
        nextAction: decision.nextAction || '',
      }));

      const act: BrowserAction = decision.action || { type: 'read_page' };

      // Enforce Assist read-only guarantee client-side as well
      const mutatingActions = ['goto', 'click', 'type', 'select', 'back', 'forward', 'reload', 'open_tab', 'close_tab', 'download'];
      if (mode === 'assist' && mutatingActions.includes(act.type)) {
        addLogEntry({
          type: 'thought',
          message: `Assist mode (read-only): suggested "${act.type}" — switch to Agent or Autonomous mode to execute.`,
        });
        const nextTask: BrowserTask = {
          ...currentTask,
          stepCount: currentTask.stepCount + 1,
          progressPct: 100,
          status: 'completed',
          currentAction: 'Provided read-only analysis',
          completionVerified: true,
          verificationSummary: 'Assist mode completed read-only page inspection without mutating browser state.',
          updatedAt: new Date().toISOString(),
        };
        setActiveTask(nextTask);
        void browserClient.upsertTask(nextTask).catch(() => undefined);
        return;
      }

      let outcomeResult: { ok: boolean; verification?: ActionVerificationResult; awaitingApproval?: boolean } = {
        ok: true,
      };

      if (act.type === 'extract_data' && act.extractedData) {
        setCursorState('reading');
        const d = act.extractedData;
        const recordTitle = d.title || activeTab.title || 'Extracted Data';
        handleAddRecord({
          title: recordTitle,
          category: d.category || 'Extracted',
          data: d.data || d,
          sourceUrl: activeTab.url,
          tags: d.tags || ['ai-extracted'],
        });
        await browserClient.addResearchArtifact({
          kind: 'excerpt',
          title: recordTitle,
          sourceUrl: activeTab.url,
          sourceTitle: activeTab.title || activeTab.url,
          content: JSON.stringify(d.data || d),
          tags: ['ai-extracted'],
        }).catch(() => undefined);
        outcomeResult = await executeLiveAction({ type: 'read_page' }, `Saved structured record: ${recordTitle}`, {
          taskId: currentTask.id,
        });
      } else if (act.type === 'goto' && act.url) {
        if (!permissions.navigate) {
          addLogEntry({ type: 'safety', message: 'Navigation permission is disabled.' });
          outcomeResult = { ok: false };
        } else {
          outcomeResult = await executeLiveAction(act, `Opened ${act.url}`, { taskId: currentTask.id });
        }
      } else if (act.type === 'open_tab' && !permissions.openTabs) {
        addLogEntry({ type: 'safety', message: 'Open-tab permission is disabled.' });
        outcomeResult = { ok: false };
      } else if (act.type === 'click') {
        const targetEl =
          auditedElements.find((e) => e.id === act.element_id) ||
          auditedElements.find((e) => act.selector && e.selector === act.selector);
        if (targetEl?.isBroken) {
          addLogEntry({ type: 'safety', message: `Skipped broken 404 link: "${targetEl.label}"` });
          outcomeResult = { ok: false };
        } else {
          outcomeResult = await executeLiveAction(act, `Clicked ${targetEl?.label || act.selector || 'element'}`, {
            taskId: currentTask.id,
          });
        }
      } else {
        outcomeResult = await executeLiveAction(act, decision.statusMessage || `Executed ${act.type}`, {
          taskId: currentTask.id,
        });
      }

      if (interruptedRef.current) return;

      const nextStepCount = currentTask.stepCount + 1;
      const doneAndVerified = Boolean(decision.done) && outcomeResult.ok && outcomeResult.verification?.status !== 'failed';
      const nextStatus: BrowserTask['status'] = outcomeResult.awaitingApproval
        ? 'awaiting_approval'
        : doneAndVerified
        ? 'completed'
        : !outcomeResult.ok
        ? 'paused'
        : isAutoRunning
        ? 'running'
        : 'paused';

      const updatedTask: BrowserTask = {
        ...currentTask,
        stepCount: nextStepCount,
        progressPct: doneAndVerified ? 100 : Math.min(92, Math.round((nextStepCount / currentTask.maxSteps) * 100)),
        status: nextStatus,
        currentAction: decision.statusMessage || act.type,
        updatedAt: new Date().toISOString(),
        completionVerified: doneAndVerified,
        verificationSummary: outcomeResult.verification?.summary,
        collectedResults:
          decision.answer && activeTab.url !== 'about:blank'
            ? [
                ...currentTask.collectedResults,
                {
                  title: activeTab.title || act.type,
                  summary: decision.answer,
                  sourceUrl: activeTab.url,
                  timestamp: new Date().toISOString(),
                },
              ].slice(-10)
            : currentTask.collectedResults,
        errors:
          !outcomeResult.ok && outcomeResult.verification?.summary
            ? [...currentTask.errors, outcomeResult.verification.summary]
            : currentTask.errors,
      };
      setActiveTask(updatedTask);
      void browserClient.upsertTask(updatedTask).catch(() => undefined);

      if (doneAndVerified || outcomeResult.awaitingApproval) {
        setIsAutoRunning(false);
      }
    } catch (err) {
      setCursorState('error');
      const msg = err instanceof Error ? err.message : String(err);
      addLogEntry({ type: 'error', message: msg });
      setActivity((prev) => ({ ...prev, status: msg }));
      setIsAutoRunning(false);
      const failedTask: BrowserTask = {
        ...currentTask,
        status: 'failed',
        currentAction: msg,
        errors: [...currentTask.errors, msg],
        updatedAt: new Date().toISOString(),
      };
      setActiveTask(failedTask);
      void browserClient.upsertTask(failedTask).catch(() => undefined);
    } finally {
      setIsStepLoading(false);
      if (!interruptedRef.current) {
        setCursorState('idle');
      }
    }
  };

  // Continuous Autonomous Timer Loop
  useEffect(() => {
    if (!isAutoRunning) return;
    const interval = window.setInterval(() => {
      void handleStepAgent();
    }, activity.autoStepIntervalMs);
    return () => window.clearInterval(interval);
  }, [isAutoRunning, activeTabId, activity.goal, activity.autoStepIntervalMs, activeTask?.stepCount]);

  const handleQuickAction = (actionType: AiQuickActionType) => {
    const title =
      activeTab.url && activeTab.url !== 'about:blank'
        ? activeTab.title || activeTab.url
        : 'this topic';

    if (actionType === 'extract') {
      if (activeTab.pageContentText && activeTab.url !== 'about:blank') {
        handleAddRecord({
          title: activeTab.title || activeTab.url,
          category: 'Page summary',
          data: {
            excerpt: activeTab.pageContentText.slice(0, 280),
            elements: auditedElements.length,
          },
          sourceUrl: activeTab.url,
          tags: ['extracted'],
        });
        addLogEntry({
          type: 'data',
          message: `Extracted data from ${activeTab.title || activeTab.url}.`,
        });
      }
      const goal = `Extract key structured data and entities from ${title}.`;
      setActivity((prev) => ({ ...prev, goal }));
      void handleStepAgent(goal);
      return;
    }

    const promptMap: Record<Exclude<AiQuickActionType, 'extract'>, string> = {
      summarize: `Summarize the key points of ${title}.`,
      research: `Research ${title} and gather supporting sources.`,
      analyze: `Analyze the structure, links, and key information on ${title}.`,
      automate: `Plan and execute the next browser automation step on ${title}.`,
    };
    const nextGoal = promptMap[actionType];
    setActivity((prev) => ({ ...prev, goal: nextGoal }));
    void handleStepAgent(nextGoal);
  };

  const handleApplyCustomSchema = (schema: CustomSchema) => {
    setActivity((prev) => ({
      ...prev,
      currentSchema: schema,
      goal: schema.prompt,
    }));
    addLogEntry({
      type: 'system',
      message: `Applied extraction schema: "${schema.name}" (${schema.fields.length} fields).`,
    });
  };

  const findMatchCount = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q || !activeTab) return 0;
    const haystack = `${activeTab.title} ${activeTab.pageContentText || ''} ${auditedElements
      .map((e) => e.label)
      .join(' ')}`.toLowerCase();
    if (!haystack) return 0;
    let count = 0;
    let idx = haystack.indexOf(q);
    while (idx !== -1 && count < 999) {
      count += 1;
      idx = haystack.indexOf(q, idx + q.length);
    }
    return count;
  }, [findQuery, activeTab, auditedElements]);

  const copyToClipboard = async (text: string) => {
    if (!text) return;
    internalClipboardRef.current = text;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Fallback already cached in internalClipboardRef
    }
  };

  const openPageSource = async () => {
    setPageSourceModal({
      isOpen: true,
      url: activeTab.url,
      title: activeTab.title || activeTab.url,
      html: '',
      truncated: false,
      loading: true,
    });
    try {
      const source = await browserClient.getPageSource(activeTabId);
      setPageSourceModal({
        isOpen: true,
        url: source.url,
        title: source.title,
        html: source.html,
        truncated: source.truncated,
        loading: false,
      });
    } catch (err) {
      setPageSourceModal({
        isOpen: true,
        url: activeTab.url,
        title: activeTab.title || 'Error',
        html: `Failed to retrieve page source: ${err instanceof Error ? err.message : String(err)}`,
        truncated: false,
        loading: false,
      });
    }
  };

  const openPrintPreview = () => {
    if (!activeTab?.url || activeTab.url === 'about:blank' || browserConnection === 'offline') {
      window.print();
      return;
    }
    setPrintPreviewModal({
      isOpen: true,
      pdfUrl: browserClient.getPrintPdfUrl(activeTabId),
      pageTitle: activeTab.title || activeTab.url,
    });
  };

  const saveContextResource = async (url?: string, suggestedName?: string) => {
    if (!url) return;
    try {
      const res = await browserClient.executeContextAction(
        'save_resource',
        { url, suggestedFilename: suggestedName },
        activeTabId,
      );
      const artifact = res?.artifact as DownloadArtifact | undefined;
      if (artifact) {
        setDownloads((prev) => [artifact, ...prev.filter((d) => d.id !== artifact.id)]);
        addLogEntry({
          type: 'action',
          message: `Saved ${artifact.name} (${artifact.size})`,
          details: artifact.url,
        });
        if (artifact.fileRef) {
          const anchor = document.createElement('a');
          anchor.href = `${browserClient.apiBase}${artifact.fileRef}`;
          anchor.download = artifact.name;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
        }
      }
    } catch (err) {
      addLogEntry({
        type: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleContextAction = async (
    actionId: ContextMenuActionId,
    ctx: ContextMenuInspection,
  ) => {
    switch (actionId) {
      case 'back':
        void handleBack(activeTabId);
        return;
      case 'forward':
        void handleForward(activeTabId);
        return;
      case 'reload':
        void browserClient.history(activeTabId, 'reload').catch(() => undefined);
        return;
      case 'open_link_tab':
        if (ctx.linkHref) void handleOpenNewTab(ctx.linkHref);
        return;
      case 'open_link_window':
        if (ctx.linkHref) {
          void browserClient.executeContextAction('open_new_window', { url: ctx.linkHref }, activeTabId)
            .catch((err) => addLogEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) }));
        }
        return;
      case 'copy_link':
        if (ctx.linkHref) void copyToClipboard(ctx.linkHref);
        return;
      case 'save_link':
        void saveContextResource(ctx.linkHref);
        return;
      case 'open_image_tab':
        if (ctx.imageSrc) void handleOpenNewTab(ctx.imageSrc);
        return;
      case 'save_image':
        void saveContextResource(ctx.imageSrc, ctx.imageAlt ? `${ctx.imageAlt.slice(0, 40)}.png` : undefined);
        return;
      case 'copy_image':
        if (ctx.imageSrc) void copyToClipboard(ctx.imageSrc);
        return;
      case 'media_toggle_play':
        void browserClient.executeContextAction('media_toggle_play', { x: ctx.x, y: ctx.y }, activeTabId);
        return;
      case 'media_toggle_mute':
        void browserClient.executeContextAction('media_toggle_mute', { x: ctx.x, y: ctx.y }, activeTabId);
        return;
      case 'copy_media_url':
        if (ctx.videoSrc || ctx.audioSrc) void copyToClipboard(ctx.videoSrc || ctx.audioSrc || '');
        return;
      case 'save_media':
        void saveContextResource(ctx.videoSrc || ctx.audioSrc);
        return;
      case 'open_frame_tab':
        if (ctx.frameSrc) void handleOpenNewTab(ctx.frameSrc);
        return;
      case 'copy_frame_url':
        if (ctx.frameSrc) void copyToClipboard(ctx.frameSrc);
        return;
      case 'cut': {
        const res = await browserClient.executeContextAction(
          'cut',
          { x: ctx.x, y: ctx.y, selector: ctx.element?.selector },
          activeTabId,
        ).catch(() => null);
        const text = res?.result?.text || ctx.selectedText;
        if (text) void copyToClipboard(text);
        return;
      }
      case 'copy': {
        const res = await browserClient.executeContextAction(
          'copy',
          { x: ctx.x, y: ctx.y, selector: ctx.element?.selector },
          activeTabId,
        ).catch(() => null);
        const text = res?.result?.text || ctx.selectedText;
        if (text) void copyToClipboard(text);
        return;
      }
      case 'paste': {
        let text = '';
        try {
          text = (await navigator.clipboard?.readText()) || '';
        } catch {
          text = '';
        }
        if (!text) text = internalClipboardRef.current;
        if (!text) {
          addLogEntry({ type: 'system', message: 'Clipboard is empty or browser clipboard read permission was withheld.' });
          return;
        }
        await browserClient.executeContextAction(
          'paste',
          { x: ctx.x, y: ctx.y, selector: ctx.element?.selector, text },
          activeTabId,
        ).catch(() => undefined);
        return;
      }
      case 'select_all':
        void browserClient.executeContextAction(
          'select_all',
          { x: ctx.x, y: ctx.y, selector: ctx.element?.selector },
          activeTabId,
        );
        return;
      case 'search_selection':
        if (ctx.selectedText) {
          void handleOpenNewTab(`https://www.google.com/search?q=${encodeURIComponent(ctx.selectedText)}`);
        }
        return;
      case 'print':
        openPrintPreview();
        return;
      case 'view_source':
        void openPageSource();
        return;
      case 'inspect_element':
      case 'ai_inspect_dom':
        setInspectedElement(ctx.element || null);
        setDevPanelTab('elements');
        updateUiLayout({ devPanelOpen: true });
        return;
      case 'copy_page_url':
        void copyToClipboard(ctx.pageUrl);
        return;
      case 'copy_selector':
        if (ctx.element?.selector) void copyToClipboard(ctx.element.selector);
        return;
      case 'copy_element_text':
        if (ctx.element?.textSnippet && !ctx.sensitive) void copyToClipboard(ctx.element.textSnippet);
        return;
      case 'copy_markdown_link': {
        const label = (ctx.linkText || ctx.pageTitle || ctx.pageUrl).replace(/[\[\]]/g, '');
        const href = ctx.linkHref || ctx.pageUrl;
        void copyToClipboard(`[${label}](${href})`);
        return;
      }
      case 'ai_ask': {
        const focusText = ctx.selectedText
          ? `Explain "${ctx.selectedText.slice(0, 120)}"`
          : ctx.linkHref
          ? `Evaluate link ${ctx.linkHref}`
          : ctx.imageSrc
          ? `Analyze image ${ctx.imageAlt || ctx.imageSrc}`
          : ctx.element?.label
          ? `Inspect "${ctx.element.label}" on ${ctx.pageTitle}`
          : `Analyze ${ctx.pageTitle || ctx.pageUrl}`;
        setActiveSidebarTab('assist');
        updateUiLayout({ aiSidebarOpen: true });
        setActivity((prev) => ({ ...prev, goal: focusText }));
        return;
      }
      case 'ai_explain_selection':
        if (!ctx.selectedText) return;
        setActiveSidebarTab('assist');
        updateUiLayout({ aiSidebarOpen: true });
        if (!permissions.readPages) {
          addLogEntry({ type: 'safety', message: 'Page reading permission is disabled in Chromium settings.' });
          return;
        }
        void handleStepAgent(`Explain the selected text clearly using page context:\n\n"${ctx.selectedText}"`);
        return;
      case 'ai_summarize':
        setActiveSidebarTab('assist');
        updateUiLayout({ aiSidebarOpen: true });
        if (!permissions.readPages) {
          addLogEntry({ type: 'safety', message: 'Page reading permission is disabled in Chromium settings.' });
          return;
        }
        handleQuickAction('summarize');
        return;
      case 'ai_analyze_image': {
        if (!ctx.imageSrc) return;
        setActiveSidebarTab('assist');
        updateUiLayout({ aiSidebarOpen: true });
        if (!permissions.readPages) {
          addLogEntry({ type: 'safety', message: 'Page reading permission is disabled in Chromium settings.' });
          return;
        }
        addLogEntry({
          type: 'thought',
          message: `Analyzing image ${ctx.imageAlt ? `"${ctx.imageAlt}"` : ctx.imageSrc}...`,
        });
        try {
          const res = await browserClient.analyzeImage(
            {
              imageSrc: ctx.imageSrc,
              imageAlt: ctx.imageAlt,
              selector: ctx.element?.selector,
              pageUrl: ctx.pageUrl,
              pageTitle: ctx.pageTitle,
            },
            activeTabId,
          );
          addLogEntry({
            type: 'thought',
            message: res.analysis,
            details: `${ctx.imageSrc} (${res.mimeType}, ${Math.round(res.bytes / 1024)} KB)`,
          });
          handleAddRecord({
            title: ctx.imageAlt || 'Image Analysis',
            category: 'Media',
            data: { imageSrc: ctx.imageSrc, analysis: res.analysis, width: ctx.imageWidth, height: ctx.imageHeight },
            sourceUrl: ctx.pageUrl,
            tags: ['image', 'ai-analysis'],
          });
        } catch (err) {
          addLogEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      case 'ai_extract_element': {
        if (!ctx.element) return;
        const payload = {
          tag: ctx.element.tag,
          selector: ctx.element.selector,
          label: ctx.element.label,
          text: ctx.sensitive ? '[REDACTED]' : ctx.element.textSnippet || '',
          href: ctx.linkHref,
          imageSrc: ctx.imageSrc,
          attributes: ctx.element.attributes || {},
        };
        handleAddRecord({
          title: ctx.element.label || `<${ctx.element.tag}> element`,
          category: 'Element',
          data: payload,
          sourceUrl: ctx.pageUrl,
          tags: ['element', ctx.element.tag],
        });
        void browserClient.addResearchArtifact({
          kind: 'metadata',
          title: `Element: ${ctx.element.label || ctx.element.selector}`,
          sourceUrl: ctx.pageUrl,
          sourceTitle: ctx.pageTitle,
          content: JSON.stringify(payload, null, 2),
          tags: ['element', ctx.element.tag],
        }).catch(() => undefined);
        setDevPanelTab('data');
        updateUiLayout({ devPanelOpen: true });
        addLogEntry({
          type: 'data',
          message: `Extracted data from <${ctx.element.tag}> (${ctx.element.selector})`,
        });
        return;
      }
      case 'ai_save_research': {
        const artifact = ctx.selectedText
          ? {
              kind: 'excerpt' as const,
              title: `Excerpt from ${ctx.pageTitle || ctx.pageUrl}`,
              sourceUrl: ctx.pageUrl,
              sourceTitle: ctx.pageTitle || ctx.pageUrl,
              content: ctx.selectedText,
              tags: ['context-menu', 'excerpt'],
            }
          : {
              kind: 'source' as const,
              title: ctx.linkText || ctx.imageAlt || ctx.pageTitle || ctx.pageUrl,
              sourceUrl: ctx.linkHref || ctx.imageSrc || ctx.pageUrl,
              sourceTitle: ctx.pageTitle || ctx.pageUrl,
              content: ctx.element?.textSnippet || activeTab.pageContentText?.slice(0, 400) || ctx.pageUrl,
              tags: ['context-menu', ...ctx.targetTypes],
            };
        await browserClient.addResearchArtifact(artifact).catch(() => undefined);
        setActiveSidebarTab('research');
        updateUiLayout({ aiSidebarOpen: true });
        addLogEntry({ type: 'data', message: `Saved "${artifact.title}" to Research.` });
        return;
      }
      case 'ai_send_evidence': {
        try {
          const status = await browserClient.getSlateEvidenceStatus().catch(() => null);
          if (status) setSlateEvidenceConnected(Boolean(status.connected));
          if (!status?.connected) {
            addLogEntry({ type: 'safety', message: 'Slate Evidence is not currently connected.' });
            return;
          }
          await browserClient.sendToSlateEvidence({
            title: ctx.selectedText
              ? `Selection from ${ctx.pageTitle}`
              : ctx.linkText || ctx.imageAlt || ctx.pageTitle || ctx.pageUrl,
            sourceUrl: ctx.linkHref || ctx.imageSrc || ctx.pageUrl,
            sourceTitle: ctx.pageTitle || ctx.pageUrl,
            content: ctx.selectedText || ctx.element?.textSnippet || activeTab.pageContentText?.slice(0, 600) || ctx.pageUrl,
            tags: ['browser-context', ...ctx.targetTypes],
            metadata: {
              selector: ctx.element?.selector,
              coordinates: { x: Math.round(ctx.x), y: Math.round(ctx.y) },
            },
          });
          addLogEntry({ type: 'data', message: 'Sent captured browser context to Slate Evidence.' });
        } catch (err) {
          addLogEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      case 'ai_capture_screenshot':
        await executeLiveAction({ type: 'take_screenshot' }, 'Captured screenshot from browser context menu');
        setDevPanelTab('screenshots');
        updateUiLayout({ devPanelOpen: true });
        return;
    }
  };

  const isBlankTab = !activeTab?.url || activeTab.url === 'about:blank';
  const isAiActive = isAutoRunning || isStepLoading || Boolean(pendingSafetyApproval);

  return (
    <div
      data-slate-browser-root="true"
      className="h-screen w-screen bg-[#111214] text-[#ECEDEF] flex flex-col overflow-hidden select-none relative"
    >
      {/* Ambient Luminous Graphite & Amber Backdrops */}
      <div className="glow-ambient glow-1" aria-hidden="true" />
      <div className="glow-ambient glow-2" aria-hidden="true" />

      <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,0.015),transparent_70%)]">
        {/* Two Clean Horizontal Browser Toolbars */}
        <BrowserTopChrome
          tabs={tabs}
          activeTabId={activeTabId}
          onSelectTab={handleSelectTab}
          onCloseTab={(id) => void handleCloseTab(id)}
          onOpenNewTab={(url) => void handleOpenNewTab(url)}
          onReorderTabs={handleReorderTabs}
          onNavigateUrl={(tabId, url) => void loadPageContent(tabId, url)}
          onBack={(id) => void handleBack(id)}
          onForward={(id) => void handleForward(id)}
          onRefresh={(id) => {
            if (browserConnection !== 'offline') {
              void browserClient
                .history(id, 'reload')
                .catch((error) =>
                  setBrowserStatus(
                    error instanceof Error ? error.message : String(error)
                  )
                );
            } else {
              void loadPageContent(id, activeTab.url);
            }
          }}
          browserConnection={browserConnection}
          bookmarkState={bookmarkState}
          onSaveBookmark={saveBookmark}
          onDeleteBookmark={deleteBookmark}
          onOpenBookmark={(bookmark, newTab) => {
            if (newTab) void handleOpenNewTab(bookmark.url);
            else void loadPageContent(activeTabId, bookmark.url);
          }}
          showBookmarksBar={uiLayout.showBookmarksBar}
          onToggleBookmarksBar={() =>
            updateUiLayout({ showBookmarksBar: !uiLayout.showBookmarksBar })
          }
          aiSidebarOpen={uiLayout.aiSidebarOpen}
          isAiActive={isAiActive}
          onToggleAiSidebar={() =>
            updateUiLayout({ aiSidebarOpen: !uiLayout.aiSidebarOpen })
          }
          workspaceLayout={uiLayout.workspaceLayout}
          onSelectLayout={selectWorkspaceLayout}
          zoom={zoom}
          onZoomChange={setZoom}
          findInPageOpen={findInPageOpen}
          onToggleFindInPage={() => setFindInPageOpen((open) => !open)}
          findQuery={findQuery}
          onFindQueryChange={setFindQuery}
          findMatchCount={findMatchCount}
          onNewWindow={() => void handleOpenNewTab('about:blank')}
          onOpenHistory={() => setShowHistoryModal(true)}
          onOpenDownloads={() => {
            setDevPanelTab('files');
            updateUiLayout({ devPanelOpen: true });
          }}
          onOpenBookmarksManager={() => setShowBookmarksManager(true)}
          onPrint={() => openPrintPreview()}
          onScreenshot={() => {
            void browserClient.captureScreenshot();
            setDevPanelTab('screenshots');
            updateUiLayout({ devPanelOpen: true });
          }}
          onOpenAutomation={() => setShowCodeModal(true)}
          onOpenResearch={() => selectWorkspaceLayout('ai')}
          onOpenExtraction={() => {
            setDevPanelTab('data');
            updateUiLayout({ devPanelOpen: true });
          }}
          onToggleDevTools={() => {
            updateUiLayout({ devPanelOpen: !uiLayout.devPanelOpen });
          }}
          onOpenSettings={() => setShowPermissionsDrawer(true)}
          onOpenAbout={() => setShowAboutModal(true)}
        />

        {/* Main Content Area: Full-Bleed Webpage + Optional AI Sidebar + Optional Developer Dock */}
        <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
          {/* Left/Center Column: Viewport + Optional Docked Developer Panel */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            <main
              className={`flex-1 min-h-0 flex flex-col overflow-hidden relative ${
                isBlankTab ? 'bg-transparent' : 'bg-[#111214]'
              }`}
            >
              {isBlankTab ? (
                <div
                  className="flex-1 min-h-0 flex flex-col overflow-hidden"
                  style={zoom !== 100 ? { zoom: zoom / 100 } : undefined}
                >
                  <NewTabPage
                    onNavigate={(url) => void loadPageContent(activeTabId, url)}
                    bookmarkState={bookmarkState}
                    recentVisits={recentVisits}
                    onClearRecentVisits={() => setRecentVisits([])}
                  />
                </div>
              ) : (
                <LiveBrowserSurface
                  client={browserClient}
                  connection={browserConnection}
                  elements={auditedElements}
                  showElementOverlay={showElementOverlay}
                  activeTargetId={activeActionTargetId}
                  activeActionText={isAiActive ? activity.status : undefined}
                  cursorPosition={cursorPosition}
                  cursorState={cursorState}
                  cursorVisible={isStepLoading || isAutoRunning || cursorState === 'interrupted'}
                  cursorClicking={cursorState === 'clicking'}
                  showCursorTarget={isStepLoading || isAutoRunning}
                  showCursorLabels={isStepLoading || isAutoRunning || cursorState === 'interrupted'}
                  zoom={zoom}
                  tabKey={`${activeTab?.id}::${activeTab?.url}`}
                  slateEvidenceConnected={slateEvidenceConnected}
                  inspectedHighlight={
                    inspectedElement?.bounding
                      ? { ...inspectedElement.bounding, label: `<${inspectedElement.tag}> ${inspectedElement.selector}` }
                      : null
                  }
                  onContextMenuOpen={() => {
                    void browserClient.getSlateEvidenceStatus()
                      .then((s) => setSlateEvidenceConnected(Boolean(s.connected)))
                      .catch(() => undefined);
                  }}
                  onContextAction={(actionId, ctx) => void handleContextAction(actionId, ctx)}
                  onUserInterrupt={handleUserInterrupt}
                />
              )}
            </main>

          {/* Dockable Developer Panel (Developer Mode or opened via Menu) */}
          {uiLayout.devPanelOpen && (
            <>
              <ResizeHandle
                direction="vertical"
                invert
                value={uiLayout.devPanelHeight}
                min={160}
                max={Math.max(220, window.innerHeight - 180)}
                onResize={(height) => updateUiLayout({ devPanelHeight: height })}
                onReset={() =>
                  updateUiLayout({
                    devPanelHeight: DEFAULT_UI_LAYOUT.devPanelHeight,
                  })
                }
                label="Resize developer panel"
              />
              <div
                style={{ height: uiLayout.devPanelHeight }}
                className="shrink-0 min-h-0 overflow-hidden"
              >
                <DeveloperPanel
                  isOpen={uiLayout.devPanelOpen}
                  onClose={() => updateUiLayout({ devPanelOpen: false })}
                  activeTabId={devPanelTab}
                  onTabChange={setDevPanelTab}
                  browserTab={activeTab}
                  auditedElements={auditedElements}
                  browserConnection={browserConnection}
                  browserDiagnostics={browserDiagnostics}
                  renderingSettings={renderingSettings}
                  renderingDiagnostics={renderingDiagnostics}
                  onUpdateRenderingSettings={handleUpdateRenderingSettings}
                  extractedRecords={extractedRecords}
                  logs={activity.logs}
                  traces={traces}
                  downloads={downloads}
                  activeSchemaName={activity.currentSchema?.name}
                  showElementOverlay={showElementOverlay}
                  onToggleElementOverlay={() =>
                    setShowElementOverlay((prev) => !prev)
                  }
                  onElementClick={(el) => handleElementClick(el)}
                  onExtractSimilar={handleExtractSimilar}
                  onDeleteRecord={handleDeleteRecord}
                  onAddRecord={handleAddRecord}
                  onNavigateUrl={(url) => void loadPageContent(activeTabId, url)}
                  onCaptureScreenshot={() => {
                    void browserClient.captureScreenshot();
                  }}
                  onOpenSchemaModal={() => setShowSchemaModal(true)}
                  onOpenCodeModal={() => setShowCodeModal(true)}
                  inspectedElement={inspectedElement}
                  onClearInspectedElement={() => setInspectedElement(null)}
                />
              </div>
            </>
          )}
        </div>

        {/* Collapsible, Resizable Right AI Assistant Sidebar */}
        {uiLayout.aiSidebarOpen && (
          <>
            <ResizeHandle
              direction="horizontal"
              invert
              value={uiLayout.aiSidebarWidth}
              min={280}
              max={560}
              onResize={(width) => updateUiLayout({ aiSidebarWidth: width })}
              onReset={() =>
                updateUiLayout({
                  aiSidebarWidth: DEFAULT_UI_LAYOUT.aiSidebarWidth,
                })
              }
              label="Resize AI sidebar"
            />
            <div
              style={{ width: uiLayout.aiSidebarWidth }}
              className="shrink-0 min-h-0 h-full overflow-hidden"
            >
              <AiSidebar
                isOpen={uiLayout.aiSidebarOpen}
                onClose={() => updateUiLayout({ aiSidebarOpen: false })}
                activeSidebarTab={activeSidebarTab}
                onSidebarTabChange={setActiveSidebarTab}
                mode={mode}
                onModeChange={setMode}
                activeTab={activeTab}
                browserConnection={browserConnection}
                activity={{
                  ...activity,
                  permissions,
                  mode,
                  isAutoRunning,
                  isExtractModeActive,
                }}
                extractedRecords={extractedRecords}
                isStepLoading={isStepLoading}
                isAutoRunning={isAutoRunning}
                isExtractModeActive={isExtractModeActive}
                showElementOverlay={showElementOverlay}
                workspaceLayout={uiLayout.workspaceLayout}
                pendingSafetyApproval={pendingSafetyApproval}
                activeTask={activeTask}
                tasks={tasks}
                traces={traces}
                isRecording={isRecording}
                recordedSteps={recordedSteps}
                workflows={workflows}
                researchArtifacts={researchArtifacts}
                downloads={downloads}
                onApproveSafety={() => {
                  if (pendingSafetyApproval) {
                    const approved = pendingSafetyApproval;
                    setPendingSafetyApproval(null);
                    void executeLiveAction(
                      approved.action,
                      `Approved: ${approved.title}`,
                      {
                        taskId: approved.taskId,
                        bypassSafety: true,
                        approvalStatus: 'approved',
                      }
                    );
                  }
                }}
                onDenySafety={() => {
                  if (pendingSafetyApproval) {
                    addLogEntry({
                      type: 'safety',
                      message: `Denied action: ${pendingSafetyApproval.title}`,
                    });
                    setPendingSafetyApproval(null);
                  }
                }}
                onUpdateGoal={(goal) =>
                  setActivity((prev) => ({ ...prev, goal }))
                }
                onSubmitPrompt={(prompt) => {
                  void handleStepAgent(prompt);
                }}
                onQuickAction={handleQuickAction}
                onStepAgent={() => void handleStepAgent()}
                onToggleAutoRun={() => setIsAutoRunning((prev) => !prev)}
                onStopAi={() => handleUserInterrupt('User clicked Stop AI')}
                onPauseTask={() => handleUserInterrupt('Task paused by user')}
                onResumeTask={() => {
                  if (activeTask) {
                    const resumed = { ...activeTask, status: 'running' as const };
                    setActiveTask(resumed);
                    void handleStepAgent(activeTask.objective);
                  }
                }}
                onCancelTask={() => {
                  interruptedRef.current = true;
                  setIsAutoRunning(false);
                  setIsStepLoading(false);
                  setCursorState('idle');
                  if (activeTask) {
                    const cancelled: BrowserTask = {
                      ...activeTask,
                      status: 'cancelled',
                      currentAction: 'Cancelled by user',
                      updatedAt: new Date().toISOString(),
                    };
                    setActiveTask(cancelled);
                    void browserClient.updateTask(activeTask.id, {
                      status: 'cancelled',
                      currentAction: 'Cancelled by user',
                    }).catch(() => undefined);
                  }
                }}
                onResetAgent={() =>
                  setActivity((prev) => ({
                    ...prev,
                    status: 'Ready',
                    logs: [],
                  }))
                }
                onToggleExtractMode={() =>
                  setIsExtractModeActive((prev) => !prev)
                }
                onToggleElementOverlay={() =>
                  setShowElementOverlay((prev) => !prev)
                }
                onOpenSchemaModal={() => setShowSchemaModal(true)}
                onOpenPermissions={() => setShowPermissionsDrawer(true)}
                onOpenCode={() => setShowCodeModal(true)}
                onNavigateUrl={(url) => void loadPageContent(activeTabId, url)}
                onToggleRecording={() => setIsRecording((prev) => !prev)}
                onClearRecordedSteps={() => setRecordedSteps([])}
                onUpdateRecordedStep={(stepId, patch) =>
                  setRecordedSteps((prev) =>
                    prev.map((s) => (s.id === stepId ? { ...s, ...patch } : s))
                  )
                }
                onDeleteRecordedStep={(stepId) =>
                  setRecordedSteps((prev) => prev.filter((s) => s.id !== stepId))
                }
                onSaveWorkflow={async (name, description, steps) => {
                  await browserClient.saveWorkflow({ name, description, steps });
                }}
                onUpdateWorkflowSteps={async (wf, steps) => {
                  await browserClient.saveWorkflow({
                    id: wf.id,
                    name: wf.name,
                    description: wf.description,
                    steps,
                  });
                }}
                onValidateWorkflow={async (workflowId) => {
                  const res = await browserClient.validateWorkflow(workflowId);
                  return res.validation;
                }}
                onReplayWorkflow={async (wf) => {
                  await browserClient.replayWorkflow(wf.id, {
                    tabId: activeTabId,
                    permissions: permissions as unknown as Record<string, boolean>,
                  });
                }}
                onDeleteWorkflow={async (workflowId) => {
                  await browserClient.deleteWorkflow(workflowId);
                }}
                onCollectPageSource={async () => {
                  const intel = await browserClient.getIntelligence(activeTabId).catch(() => null);
                  await browserClient.addResearchArtifact({
                    kind: 'source',
                    title: activeTab.title || activeTab.url,
                    sourceUrl: activeTab.url,
                    sourceTitle: activeTab.title || activeTab.url,
                    content: intel?.metadata?.description || activeTab.pageContentText?.slice(0, 320),
                    metadata: intel?.metadata,
                    tags: ['source'],
                  });
                }}
                onCollectExcerpt={async () => {
                  const intel = await browserClient.getIntelligence(activeTabId).catch(() => null);
                  const text = intel?.selectedText || intel?.visibleText || activeTab.pageContentText || '';
                  await browserClient.addResearchArtifact({
                    kind: 'excerpt',
                    title: `Excerpt: ${activeTab.title || activeTab.url}`,
                    sourceUrl: activeTab.url,
                    sourceTitle: activeTab.title || activeTab.url,
                    content: text.slice(0, 1200),
                    tags: ['excerpt'],
                  });
                }}
                onCollectScreenshot={async () => {
                  await executeLiveAction({ type: 'take_screenshot' }, 'Saved screenshot artifact to Research Workspace');
                }}
                onCollectTable={async () => {
                  await executeLiveAction({ type: 'extract_table' }, 'Extracted structured table to Research Workspace');
                }}
                onAddResearchNote={async (title, content) => {
                  await browserClient.addResearchArtifact({
                    kind: 'note',
                    title,
                    sourceUrl: activeTab.url,
                    sourceTitle: activeTab.title || activeTab.url,
                    content,
                    tags: ['note'],
                  });
                }}
                onDeleteResearchArtifact={async (artifactId) => {
                  await browserClient.deleteResearchArtifact(artifactId);
                }}
                onClearTraces={async () => {
                  await browserClient.clearTraces();
                }}
              />
            </div>
          </>
        )}
        </div>
      </div>

      {/* Overlays & Dialogs */}
      {showBookmarksManager && (
        <BookmarksManager
          state={bookmarkState}
          currentUrl={activeTab?.url}
          currentTitle={activeTab?.title}
          currentFavicon={activeTab?.favicon}
          onSave={saveBookmark}
          onDelete={deleteBookmark}
          onCreateFolder={createBookmarkFolder}
          onOpen={(bookmark, newTab) => {
            if (newTab) void handleOpenNewTab(bookmark.url);
            else void loadPageContent(activeTabId, bookmark.url);
            setShowBookmarksManager(false);
          }}
          onClose={() => setShowBookmarksManager(false)}
        />
      )}

      <HistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        visits={recentVisits}
        onNavigate={(url) => void loadPageContent(activeTabId, url)}
        onClearHistory={() => setRecentVisits([])}
      />

      <AboutModal
        isOpen={showAboutModal}
        onClose={() => setShowAboutModal(false)}
        diagnostics={browserDiagnostics}
      />

      <SafetyModal
        pendingApproval={pendingSafetyApproval}
        onApprove={() => {
          if (pendingSafetyApproval) {
            const approved = pendingSafetyApproval;
            setPendingSafetyApproval(null);
            void executeLiveAction(
              approved.action,
              `Approved: ${approved.title}`,
              {
                taskId: approved.taskId,
                bypassSafety: true,
                approvalStatus: 'approved',
              }
            );
          }
        }}
        onDeny={() => {
          if (pendingSafetyApproval) {
            addLogEntry({
              type: 'safety',
              message: `Denied action: ${pendingSafetyApproval.title}`,
            });
            setPendingSafetyApproval(null);
          }
        }}
      />

      <PlaywrightCodeModal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        logs={activity.logs}
      />

      <PermissionsDrawer
        isOpen={showPermissionsDrawer}
        onClose={() => setShowPermissionsDrawer(false)}
        permissions={permissions}
        onUpdatePermissions={updatePermissions}
        diagnostics={browserDiagnostics}
        renderingSettings={renderingSettings}
        renderingDiagnostics={renderingDiagnostics}
        onUpdateRenderingSettings={handleUpdateRenderingSettings}
      />

      <CustomSchemaModal
        isOpen={showSchemaModal}
        onClose={() => setShowSchemaModal(false)}
        onApplySchema={handleApplyCustomSchema}
        initialPrompt={activity.goal}
      />

      <PageSourceModal
        isOpen={pageSourceModal.isOpen}
        url={pageSourceModal.url}
        title={pageSourceModal.title}
        html={pageSourceModal.html}
        truncated={pageSourceModal.truncated}
        loading={pageSourceModal.loading}
        onClose={() => setPageSourceModal((prev) => ({ ...prev, isOpen: false }))}
      />

      <PrintPreviewModal
        isOpen={printPreviewModal.isOpen}
        pdfUrl={printPreviewModal.pdfUrl}
        pageTitle={printPreviewModal.pageTitle}
        onClose={() => setPrintPreviewModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
