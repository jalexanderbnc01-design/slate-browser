import type { BrowserRuntime } from './BrowserRuntime';
import type { OperatorStore } from './OperatorStore';

export type SlateClientApp =
  | 'Slate AI'
  | 'Slate Notes'
  | 'Slate Evidence'
  | 'Slate File Browser'
  | 'Flow Deck'
  | 'Slate Regimen'
  | 'Automation Manager'
  | 'OpenClaw'
  | 'External Authorized App';

export interface SlateCapabilityDescriptor {
  id: string;
  name: string;
  category: 'navigation' | 'intelligence' | 'interaction' | 'extraction' | 'workflows' | 'research' | 'governance';
  description: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'DELETE';
  requiresApprovalForSensitive: boolean;
  supportedConsumers: SlateClientApp[];
}

export const AUTHORIZED_SLATE_CONSUMERS: SlateClientApp[] = [
  'Slate AI',
  'Slate Notes',
  'Slate Evidence',
  'Slate File Browser',
  'Flow Deck',
  'Slate Regimen',
  'Automation Manager',
  'OpenClaw',
  'External Authorized App',
];

export const SLATE_CAPABILITY_CATALOG: SlateCapabilityDescriptor[] = [
  {
    id: 'browser.state',
    name: 'Read Browser Session & Tabs',
    category: 'navigation',
    description: 'Inspect active tabs, viewport size, profile isolation, and connection status.',
    endpoint: '/api/browser/state',
    method: 'GET',
    requiresApprovalForSensitive: false,
    supportedConsumers: AUTHORIZED_SLATE_CONSUMERS,
  },
  {
    id: 'browser.intelligence',
    name: 'Extract Page Intelligence',
    category: 'intelligence',
    description: 'Read title, URL, visible text, headings, links, tables, forms, buttons, images, accessibility, and redacted metadata.',
    endpoint: '/api/browser/tabs/:tabId/intelligence',
    method: 'GET',
    requiresApprovalForSensitive: false,
    supportedConsumers: ['Slate AI', 'Slate Notes', 'Slate Evidence', 'OpenClaw', 'External Authorized App'],
  },
  {
    id: 'browser.action.verified',
    name: 'Execute Verified Browser Action',
    category: 'interaction',
    description: 'Execute click, type, select, scroll, wait, navigate, tab ops, screenshot, or download with post-action verification.',
    endpoint: '/api/slate/invoke',
    method: 'POST',
    requiresApprovalForSensitive: true,
    supportedConsumers: ['Slate AI', 'Flow Deck', 'Automation Manager', 'OpenClaw', 'External Authorized App'],
  },
  {
    id: 'browser.workflows',
    name: 'Manage & Replay Recorded Workflows',
    category: 'workflows',
    description: 'List, save, validate, and replay recorded non-sensitive user browser workflows.',
    endpoint: '/api/slate/workflows',
    method: 'GET',
    requiresApprovalForSensitive: true,
    supportedConsumers: ['Flow Deck', 'Slate Regimen', 'Automation Manager', 'Slate AI', 'OpenClaw'],
  },
  {
    id: 'browser.research',
    name: 'Collect & Read Sourced Research Artifacts',
    category: 'research',
    description: 'Store and query cited excerpts, tables, screenshots, metadata, downloads, and notes.',
    endpoint: '/api/slate/research',
    method: 'GET',
    requiresApprovalForSensitive: false,
    supportedConsumers: ['Slate AI', 'Slate Notes', 'Slate Evidence', 'Slate File Browser'],
  },
  {
    id: 'browser.downloads',
    name: 'Access Downloaded Files',
    category: 'extraction',
    description: 'Inspect and retrieve files captured by Chromium inside the confined downloads folder.',
    endpoint: '/api/slate/downloads',
    method: 'GET',
    requiresApprovalForSensitive: false,
    supportedConsumers: ['Slate File Browser', 'Slate Evidence', 'Slate AI'],
  },
  {
    id: 'browser.traces',
    name: 'Inspect Verified AI Action Traces',
    category: 'governance',
    description: 'Audit action IDs, task IDs, approval states, verification checks, and error records.',
    endpoint: '/api/slate/traces',
    method: 'GET',
    requiresApprovalForSensitive: false,
    supportedConsumers: AUTHORIZED_SLATE_CONSUMERS,
  },
];

export class SlateIntegrationRegistry {
  constructor(
    private readonly runtime: BrowserRuntime,
    private readonly store: OperatorStore,
  ) {}

  getManifest() {
    return {
      runtimeId: this.runtime.sessionId,
      authoritativeEngine: this.runtime.isVirtualMode() ? 'virtual-fallback' : 'playwright-chromium',
      consumers: AUTHORIZED_SLATE_CONSUMERS,
      capabilities: SLATE_CAPABILITY_CATALOG,
    };
  }

  async invoke(capabilityId: string, params: Record<string, any> = {}, caller: SlateClientApp = 'Slate AI') {
    const tabId = typeof params.tabId === 'string' && params.tabId ? params.tabId : undefined;
    switch (capabilityId) {
      case 'browser.state':
        return { caller, data: await this.runtime.getState() };
      case 'browser.intelligence':
        return { caller, data: await this.runtime.observeIntelligence(tabId) };
      case 'browser.navigate':
        return { caller, data: await this.runtime.executeVerified({ type: 'goto', url: String(params.url || '') }, tabId) };
      case 'browser.action.verified':
        return { caller, data: await this.runtime.executeVerified(params.action || params, tabId) };
      case 'browser.workflows':
        return { caller, data: this.store.listWorkflows() };
      case 'browser.research':
        return { caller, data: this.store.listArtifacts() };
      case 'browser.downloads':
        return { caller, data: this.runtime.getDownloads() };
      case 'browser.traces':
        return { caller, data: this.store.listTraces(typeof params.taskId === 'string' ? params.taskId : undefined) };
      default:
        throw new Error(`Unknown Slate Browser capability: ${capabilityId}`);
    }
  }
}
