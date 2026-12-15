export type AiCursorState = 'idle' | 'targeting' | 'moving' | 'hovering' | 'reading' | 'clicking' | 'typing' | 'scrolling' | 'waiting' | 'searching' | 'error';

export interface CursorPosition {
  x: number;
  y: number;
}

export interface TargetBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
}

export type AgentMode = 'assist' | 'agent' | 'autonomous';

export type PermissionKey = 
  | 'navigate' 
  | 'search' 
  | 'readPages' 
  | 'openTabs' 
  | 'fillForms' 
  | 'submitApplications' 
  | 'makePurchases' 
  | 'deleteData';

export interface AgentPermissions {
  useStoredAuthorization: boolean;
  navigate: boolean;
  search: boolean;
  readPages: boolean;
  openTabs: boolean;
  fillForms: boolean;
  submitApplications: boolean;
  makePurchases: boolean;
  deleteData: boolean;
}

export interface PageElement {
  id: number;
  tag: 'button' | 'textbox' | 'link' | 'checkbox' | 'select' | 'heading' | 'text' | 'card' | 'input' | 'table_row' | 'image' | 'list_item';
  label: string;
  selector: string;
  value?: string;
  href?: string;
  interactive: boolean;
  risk?: 'none' | 'low' | 'medium' | 'high';
  bounding?: { x: number; y: number; width: number; height: number };
  extractedMeta?: Record<string, any>;
  isBroken?: boolean;
  httpStatus?: number;
  statusText?: string;
  checkingLink?: boolean;
}

export type BrowserActionType = 
  | 'goto'
  | 'click'
  | 'type'
  | 'scroll'
  | 'back'
  | 'forward'
  | 'open_tab'
  | 'switch_tab'
  | 'close_tab'
  | 'read_page'
  | 'take_screenshot'
  | 'extract_data'
  | 'extract_similar'
  | 'ask_permission';

export interface BrowserAction {
  type: BrowserActionType;
  url?: string;
  selector?: string;
  element_id?: number;
  text?: string;
  amount?: number;
  direction?: 'up' | 'down';
  tabId?: string;
  extractedData?: Record<string, any>;
  reasoning?: string;
  riskLevel?: 'none' | 'low' | 'medium' | 'high';
  actionDetails?: string;
}

export interface ExtractedRecord {
  id: string;
  title: string;
  sourceUrl: string;
  category: string;
  data: Record<string, any>;
  tags: string[];
  extractedAt: string;
}

export interface ExtractionPresetField {
  id: string;
  label: string;
  enabled: boolean;
  category: 'metadata' | 'content' | 'entities' | 'data' | 'media' | 'structure';
}

export interface CustomSchema {
  name: string;
  entityKey: string;
  prompt: string;
  fields: string[];
  jsonTemplate: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  history: string[];
  historyIndex: number;
  elements: PageElement[];
  isLoading: boolean;
  screenshotUrl?: string;
  pageContentText?: string;
  downloadableFiles?: Array<{ name: string; size: string; type: string }>;
  canGoBack?: boolean;
  canGoForward?: boolean;
  domTree?: Record<string, unknown> | null;
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  type: 'thought' | 'action' | 'safety' | 'data' | 'system' | 'error';
  message: string;
  details?: string;
  action?: BrowserAction;
  codeSnippet?: string;
}

export type AbilityCategory = 'BROWSE' | 'UNDERSTAND' | 'EXTRACT' | 'RESEARCH' | 'ORGANIZE';

export interface AgentActivity {
  goal: string;
  currentUrl: string;
  currentTabId: string;
  status: string;
  sourcesCount: number;
  dataPointsCount: number;
  filesCount: number;
  nextAction?: string;
  logs: AgentLogEntry[];
  permissions: AgentPermissions;
  mode: AgentMode;
  extractedRecords: ExtractedRecord[];
  autoStepIntervalMs: number;
  isAutoRunning: boolean;
  isExtractModeActive: boolean;
  activeAbility: AbilityCategory;
  currentSchema?: CustomSchema;
}

export interface PendingSafetyApproval {
  id: string;
  action: BrowserAction;
  title: string;
  description: string;
  riskLevel: 'medium' | 'high';
  impactCategory: 'purchase' | 'submit_application' | 'delete_data' | 'send_message' | 'login';
}
