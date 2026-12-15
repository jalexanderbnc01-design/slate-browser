export type ToolStatus = 'READY' | 'NOT CONFIGURED' | 'UNAVAILABLE';
export type ToolCategory = 'BROWSER' | 'RESEARCH' | 'DATA' | 'SOURCES' | 'TOOLS' | 'SETTINGS';

export interface OsirisToolDefinition {
  id: string;
  displayName: string;
  category: ToolCategory;
  description: string;
  executionType: 'local-observation' | 'existing-agent' | 'existing-modal' | 'existing-mode' | 'not-configured';
  status: ToolStatus;
  supportedActions: string[];
  permissions: string[];
  configuration: string;
  errorState?: string;
}

export const OSIRIS_TOOL_REGISTRY: OsirisToolDefinition[] = [
  {
    id: 'extract.text',
    displayName: 'Page text',
    category: 'DATA',
    description: 'Save the current live page text as a record.',
    executionType: 'local-observation',
    status: 'READY',
    supportedActions: ['read', 'save record'],
    permissions: ['readPages'],
    configuration: 'BrowserTab.pageContentText',
  },
  {
    id: 'extract.tables',
    displayName: 'Tables',
    category: 'DATA',
    description: 'Save table rows exposed by the current page observation.',
    executionType: 'local-observation',
    status: 'READY',
    supportedActions: ['read', 'save record'],
    permissions: ['readPages'],
    configuration: 'BrowserTab.elements table_row targets',
  },
  {
    id: 'extract.links',
    displayName: 'Links',
    category: 'DATA',
    description: 'Save visible links and their destinations from the current observation.',
    executionType: 'local-observation',
    status: 'READY',
    supportedActions: ['read', 'save record'],
    permissions: ['readPages'],
    configuration: 'BrowserTab.elements link targets',
  },
  {
    id: 'extract.images',
    displayName: 'Images',
    category: 'DATA',
    description: 'Save image targets exposed by the current page observation.',
    executionType: 'local-observation',
    status: 'READY',
    supportedActions: ['read', 'save record'],
    permissions: ['readPages'],
    configuration: 'BrowserTab.elements image targets',
  },
  {
    id: 'extract.metadata',
    displayName: 'Metadata',
    category: 'DATA',
    description: 'Save the live tab title, URL, and page status.',
    executionType: 'local-observation',
    status: 'READY',
    supportedActions: ['read', 'save record'],
    permissions: ['readPages'],
    configuration: 'BrowserTab.url and BrowserTab.title',
  },
  {
    id: 'extract.structured-json',
    displayName: 'Structured JSON',
    category: 'RESEARCH',
    description: 'Ask the existing Slate Agent to produce a structured extraction.',
    executionType: 'existing-agent',
    status: 'READY',
    supportedActions: ['read', 'agent decision', 'save record'],
    permissions: ['readPages'],
    configuration: '/api/agent/decide',
  },
  {
    id: 'extract.ai-fields',
    displayName: 'AI field detection',
    category: 'RESEARCH',
    description: 'Run the existing agent against the current page and active goal.',
    executionType: 'existing-agent',
    status: 'READY',
    supportedActions: ['read', 'agent decision'],
    permissions: ['readPages'],
    configuration: '/api/agent/decide',
  },
  {
    id: 'extract.custom-schema',
    displayName: 'Custom schema',
    category: 'RESEARCH',
    description: 'Open the existing custom-schema generator.',
    executionType: 'existing-modal',
    status: 'READY',
    supportedActions: ['configure schema'],
    permissions: ['readPages'],
    configuration: 'CustomSchemaModal',
  },
  {
    id: 'automation.record-actions',
    displayName: 'Record actions',
    category: 'TOOLS',
    description: 'Browser action recording is not exposed by the current Slate Browser client.',
    executionType: 'not-configured',
    status: 'NOT CONFIGURED',
    supportedActions: [],
    permissions: [],
    configuration: 'No recorder endpoint in browserSession.ts',
    errorState: 'NOT CONFIGURED: no existing recorder service is registered.',
  },
  {
    id: 'automation.run-workflow',
    displayName: 'Run browser workflow',
    category: 'TOOLS',
    description: 'Workflow execution requires an existing saved workflow reference.',
    executionType: 'not-configured',
    status: 'NOT CONFIGURED',
    supportedActions: [],
    permissions: [],
    configuration: 'No workflow selector is registered in this module',
    errorState: 'NOT CONFIGURED: refusing to invent a workflow lifecycle.',
  },
  {
    id: 'automation.crawl-links',
    displayName: 'Crawl linked pages',
    category: 'SOURCES',
    description: 'Multi-page crawling is not exposed by the current browser client.',
    executionType: 'not-configured',
    status: 'NOT CONFIGURED',
    supportedActions: [],
    permissions: [],
    configuration: 'No crawl scope or queue service is registered',
    errorState: 'NOT CONFIGURED: no crawl queue is available.',
  },
  {
    id: 'automation.schedule-extraction',
    displayName: 'Schedule extraction',
    category: 'TOOLS',
    description: 'Scheduling requires a registered Slate automation target and schedule.',
    executionType: 'not-configured',
    status: 'NOT CONFIGURED',
    supportedActions: [],
    permissions: [],
    configuration: 'No schedule target is exposed by this module',
    errorState: 'NOT CONFIGURED: no safe schedule binding is available.',
  },
];

export function getTool(id: string) {
  return OSIRIS_TOOL_REGISTRY.find((tool) => tool.id === id);
}
