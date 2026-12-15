import React, { useState, useEffect, useRef } from 'react';
import { 
  BrowserTab, 
  PageElement, 
  AgentActivity, 
  AgentPermissions, 
  AgentMode, 
  ExtractedRecord, 
  PendingSafetyApproval,
  BrowserAction,
  AgentLogEntry,
  AbilityCategory,
  CustomSchema 
} from './types';
import { HeaderNavbar } from './components/HeaderNavbar';
import { LeftNavRail, NavRailTab } from './components/LeftNavRail';
import { BrowserContainer } from './components/BrowserContainer';
import type { WebsiteViewMode } from './components/ViewModeWorkspace';
import { AgentActivityPanel } from './components/AgentActivityPanel';
import { DataExtractionTable } from './components/DataExtractionTable';
import { SafetyModal } from './components/SafetyModal';
import { PlaywrightCodeModal } from './components/PlaywrightCodeModal';
import { PermissionsDrawer } from './components/PermissionsDrawer';
import { CustomSchemaModal } from './components/CustomSchemaModal';
import { ResizeHandle } from './components/ResizeHandle';
import { BookmarksManager } from './components/BookmarksManager';
import { loadBookmarkState, persistBookmarkState, type BookmarkFolder, type BookmarkRecord, type BookmarkState } from './services/bookmarks';
import {
  OsirisBrowserClient,
  type BrowserDiagnostics,
  type BrowserConnection,
  type LiveBrowserObservation,
  type LiveBrowserState,
} from './services/browserSession';

const PERMISSIONS_STORAGE_KEY = 'osiris.browser.permissions.v1';
const FOCUSED_LAYOUT_MIGRATION_KEY = 'slate.browser.focused-layout.v1';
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

type BrowserLayoutState = { leftCollapsed: boolean; agentCollapsed: boolean; agentWidth: number; workspaceCollapsed: boolean; workspaceWidth: number; bottomHeight: number; bottomCollapsed: boolean };
const DEFAULT_LAYOUT: BrowserLayoutState = { leftCollapsed: true, agentCollapsed: true, agentWidth: 320, workspaceCollapsed: true, workspaceWidth: 320, bottomHeight: 270, bottomCollapsed: true };

function applyFocusedLayoutMigration() {
  try {
    if (localStorage.getItem(FOCUSED_LAYOUT_MIGRATION_KEY) === '1') return;
    // This is intentionally limited to layout and per-tab presentation choices.
    // Bookmarks, permissions, live browser sessions, and extracted user records
    // remain owned by their existing stores.
    localStorage.removeItem('slate.browser.layout.v1');
    localStorage.removeItem('slate.browser.layout.v2');
    localStorage.removeItem('slate.browser.view-modes.v1');
    localStorage.setItem(FOCUSED_LAYOUT_MIGRATION_KEY, '1');
  } catch {
    // Local persistence is optional. The in-memory focused default still applies.
  }
}

function loadBrowserLayout(mode: WebsiteViewMode = 'website'): BrowserLayoutState {
  applyFocusedLayoutMigration();
  try {
    const byMode = JSON.parse(localStorage.getItem('slate.browser.layout.v2') || '{}');
    if (byMode && byMode[mode]) return { ...DEFAULT_LAYOUT, ...byMode[mode] };
    return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem('slate.browser.layout.v1') || '{}') };
  } catch { return DEFAULT_LAYOUT; }
}

function isLockedEndpointError(error: unknown) {
  const candidate = error as { code?: string; message?: string; status?: number };
  return candidate?.code === 'OSIRIS_LOCKED_ENDPOINT_BLOCKED'
    || candidate?.status === 403 && /locked API endpoint|locked endpoint|authorization-required/i.test(candidate?.message || '')
    || /OSIRIS blocked a locked API endpoint|Blocked locked endpoint/i.test(candidate?.message || String(error));
}

function describeLockedEndpoint(error: unknown) {
  const candidate = error as { url?: string; reason?: string; message?: string };
  return candidate?.reason
    ? `${candidate.reason}${candidate.url ? ` · ${candidate.url}` : ''}`
    : candidate?.message || String(error);
}

function loadPermissions(): AgentPermissions {
  try {
    const saved = JSON.parse(localStorage.getItem(PERMISSIONS_STORAGE_KEY) || '{}');
    return { ...DEFAULT_PERMISSIONS, ...saved };
  } catch {
    return { ...DEFAULT_PERMISSIONS };
  }
}

export default function App() {
  const browserClientRef = useRef<OsirisBrowserClient | null>(null);
  if (!browserClientRef.current) browserClientRef.current = new OsirisBrowserClient();
  const browserClient = browserClientRef.current;
  const [browserConnection, setBrowserConnection] = useState<BrowserConnection>('starting');
  const [browserStatus, setBrowserStatus] = useState('Starting Chromium runtime.');
  const [browserDiagnostics, setBrowserDiagnostics] = useState<BrowserDiagnostics | undefined>();

  // Navigation Rail tab
  const [activeNavTab, setActiveNavTab] = useState<NavRailTab>('browser');
  const [requestedViewMode, setRequestedViewMode] = useState<WebsiteViewMode>('website');
  const [activeBrowserViewMode, setActiveBrowserViewMode] = useState<WebsiteViewMode>('website');
  const [layout, setLayout] = useState<BrowserLayoutState>(() => loadBrowserLayout('website'));
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);

  useEffect(() => {
    try {
      const byMode = JSON.parse(localStorage.getItem('slate.browser.layout.v2') || '{}');
      localStorage.setItem('slate.browser.layout.v2', JSON.stringify({ ...byMode, [activeBrowserViewMode]: layout }));
      localStorage.setItem('slate.browser.layout.v1', JSON.stringify(layout));
    } catch { /* optional persistence */ }
  }, [layout, activeBrowserViewMode]);
  useEffect(() => {
    setLayout(loadBrowserLayout(activeBrowserViewMode));
  }, [activeBrowserViewMode]);
  const updateLayout = (changes: Partial<BrowserLayoutState>) => setLayout((previous) => ({ ...previous, ...changes }));

  // Mode state
  const [mode, setMode] = useState<AgentMode>('autonomous');

  // Permissions state
  const [permissions, setPermissions] = useState<AgentPermissions>(loadPermissions);

  const updatePermissions = (nextPermissions: AgentPermissions) => {
    const authorizationChanged = nextPermissions.useStoredAuthorization !== permissions.useStoredAuthorization;
    setPermissions(nextPermissions);
    try {
      localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(nextPermissions));
    } catch {
      // Browser-local persistence is optional; the live runtime still receives the change.
    }
    if (authorizationChanged) {
      setBrowserStatus(nextPermissions.useStoredAuthorization
        ? 'Enabling stored site authorization.'
        : 'Disabling stored site authorization.');
      void browserClient.setAuthorization(nextPermissions.useStoredAuthorization).catch((error) => {
        setBrowserStatus(error instanceof Error ? error.message : String(error));
      });
    }
  };

  // Until the managed Chromium session supplies its real tabs, show a neutral
  // local placeholder rather than fixture content or a synthetic Google page.
  const initialUrl = 'about:blank';

  const initialTab: BrowserTab = {
    id: 'tab-1',
    title: 'New tab',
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
  const [bookmarkState, setBookmarkState] = useState<BookmarkState>(loadBookmarkState);
  const [showBookmarksManager, setShowBookmarksManager] = useState(false);

  // Overlay and Extract Mode states
  // DOM tags are an explicit inspection aid, not part of the normal website surface.
  const [showElementOverlay, setShowElementOverlay] = useState<boolean>(false);
  const [isExtractModeActive, setIsExtractModeActive] = useState<boolean>(false);
  const [suggestedElementId, setSuggestedElementId] = useState<number | undefined>();
  const [activeActionTargetId, setActiveActionTargetId] = useState<number | undefined>(undefined);

  // Modals & Drawers
  const [showTable, setShowTable] = useState<boolean>(true);
  const [showPermissionsDrawer, setShowPermissionsDrawer] = useState<boolean>(false);
  const [showCodeModal, setShowCodeModal] = useState<boolean>(false);
  const [showSchemaModal, setShowSchemaModal] = useState<boolean>(false);
  const [pendingSafetyApproval, setPendingSafetyApproval] = useState<PendingSafetyApproval | null>(null);

  const handleNavigationRail = (next: NavRailTab) => {
    setActiveNavTab(next);
    const viewBySection: Partial<Record<NavRailTab, WebsiteViewMode>> = {
      browser: 'website',
      research: 'research',
      data: 'data',
      sources: 'inspector',
      files: 'inspector',
      workflows: 'automation',
      memory: 'research',
    };
    if (viewBySection[next]) setRequestedViewMode(viewBySection[next]!);
    if (next === 'bookmarks') setShowBookmarksManager(true);
    if (next === 'data') setShowTable(true);
    if (next === 'tools') setShowSchemaModal(true);
    if (next === 'settings') setShowPermissionsDrawer(true);
  };

  // Records begin empty and are populated only by an explicit browser action.
  const [extractedRecords, setExtractedRecords] = useState<ExtractedRecord[]>([]);

  // Agent Activity state
  const [isStepLoading, setIsStepLoading] = useState<boolean>(false);
  const [isAutoRunning, setIsAutoRunning] = useState<boolean>(false);

  const [activity, setActivity] = useState<AgentActivity>({
    goal: '',
    currentUrl: initialUrl,
    currentTabId: 'tab-1',
    status: 'No active investigation',
    sourcesCount: 0,
    dataPointsCount: 0,
    filesCount: 0,
    nextAction: 'Open a page or select a browser tool when you are ready.',
    logs: [],
    permissions,
    mode: 'autonomous',
    extractedRecords: [],
    autoStepIntervalMs: 3500,
    isAutoRunning: false,
    isExtractModeActive: false,
    activeAbility: 'EXTRACT',
  });

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const updateBookmarks = (updater: (previous: BookmarkState) => BookmarkState) => {
    setBookmarkState((previous) => {
      const next = updater(previous);
      persistBookmarkState(next);
      return next;
    });
  };

  const saveBookmark = (bookmark: BookmarkRecord) => updateBookmarks((previous) => {
    const duplicate = previous.bookmarks.find((item) => item.url === bookmark.url && item.id !== bookmark.id);
    if (duplicate) return { ...previous, bookmarks: previous.bookmarks.map((item) => item.id === duplicate.id ? { ...bookmark, id: duplicate.id, createdAt: duplicate.createdAt } : item) };
    return { ...previous, bookmarks: [...previous.bookmarks.filter((item) => item.id !== bookmark.id), bookmark] };
  });

  const deleteBookmark = (id: string) => updateBookmarks((previous) => ({ ...previous, bookmarks: previous.bookmarks.filter((bookmark) => bookmark.id !== id) }));
  const createBookmarkFolder = (folder: BookmarkFolder) => updateBookmarks((previous) => ({ ...previous, folders: [...previous.folders, folder] }));

  useEffect(() => {
    const onState = (event: Event) => {
      const state = (event as CustomEvent<LiveBrowserState>).detail;
      if (typeof state.authorizationEnabled === 'boolean') {
        setPermissions((previous) => previous.useStoredAuthorization === state.authorizationEnabled
          ? previous
          : { ...previous, useStoredAuthorization: state.authorizationEnabled });
      }
      setBrowserConnection(state.connection === 'paused' ? 'paused' : 'live');
      setBrowserDiagnostics(state.diagnostics);
      setTabs((previous) => state.tabs.map((runtimeTab) => {
        const existing = previous.find((tab) => tab.id === runtimeTab.id);
        const history = existing?.history?.length ? existing.history : [runtimeTab.url];
        if (!history.includes(runtimeTab.url)) history.push(runtimeTab.url);
        return {
          id: runtimeTab.id,
          title: runtimeTab.title,
          url: runtimeTab.url,
          favicon: runtimeTab.favicon || existing?.favicon || '🌐',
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
      }));
      if (state.activeTabId) setActiveTabId(state.activeTabId);
    };
    const onDom = (event: Event) => {
      const observation = (event as CustomEvent<LiveBrowserObservation>).detail;
      setTabs((previous) => previous.map((tab) => tab.id === observation.tabId ? {
        ...tab,
        url: observation.url,
        title: observation.title || tab.title,
        elements: observation.elements || [],
        pageContentText: observation.textSummary || '',
        domTree: observation.domTree,
        isLoading: false,
      } : tab));
      setActivity((previous) => ({
        ...previous,
        currentUrl: observation.url,
        currentTabId: observation.tabId,
        status: `Reading ${observation.title || observation.url}`,
      }));
    };
    const onStatus = (event: Event) => {
      const status = (event as CustomEvent<{ connection: BrowserConnection; message: string }>).detail;
      setBrowserConnection(status.connection);
      setBrowserStatus(status.message);
    };
    const onError = (event: Event) => {
      const detail = (event as CustomEvent<{ message: string }>).detail;
      setBrowserStatus(detail.message);
      setActivity((previous) => ({ ...previous, status: detail.message }));
    };

    browserClient.addEventListener('state', onState);
    browserClient.addEventListener('dom', onDom);
    browserClient.addEventListener('status', onStatus);
    browserClient.addEventListener('error', onError);
    void browserClient.connect()
      .then(async () => {
        await browserClient.setAuthorization(permissions.useStoredAuthorization);
        const diagnostics = await browserClient.getDiagnostics().catch(() => null);
        if (diagnostics) setBrowserDiagnostics(diagnostics);
      })
      .catch((error) => {
        setBrowserConnection('offline');
        setBrowserStatus(error instanceof Error ? error.message : String(error));
      });
    return () => {
      browserClient.removeEventListener('state', onState);
      browserClient.removeEventListener('dom', onDom);
      browserClient.removeEventListener('status', onStatus);
      browserClient.removeEventListener('error', onError);
      browserClient.destroy();
    };
  }, [browserClient]);

  // Browser-scoped keyboard shortcuts. They operate on the active tab only.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inBrowserSurface = Boolean(target?.closest('[data-slate-browser-root]'));
      if (!inBrowserSurface && !(e.ctrlKey || e.metaKey)) return;
      const modifier = e.ctrlKey || e.metaKey;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleStepAgent();
      } else if (modifier && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setIsExtractModeActive((prev) => !prev);
      } else if (modifier && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleOpenNewTab('about:blank');
      } else if (modifier && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (activeTabId) void handleCloseTab(activeTabId);
      } else if (modifier && e.key === 'Tab') {
        e.preventDefault();
        if (tabs.length > 1) {
          const currentIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTabId));
          const delta = e.shiftKey ? -1 : 1;
          const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
          handleSelectTab(tabs[nextIndex].id);
        }
      } else if (modifier && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('[data-slate-address-bar="true"]')?.focus();
      } else if (modifier && /^[1-9]$/.test(e.key)) {
        e.preventDefault();
        const index = Number(e.key) === 9 ? tabs.length - 1 : Number(e.key) - 1;
        if (tabs[index]) handleSelectTab(tabs[index].id);
      } else if (e.key === 'Escape') {
        setShowSchemaModal(false);
        setShowPermissionsDrawer(false);
        setShowCodeModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTabId, tabs, activity.goal, isStepLoading]);

  // Page content loader backed by the persistent Slate Browser Chromium runtime.
  const loadPageContent = async (tabId: string, targetUrl: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, isLoading: true } : t))
    );
    try {
      await browserClient.navigate(tabId, targetUrl);
      setBrowserConnection('live');
    } catch (error) {
      if (isLockedEndpointError(error)) {
        const detail = describeLockedEndpoint(error);
        setBrowserConnection('paused');
        setBrowserStatus(`LOCKED ENDPOINT BLOCKED · ${detail}`);
        setTabs((prev) =>
          prev.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t))
        );
        setActivity((prev) => ({
          ...prev,
          status: `Slate Browser blocked a locked endpoint instead of loading raw 403 JSON.`,
          nextAction: 'Open a normal website page, use a login flow, or enable stored authorization only when needed.',
        }));
        addLogEntry({
          type: 'safety',
          message: `[Endpoint Guard] Blocked locked/API endpoint before navigation.`,
          details: detail,
          codeSnippet: `// Navigation blocked by Slate Browser endpoint guard\n// Target: ${targetUrl}`,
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
            title: 'Unavailable page',
            url: targetUrl,
            favicon: undefined,
            elements: [],
            pageContentText: '',
            downloadableFiles: [],
            history,
            historyIndex: history.indexOf(targetUrl),
            isLoading: false,
          };
        })
      );
      setActivity((prev) => ({
        ...prev,
        status: `BROWSER UNAVAILABLE · ${error instanceof Error ? error.message : String(error)}`,
      }));
    }
  };

  // Tab operations
  const handleOpenNewTab = async (url = 'about:blank') => {
    if (browserConnection !== 'offline') {
      try {
        await browserClient.openTab(url);
        return;
      } catch (error) {
        if (isLockedEndpointError(error)) {
          const detail = describeLockedEndpoint(error);
          setBrowserConnection('paused');
          setBrowserStatus(`LOCKED ENDPOINT BLOCKED · ${detail}`);
          setActivity((prev) => ({
            ...prev,
            status: 'Slate Browser blocked a locked endpoint tab request.',
            nextAction: 'Use a normal webpage URL or authenticate through the site UI.',
          }));
          addLogEntry({
            type: 'safety',
            message: `[Endpoint Guard] Refused to open locked/API endpoint in a new tab.`,
            details: detail,
            codeSnippet: `// New tab blocked by Slate Browser endpoint guard\n// Target: ${url}`,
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
      title: url === 'about:blank' ? 'New tab' : 'Unavailable page',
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

  const handleNavigateUrl = (tabId: string, url: string) => {
    loadPageContent(tabId, url);
  };

  const handleBack = async (tabId: string) => {
    if (browserConnection !== 'offline') {
      await browserClient.history(tabId, 'back').catch((error) => setBrowserStatus(error instanceof Error ? error.message : String(error)));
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
              title: prevUrl === 'about:blank' ? 'New tab' : 'Unavailable page',
              elements: [],
              pageContentText: '',
            }
          : t
      )
    );
  };

  const handleForward = async (tabId: string) => {
    if (browserConnection !== 'offline') {
      await browserClient.history(tabId, 'forward').catch((error) => setBrowserStatus(error instanceof Error ? error.message : String(error)));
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
              title: nextUrl === 'about:blank' ? 'New tab' : 'Unavailable page',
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
      void browserClient.activateTab(tabId).catch((error) => setBrowserStatus(error instanceof Error ? error.message : String(error)));
    }
  };

  // Click on a DOM element directly
  const handleElementClick = (element: PageElement) => {
    setActiveActionTargetId(element.id);
    setTimeout(() => setActiveActionTargetId(undefined), 1000);

    // 404 Link Inspector Guard: Prevent navigating to broken links
    if (element.isBroken) {
      addLogEntry({
        type: 'safety',
        message: `[Link Inspector Guard] Bypassed broken link (404 Not Found): "${element.label}"`,
        codeSnippet: `// Bypassed locator("${element.selector}") due to dead HTTP 404 endpoint`,
      });
      setActivity((prev) => ({
        ...prev,
        status: `Bypassed broken 404 link: ${element.label}`,
      }));
      return;
    }

    if (element.risk === 'high' && !permissions.submitApplications) {
      setPendingSafetyApproval({
        id: `approve-${Date.now()}`,
        action: {
          type: 'click',
          element_id: element.id,
          selector: element.selector,
          riskLevel: 'high',
        },
        title: `Submit High-Impact Action: ${element.label}`,
        description: `SLATE BROWSER is attempting to execute action [${element.id}] on ${activeTab.url}.`,
        riskLevel: 'high',
        impactCategory: 'submit_application',
      });
      return;
    }

    if (browserConnection !== 'offline') {
      void browserClient.execute({
        type: 'click',
        element_id: element.id,
        selector: element.selector,
      }, activeTabId).then(() => {
        addLogEntry({
          type: 'action',
          message: `Clicked live Chromium target [${element.id}] "${element.label}"`,
          codeSnippet: `await page.locator("${element.selector}").click();`,
        });
      }).catch((error) => {
        addLogEntry({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      });
      return;
    }

    if (element.href) {
      loadPageContent(activeTabId, element.href);
      addLogEntry({
        type: 'action',
        message: `Followed link [${element.id}] "${element.label}" → ${element.href}`,
        codeSnippet: `await page.locator("${element.selector}").click();`,
      });
    }
    addLogEntry({
      type: 'error',
      message: 'The live browser is unavailable; Slate did not simulate this page action.',
    });
  };

  // "Find Everything Like This" - Visual Scraper Extract Mode
  const handleExtractSimilar = (element: PageElement) => {
    if (browserConnection === 'offline') {
      addLogEntry({
        type: 'error',
        message: 'The live browser is unavailable; Slate did not create simulated extraction results.',
      });
      return;
    }
    void browserClient.execute({ type: 'extract_similar', element_id: element.id, selector: element.selector }, activeTabId)
      .catch((error) => addLogEntry({ type: 'error', message: error instanceof Error ? error.message : String(error) }));
  };

  // Add record to dataset
  const handleAddRecord = (rec: Omit<ExtractedRecord, 'id' | 'extractedAt'>) => {
    const newRecord: ExtractedRecord = {
      ...rec,
      id: `rec-${Date.now()}`,
      extractedAt: new Date().toLocaleTimeString(),
    };
    setExtractedRecords((prev) => [newRecord, ...prev]);
    setActivity((prev) => ({
      ...prev,
      dataPointsCount: prev.dataPointsCount + Object.keys(rec.data || {}).length + 1,
    }));
  };

  const handleQuickExtract = (toolId: string) => {
    if (!activeTab) return;
    const timestamp = new Date().toLocaleTimeString();
    const elements = activeTab.elements || [];
    let title = '';
    let category = 'Page extraction';
    let data: Record<string, any> = {};
    let tags = ['quick-extract', toolId.replace('.', '-')];

    switch (toolId) {
      case 'extract.text':
        title = activeTab.title || activeTab.url;
        category = 'Page text';
        data = { text: activeTab.pageContentText || 'Unavailable from the current observation.' };
        break;
      case 'extract.tables':
        title = `${activeTab.title || activeTab.url} tables`;
        category = 'Tables';
        data = { rows: elements.filter((element) => element.tag === 'table_row').map((element) => ({ label: element.label, selector: element.selector })) };
        break;
      case 'extract.links':
        title = `${activeTab.title || activeTab.url} links`;
        category = 'Links';
        data = { links: elements.filter((element) => element.tag === 'link').map((element) => ({ label: element.label, href: element.href || 'Unavailable' })) };
        break;
      case 'extract.images':
        title = `${activeTab.title || activeTab.url} images`;
        category = 'Images';
        data = { images: elements.filter((element) => element.tag === 'image').map((element) => ({ label: element.label, selector: element.selector })) };
        break;
      case 'extract.metadata':
        title = `${activeTab.title || activeTab.url} metadata`;
        category = 'Metadata';
        data = { title: activeTab.title, url: activeTab.url, loading: activeTab.isLoading, capturedAt: timestamp };
        tags = ['quick-extract', 'metadata'];
        break;
      default:
        return;
    }

    const isEmpty = toolId === 'extract.tables' || toolId === 'extract.links' || toolId === 'extract.images'
      ? Object.values(data)[0].length === 0
      : !activeTab.pageContentText && toolId === 'extract.text';
    if (isEmpty) {
      addLogEntry({
        type: 'system',
        message: `No ${category.toLowerCase()} were exposed by the current live observation. Nothing was fabricated.`,
      });
      return;
    }

    handleAddRecord({ title, category, data, sourceUrl: activeTab.url, tags });
    addLogEntry({
      type: 'data',
      message: `Quick extraction saved ${category.toLowerCase()} from ${activeTab.url}.`,
      codeSnippet: `// Source: BrowserTab observation for ${toolId} at ${timestamp}`,
    });
  };

  const handleDeleteRecord = (id: string) => {
    setExtractedRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const addLogEntry = (entry: Omit<AgentLogEntry, 'id' | 'timestamp'>) => {
    const newLog: AgentLogEntry = {
      ...entry,
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
    };
    setActivity((prev) => ({
      ...prev,
      logs: [newLog, ...prev.logs],
    }));
  };

  // Step Agent Decision Loop
  const handleStepAgent = async () => {
    if (isStepLoading) return;
    setIsStepLoading(true);

    try {
      const decision = await browserClient.requestAgentDecision({
          goal: activity.goal,
          currentUrl: activeTab.url,
          title: activeTab.title,
          textSummary: activeTab.pageContentText,
          elements: activeTab.elements,
          mode,
          permissions,
          historyLogs: activity.logs,
          extractedCount: extractedRecords.length,
          customSchema: activity.currentSchema,
      });

      if (decision.thought) {
        addLogEntry({
          type: 'thought',
          message: decision.thought,
        });
      }

      setActivity((prev) => ({
        ...prev,
        status: decision.statusMessage || 'Executing action',
        nextAction: decision.nextAction || 'Evaluating next DOM node',
      }));

      const act: BrowserAction = decision.action || { type: 'scroll', amount: 200 };

      if (act.type === 'goto' && act.url) {
        loadPageContent(activeTabId, act.url);
        addLogEntry({
          type: 'action',
          message: `Open URL: ${act.url}`,
          action: act,
          codeSnippet: decision.codeSnippet || `await page.goto("${act.url}");`,
        });
      } else if (act.type === 'click' && (act.element_id || act.selector)) {
        const targetEl =
          activeTab.elements.find((e) => e.id === act.element_id) ||
          activeTab.elements.find((e) => e.selector === act.selector) ||
          activeTab.elements[0];

        if (targetEl && targetEl.isBroken) {
          addLogEntry({
            type: 'safety',
            message: `[Safety Guard] AI Agent automatically avoided navigating to 404 broken link: "${targetEl.label}"`,
            codeSnippet: `// Agent filtered out dead endpoint [404 Not Found]`,
          });
          const safeEl = activeTab.elements.find((e) => !e.isBroken && e.id !== targetEl.id);
          if (safeEl) {
            handleElementClick(safeEl);
          }
        } else if (targetEl) {
          handleElementClick(targetEl);
        }
      } else if (act.type === 'extract_data' && act.extractedData) {
        const d = act.extractedData;
        handleAddRecord({
          title: d.title || 'Extracted Entity',
          category: d.category || 'General',
          data: d.data || d,
          sourceUrl: activeTab.url,
          tags: d.tags || ['ai-extracted'],
        });
        addLogEntry({
          type: 'data',
          message: `Extracted record: ${d.title || 'Research Item'}`,
          action: act,
          codeSnippet: decision.codeSnippet || `// Extracted structured text`,
        });
      } else if (act.type === 'extract_similar') {
        const targetEl = activeTab.elements.find((e) => e.id === act.element_id) || activeTab.elements[0];
        if (targetEl) {
          handleExtractSimilar(targetEl);
        }
      } else if (act.type === 'open_tab') {
        handleOpenNewTab(act.url || 'about:blank');
        addLogEntry({
          type: 'action',
          message: `Opened tab: ${act.url}`,
          action: act,
          codeSnippet: `const p2 = await browser.newPage(); await p2.goto("${act.url}");`,
        });
      } else if (['type', 'scroll', 'back', 'forward'].includes(act.type)) {
        await browserClient.execute(act, activeTabId);
        addLogEntry({
          type: 'action',
          message: `Executed live Chromium action (${act.type})`,
          action: act,
          codeSnippet: decision.codeSnippet || `// Executed through BrowserRuntime`,
        });
      } else {
        addLogEntry({
          type: 'action',
          message: `Agent step executed (${act.type})`,
          action: act,
          codeSnippet: decision.codeSnippet || `await page.mouse.wheel(0, 200);`,
        });
      }
    } catch (err) {
      console.error('Step execution error:', err);
      addLogEntry({
        type: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
      setActivity((previous) => ({
        ...previous,
        status: `Agent paused · ${err instanceof Error ? err.message : String(err)}`,
      }));
    } finally {
      setIsStepLoading(false);
    }
  };

  // Continuous Auto-Run Timer Loop
  useEffect(() => {
    let interval: any = null;
    if (isAutoRunning) {
      interval = setInterval(() => {
        handleStepAgent();
      }, activity.autoStepIntervalMs);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isAutoRunning, activeTab, activity.goal]);

  // Apply custom schema from modal
  const handleApplyCustomSchema = (schema: CustomSchema) => {
    setActivity((prev) => ({
      ...prev,
      currentSchema: schema,
      goal: schema.prompt,
    }));
    addLogEntry({
      type: 'system',
      message: `Applied Custom Extraction Schema: "${schema.name}" (${schema.fields.length} fields)`,
      codeSnippet: `const schema = ${schema.jsonTemplate};`,
    });
  };

  return (
      <div data-slate-browser-root="true" className="h-screen w-screen bg-slate-950 text-slate-100 flex flex-row overflow-hidden font-sans select-none selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Left Vertical Navigation Rail */}
      <LeftNavRail activeTab={activeNavTab} onSelectTab={handleNavigationRail} isCollapsed={layout.leftCollapsed} onToggleCollapse={() => updateLayout({ leftCollapsed: !layout.leftCollapsed })} />

      {/* Main Workspace Container */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        {/* Top Command / Header Navbar */}
        <HeaderNavbar
          mode={mode}
          setMode={setMode}
          onOpenPermissions={() => setShowPermissionsDrawer(true)}
          onOpenCode={() => setShowCodeModal(true)}
          onToggleTable={() => setShowTable(!showTable)}
          showTable={showTable}
          extractedCount={extractedRecords.length}
          onSelectPresetGoal={(newGoal, targetUrl, customPrompt) => {
            setActivity((prev) => ({ ...prev, goal: newGoal }));
            loadPageContent(activeTabId, targetUrl);
            if (customPrompt) {
              setShowSchemaModal(true);
            }
          }}
          onNavigate={(url) => {
            if (activeTabId) {
              loadPageContent(activeTabId, url);
            }
          }}
          currentUrl={activeTab?.url}
          isAutoRunning={isAutoRunning}
          isExtractModeActive={isExtractModeActive}
          onToggleExtractMode={() => setIsExtractModeActive(!isExtractModeActive)}
          onOpenSchemaModal={() => setShowSchemaModal(true)}
          onQuickExtract={handleQuickExtract}
          onRunAgent={() => { void handleStepAgent(); }}
          showLayoutMenu={showLayoutMenu}
          onToggleLayoutMenu={() => setShowLayoutMenu((open) => !open)}
          layoutMenu={
            <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-700 bg-slate-950/98 p-2 shadow-2xl">
              <div className="mb-2 px-1 text-[9px] font-bold tracking-widest text-slate-500">PANEL PRESETS</div>
              {[['Focused browser', DEFAULT_LAYOUT], ['Review workspace', { leftCollapsed: true, agentCollapsed: true, workspaceCollapsed: false, bottomCollapsed: false }], ['Automation workspace', { leftCollapsed: true, agentCollapsed: false, workspaceCollapsed: true, bottomCollapsed: true }], ['All panels', { leftCollapsed: false, agentCollapsed: false, workspaceCollapsed: false, bottomCollapsed: false }]].map(([label, changes]) => <button key={String(label)} type="button" onClick={() => { updateLayout(changes as Partial<BrowserLayoutState>); setShowLayoutMenu(false); }} className="mb-1 w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-300 hover:bg-cyan-950 hover:text-cyan-200">{String(label)}</button>)}
              <button type="button" onClick={() => { updateLayout(DEFAULT_LAYOUT); setShowLayoutMenu(false); }} className="mt-1 w-full rounded border border-slate-800 px-2 py-1.5 text-left text-[10px] text-slate-500 hover:text-slate-200">RESET FOCUSED DEFAULT</button>
            </div>
          }
        />

        {/* Main Slate Browser workspace: ~75% browser workspace / ~25% agent activity panel */}
        <main className="flex-1 flex flex-row min-h-0 w-full overflow-hidden relative">
          {/* Central Workspace: Browser Viewport taking top, Bottom Drawer taking bottom */}
          <div className="flex-1 flex flex-col min-w-0 h-full p-3 gap-3 overflow-hidden relative">
            {/* Top Dominant Element: Real Browser Workspace */}
            <div className="flex flex-1 min-h-0 flex-col relative">
              <BrowserContainer
                tabs={tabs}
                activeTabId={activeTabId}
                onSelectTab={handleSelectTab}
                onCloseTab={handleCloseTab}
                onOpenNewTab={handleOpenNewTab}
                onNavigateUrl={handleNavigateUrl}
                onBack={handleBack}
                onForward={handleForward}
                onRefresh={(id) => {
                  if (browserConnection !== 'offline') {
                    void browserClient.history(id, 'reload').catch((error) => setBrowserStatus(error instanceof Error ? error.message : String(error)));
                  } else {
                    void loadPageContent(id, activeTab.url);
                  }
                }}
                onElementClick={handleElementClick}
                showElementOverlay={showElementOverlay}
                setShowElementOverlay={setShowElementOverlay}
                mode={mode}
                suggestedElementId={suggestedElementId}
                activeActionTargetId={activeActionTargetId}
                isAgentRunning={isAutoRunning}
                isExtractModeActive={isExtractModeActive}
                onToggleExtractMode={() => setIsExtractModeActive(!isExtractModeActive)}
                onExtractSimilar={handleExtractSimilar}
                activeActionText={browserStatus || activity.status || activity.nextAction}
                browserClient={browserClient}
                browserConnection={browserConnection}
                browserDiagnostics={browserDiagnostics}
                requestedViewMode={requestedViewMode}
                bookmarkState={bookmarkState}
                onSaveBookmark={saveBookmark}
                onDeleteBookmark={deleteBookmark}
                onCreateBookmarkFolder={createBookmarkFolder}
                onOpenBookmark={(bookmark, newTab) => {
                  updateBookmarks((previous) => ({ ...previous, bookmarks: previous.bookmarks.map((item) => item.id === bookmark.id ? { ...item, lastVisitedAt: new Date().toISOString() } : item) }));
                  if (newTab) void handleOpenNewTab(bookmark.url); else void loadPageContent(activeTabId, bookmark.url);
                }}
                onOpenBookmarksManager={() => setShowBookmarksManager(true)}
                onRunAgent={() => { void handleStepAgent(); }}
                onOpenPermissions={() => setShowPermissionsDrawer(true)}
                onCaptureScreenshot={() => { void browserClient.captureScreenshot(); }}
                onOpenDownloads={() => { setActiveNavTab('files'); setRequestedViewMode('inspector'); }}
                workspacePanelCollapsed={layout.workspaceCollapsed}
                workspacePanelWidth={layout.workspaceWidth}
                onToggleWorkspacePanel={() => updateLayout({ workspaceCollapsed: !layout.workspaceCollapsed })}
                onResizeWorkspacePanel={(width) => updateLayout({ workspaceWidth: width })}
                onResetWorkspacePanel={() => updateLayout({ workspaceWidth: DEFAULT_LAYOUT.workspaceWidth })}
                onViewModeChange={setActiveBrowserViewMode}
              />
            </div>

            {/* Bottom Resizeable Data Drawer */}
            {showTable && (activeBrowserViewMode === 'website' || activeBrowserViewMode === 'data') && (
              <div className="flex min-h-0 flex-col" style={{ height: layout.bottomCollapsed ? 40 : layout.bottomHeight }}>
              <ResizeHandle direction="vertical" value={layout.bottomHeight} min={120} max={Math.max(180, window.innerHeight - 180)} onResize={(height) => updateLayout({ bottomHeight: height, bottomCollapsed: false })} onReset={() => updateLayout({ bottomHeight: DEFAULT_LAYOUT.bottomHeight, bottomCollapsed: false })} label="Data drawer splitter" />
              <DataExtractionTable
                records={extractedRecords}
                onDeleteRecord={handleDeleteRecord}
                onAddRecord={handleAddRecord}
                onNavigateUrl={(url) => loadPageContent(activeTabId, url)}
                onClose={() => setShowTable(false)}
                activeSchemaName={
                  activity.currentSchema?.name || 'General Web Research Dataset'
                }
                logs={activity.logs}
                initialHeight={layout.bottomCollapsed ? 'collapsed' : layout.bottomHeight >= 500 ? '100%' : layout.bottomHeight >= 350 ? '50%' : '25%'}
                fixedHeight={layout.bottomCollapsed ? 40 : layout.bottomHeight}
                onHeightChange={(height) => updateLayout({ bottomCollapsed: height === 'collapsed' })}
              />
              </div>
            )}
          </div>

          {showBookmarksManager && <BookmarksManager state={bookmarkState} currentUrl={activeTab?.url} currentTitle={activeTab?.title} currentFavicon={activeTab?.favicon} onSave={saveBookmark} onDelete={deleteBookmark} onCreateFolder={createBookmarkFolder} onOpen={(bookmark, newTab) => { updateBookmarks((previous) => ({ ...previous, bookmarks: previous.bookmarks.map((item) => item.id === bookmark.id ? { ...item, lastVisitedAt: new Date().toISOString() } : item) })); if (newTab) void handleOpenNewTab(bookmark.url); else void loadPageContent(activeTabId, bookmark.url); setShowBookmarksManager(false); }} onClose={() => setShowBookmarksManager(false)} />}

          {/* Right Column: Agent Activity HUD Sidebar */}
          {!layout.agentCollapsed && <ResizeHandle direction="horizontal" value={layout.agentWidth} min={260} max={520} onResize={(width) => updateLayout({ agentWidth: width })} onReset={() => updateLayout({ agentWidth: DEFAULT_LAYOUT.agentWidth })} label="Agent panel splitter" />}
          <div style={{ width: layout.agentCollapsed ? 40 : layout.agentWidth }} className="flex min-h-0 shrink-0 transition-[width] duration-200">
          <AgentActivityPanel
            activity={{
              ...activity,
              permissions,
              isAutoRunning,
              isExtractModeActive,
            }}
            onUpdateGoal={(newGoal) =>
              setActivity((prev) => ({ ...prev, goal: newGoal }))
            }
            onStepAgent={handleStepAgent}
            onToggleAutoRun={() => setIsAutoRunning(!isAutoRunning)}
            onResetAgent={() =>
              setActivity((prev) => ({
                ...prev,
                sourcesCount: 1,
                dataPointsCount: extractedRecords.length,
                status: 'Idle',
                logs: [],
              }))
            }
            isStepLoading={isStepLoading}
            onOpenPermissions={() => setShowPermissionsDrawer(true)}
            onOpenCode={() => setShowCodeModal(true)}
            onSelectAbility={(ab) =>
              setActivity((prev) => ({ ...prev, activeAbility: ab }))
            }
            isCollapsed={layout.agentCollapsed}
            onToggleCollapse={() => updateLayout({ agentCollapsed: !layout.agentCollapsed })}
          />
          </div>
        </main>
      </div>

      {/* Safety Guardrail Approval Modal */}
      <SafetyModal
        pendingApproval={pendingSafetyApproval}
        onApprove={() => setPendingSafetyApproval(null)}
        onDeny={() => setPendingSafetyApproval(null)}
      />

      {/* Playwright Code Modal */}
      <PlaywrightCodeModal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        logs={activity.logs}
      />

      {/* Permissions Drawer */}
      <PermissionsDrawer
        isOpen={showPermissionsDrawer}
        onClose={() => setShowPermissionsDrawer(false)}
        permissions={permissions}
        onUpdatePermissions={updatePermissions}
      />

      {/* Custom Schema Generator Modal */}
      <CustomSchemaModal
        isOpen={showSchemaModal}
        onClose={() => setShowSchemaModal(false)}
        onApplySchema={handleApplyCustomSchema}
        initialPrompt={activity.goal}
      />
    </div>
  );
}
