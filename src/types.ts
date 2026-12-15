export type AiCursorState =
  | 'idle'
  | 'targeting'
  | 'moving'
  | 'hovering'
  | 'reading'
  | 'clicking'
  | 'typing'
  | 'scrolling'
  | 'selecting'
  | 'waiting'
  | 'searching'
  | 'thinking'
  | 'interrupted'
  | 'error';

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
  tag:
    | 'button'
    | 'textbox'
    | 'link'
    | 'checkbox'
    | 'select'
    | 'heading'
    | 'text'
    | 'card'
    | 'input'
    | 'table_row'
    | 'image'
    | 'list_item'
    | string;
  role?: string;
  label: string;
  selector: string;
  value?: string;
  href?: string;
  options?: string[];
  sensitive?: boolean;
  interactive: boolean;
  risk?: 'none' | 'low' | 'medium' | 'high';
  bounding?: { x: number; y: number; width: number; height: number };
  extractedMeta?: Record<string, any>;
  isBroken?: boolean;
  httpStatus?: number;
  statusText?: string;
  checkingLink?: boolean;
}

export interface PageIntelligence {
  tabId: string;
  url: string;
  title: string;
  observedAt: string;
  visibleText: string;
  selectedText: string;
  metadata: {
    description?: string;
    canonicalUrl?: string;
    lang?: string;
    author?: string;
    keywords?: string[];
    ogTitle?: string;
    ogDescription?: string;
  };
  headings: Array<{ level: number; text: string; selector: string }>;
  links: Array<{ id: number; text: string; href: string; selector: string }>;
  tables: Array<{
    id: number;
    caption?: string;
    headers: string[];
    rows: string[][];
    rowCount: number;
    selector: string;
  }>;
  forms: Array<{
    id: number;
    selector: string;
    action?: string;
    method?: string;
    fields: Array<{
      name: string;
      type: string;
      label: string;
      selector: string;
      value?: string;
      sensitive: boolean;
      options?: string[];
    }>;
  }>;
  buttons: Array<{ id: number; label: string; selector: string; disabled?: boolean; risk?: string }>;
  images: Array<{ id: number; alt: string; src: string; width: number; height: number }>;
  accessibilitySummary: {
    landmarks: string[];
    ariaAlerts: string[];
    focusableCount: number;
    headingCount: number;
  };
  interactiveElements: PageElement[];
  domTree: Record<string, unknown> | null;
  redactedFieldCount: number;
  promptInjectionWarnings: string[];
  untrustedContentNotice: string;
}

export type BrowserActionType =
  | 'goto'
  | 'click'
  | 'type'
  | 'select'
  | 'scroll'
  | 'back'
  | 'forward'
  | 'reload'
  | 'open_tab'
  | 'switch_tab'
  | 'close_tab'
  | 'read_page'
  | 'take_screenshot'
  | 'extract_data'
  | 'extract_table'
  | 'extract_similar'
  | 'download'
  | 'wait'
  | 'ask_permission';

export interface MouseInputOptions {
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  clickCount?: number;
  buttons?: number;
}

export type ContextTargetKind =
  | 'background'
  | 'link'
  | 'image'
  | 'video'
  | 'audio'
  | 'selection'
  | 'input'
  | 'editable'
  | 'frame';

export interface ContextMenuInspection {
  tabId: string;
  x: number;
  y: number;
  customMenuHandled: boolean;
  targetTypes: ContextTargetKind[];
  pageUrl: string;
  pageTitle: string;
  canGoBack: boolean;
  canGoForward: boolean;
  selectedText: string;
  linkHref?: string;
  linkText?: string;
  imageSrc?: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  videoSrc?: string;
  audioSrc?: string;
  mediaPaused?: boolean;
  mediaMuted?: boolean;
  isInput: boolean;
  inputType?: string;
  isEditable: boolean;
  sensitive: boolean;
  canCut: boolean;
  canCopy: boolean;
  canPaste: boolean;
  isFrame: boolean;
  frameSrc?: string;
  element?: {
    selector: string;
    tag: string;
    id?: string;
    role?: string;
    label: string;
    textSnippet?: string;
    attributes?: Record<string, string>;
    bounding?: { x: number; y: number; width: number; height: number };
  };
}

export interface BrowserAction {
  type: BrowserActionType;
  url?: string;
  selector?: string;
  element_id?: number;
  text?: string;
  option?: string;
  amount?: number;
  direction?: 'up' | 'down';
  tabId?: string;
  waitCondition?: 'load' | 'networkidle' | 'selector' | 'text' | 'timeout';
  waitMs?: number;
  targetText?: string;
  downloadUrl?: string;
  extractedData?: Record<string, any>;
  reasoning?: string;
  riskLevel?: 'none' | 'low' | 'medium' | 'high';
  actionDetails?: string;
}

export interface ActionVerificationResult {
  verified: boolean;
  status: 'verified' | 'unverified' | 'failed';
  summary: string;
  checks: string[];
  beforeUrl: string;
  afterUrl: string;
  scrollChanged?: boolean;
  urlChanged?: boolean;
  domChanged?: boolean;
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

export interface DownloadArtifact {
  id: string;
  name: string;
  size: string;
  type: string;
  url: string;
  sourcePageUrl?: string;
  downloadedAt?: string;
  fileRef?: string;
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
  intelligence?: PageIntelligence;
  downloadableFiles?: DownloadArtifact[];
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
  taskId?: string;
  actionId?: string;
  title: string;
  description: string;
  riskLevel: 'medium' | 'high';
  impactCategory:
    | 'purchase'
    | 'submit_application'
    | 'delete_data'
    | 'send_message'
    | 'login'
    | 'download'
    | 'workflow_replay';
}

export interface BrowserTask {
  id: string;
  description: string;
  objective: string;
  mode: AgentMode;
  tabId: string;
  status:
    | 'pending'
    | 'running'
    | 'paused'
    | 'interrupted'
    | 'awaiting_approval'
    | 'completed'
    | 'cancelled'
    | 'failed';
  currentAction: string;
  progressPct: number;
  stepCount: number;
  maxSteps: number;
  startedAt: string;
  updatedAt: string;
  maxDurationMs: number;
  actionIds: string[];
  collectedResults: Array<{
    title: string;
    summary: string;
    sourceUrl: string;
    timestamp: string;
  }>;
  errors: string[];
  completionVerified: boolean;
  verificationSummary?: string;
}

export interface ActionTraceEntry {
  actionId: string;
  taskId: string;
  tabId: string;
  tabUrl: string;
  actionType: BrowserActionType | string;
  targetElement: string;
  selector?: string;
  coordinates?: { x: number; y: number };
  executionStatus: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  approvalStatus: 'auto_approved' | 'pending' | 'approved' | 'denied';
  result: string;
  verificationStatus: 'pending' | 'verified' | 'unverified' | 'failed';
  verificationDetails?: string;
  timestamp: string;
  errorDetails?: string;
}

export interface RecordedStep {
  id: string;
  type: 'goto' | 'click' | 'type' | 'select' | 'scroll' | 'switch_tab' | 'download' | 'wait';
  label: string;
  url?: string;
  selector?: string;
  value?: string;
  option?: string;
  direction?: 'up' | 'down';
  amount?: number;
  waitCondition?: 'load' | 'networkidle' | 'selector' | 'text' | 'timeout';
  waitMs?: number;
  tabId?: string;
  timestamp: string;
  redacted?: boolean;
}

export interface RecordedWorkflow {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  validated: boolean;
  validationNotes?: string;
  steps: RecordedStep[];
}

export interface ResearchArtifact {
  id: string;
  kind: 'source' | 'excerpt' | 'screenshot' | 'metadata' | 'table' | 'download' | 'note';
  title: string;
  sourceUrl: string;
  sourceTitle: string;
  collectedAt: string;
  citation: string;
  content?: string;
  metadata?: Record<string, unknown>;
  tableData?: { headers: string[]; rows: string[][] };
  fileRef?: string;
  tags: string[];
}
