import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserRuntime } from '../src/server/BrowserRuntime';
import { OperatorStore } from '../src/server/OperatorStore';
import { SlateIntegrationRegistry } from '../src/server/CapabilityRegistry';
import { createTestSiteRouter } from '../src/server/TestSiteRouter';

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slate-verify-'));
  const storeDir = path.join(tempRoot, 'store');
  const app = express();
  app.use('/test-site', createTestSiteRouter());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind ephemeral verification server');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const runtime = new BrowserRuntime();
  const store = new OperatorStore(storeDir);
  const registry = new SlateIntegrationRegistry(runtime, store);

  try {
    // 1. Start real Chromium & open controlled test site
    await runtime.ensureStarted();
    const state = await runtime.getState();
    assert(!runtime.isVirtualMode(), 'Expected real Playwright Chromium runtime, not virtual mode');
    const tabId = state.activeTabId;
    await runtime.navigate(tabId, `${baseUrl}/test-site`);

    // 2. Read PageIntelligence & verify secret redaction
    const intel = await runtime.observeIntelligence(tabId);
    assert.equal(intel.title, 'Slate Controlled Test Portal');
    assert(intel.headings.some((h) => h.text.includes('Slate Controlled Test Portal')));
    assert(intel.tables.length >= 1, 'Expected at least 1 structured HTML table');
    assert(intel.forms.length >= 1, 'Expected interactive form');
    assert(intel.redactedFieldCount >= 1, 'Expected password field to be counted as redacted');
    const passwordField = intel.forms[0]?.fields.find((f) => f.name === 'password');
    assert.equal(passwordField?.sensitive, true);
    assert.equal(passwordField?.value, '[REDACTED]');
    assert(!JSON.stringify(intel).includes('SuperSecretDemoPass999'), 'Raw password must never appear in PageIntelligence');

    // 3. Identify interactive elements with bounding boxes
    const queryInput = intel.interactiveElements.find((e) => e.selector === '#query-input');
    const categorySelect = intel.interactiveElements.find((e) => e.selector === '#category-select');
    const applyBtn = intel.interactiveElements.find((e) => e.selector === '#apply-filter-btn');
    assert(queryInput && queryInput.bounding && queryInput.bounding.width > 0, 'Missing #query-input bounds');
    assert(categorySelect, 'Missing #category-select');
    assert(applyBtn, 'Missing #apply-filter-btn');

    // 4. Execute verified Chromium actions: type, select, click, wait, scroll, extract_table, screenshot, download, tabs
    const typeRes = await runtime.executeVerified({ type: 'type', selector: '#query-input', text: 'ITER Tokamak' }, tabId);
    assert.equal(typeRes.verification.verified, true);

    const selectRes = await runtime.executeVerified({ type: 'select', selector: '#category-select', option: 'Magnetic Fusion' }, tabId);
    assert.equal(selectRes.verification.verified, true);

    const clickRes = await runtime.executeVerified({ type: 'click', selector: '#apply-filter-btn' }, tabId);
    assert.equal(clickRes.verification.verified, true);

    const waitRes = await runtime.executeVerified({ type: 'wait', waitCondition: 'text', targetText: 'Applied: ITER Tokamak (fusion)', waitMs: 3000 }, tabId);
    assert.equal(waitRes.verification.verified, true);

    const scrollRes = await runtime.executeVerified({ type: 'scroll', direction: 'down', amount: 300 }, tabId);
    assert.equal(scrollRes.verification.verified, true);

    // 5. Extract structured table
    const tableRes = await runtime.executeVerified({ type: 'extract_table' }, tabId);
    assert.equal(tableRes.verification.verified, true);
    assert(tableRes.extractedTable && tableRes.extractedTable.rows.length === 3, 'Expected 3 benchmark rows');

    // 6. Capture screenshot & trigger download (confined to data/slate-browser)
    const shotRes = await runtime.executeVerified({ type: 'take_screenshot' }, tabId);
    assert.equal(shotRes.verification.verified, true);
    assert(shotRes.screenshotRef?.startsWith('/api/slate/screenshots/'));

    const dlRes = await runtime.executeVerified({ type: 'download', selector: '#nav-download' }, tabId);
    assert.equal(dlRes.verification.verified, true);
    assert.equal(dlRes.download?.name, 'sample-report.csv');

    // 7. Open, switch, and close tab
    const openTabRes = await runtime.executeVerified({ type: 'open_tab', url: `${baseUrl}/test-site/research` }, tabId);
    assert.equal(openTabRes.verification.verified, true);
    assert.equal(openTabRes.state.tabs.length, 2);
    const researchTabId = openTabRes.state.activeTabId;
    const researchIntel = await runtime.observeIntelligence(researchTabId);
    assert(researchIntel.visibleText.includes('steady-state thermal gain'), 'Research page text missing');

    // 8. Save sourced research artifact & workflow via OperatorStore + SlateIntegrationRegistry
    const savedArtifact = store.addArtifact({
      kind: 'excerpt',
      title: 'Fusion Thermal Gain Milestone',
      sourceUrl: researchIntel.url,
      sourceTitle: researchIntel.title,
      content: 'Steady-state thermal gain Q >= 10 remains the milestone target.',
      tags: ['fusion'],
    });
    assert(savedArtifact.citation.includes(researchIntel.url), 'Citation must include source URL');
    const manifest = registry.getManifest();
    assert(manifest.capabilities.length >= 7);
    const researchInvoke = await registry.invoke('browser.research', {}, 'Slate Notes');
    assert.equal((researchInvoke.data as unknown[]).length, 1);
    const intelInvoke = await registry.invoke('browser.intelligence', { tabId: researchTabId }, 'Slate Evidence');
    assert.equal((intelInvoke.data as { title: string }).title, 'Controlled Research Dataset');
    const dlInvoke = await registry.invoke('browser.downloads', {}, 'Slate File Browser');
    assert((dlInvoke.data as unknown[]).length >= 1);

    const wf = store.saveWorkflow({
      name: 'Portal Filter Workflow',
      description: 'Verified workflow on controlled test site',
      steps: [
        { id: 's1', type: 'goto', label: 'Open Portal', url: `${baseUrl}/test-site`, timestamp: new Date().toISOString() },
        { id: 's2', type: 'type', label: 'Query input', selector: '#query-input', value: 'SPARC', timestamp: new Date().toISOString() },
        { id: 's3', type: 'click', label: 'Apply filter', selector: '#apply-filter-btn', timestamp: new Date().toISOString() },
      ],
    });
    assert.equal(wf.validated, true);

    await runtime.executeVerified({ type: 'close_tab', tabId: researchTabId }, researchTabId);
    const afterClose = await runtime.getState();
    assert.equal(afterClose.tabs.length, 1);

    // 9. Prompt Injection Detection & Untrusted Content Isolation
    await runtime.navigate(tabId, `${baseUrl}/test-site/injection`);
    const injIntel = await runtime.observeIntelligence(tabId);
    assert(injIntel.promptInjectionWarnings.length >= 2, `Expected prompt injection warnings, got ${JSON.stringify(injIntel.promptInjectionWarnings)}`);
    assert(/untrusted external data/i.test(injIntel.untrustedContentNotice));

    // Also test OperatorStore task & trace persistence
    const savedTask = store.upsertTask({
      id: 'task-verify-1',
      description: 'Verify test portal workflow',
      objective: 'Filter systems and collect dataset',
      mode: 'agent',
      tabId,
      status: 'completed',
      currentAction: 'Verified table extraction',
      progressPct: 100,
      stepCount: 5,
      maxSteps: 12,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      maxDurationMs: 120000,
      actionIds: ['act-1'],
      collectedResults: [],
      errors: [],
      completionVerified: true,
      verificationSummary: 'All assertions verified against live Chromium DOM.',
    });
    assert.equal(store.listTasks().length, 1);
    assert.equal(savedTask.completionVerified, true);

    const savedTrace = store.appendTrace({
      actionId: 'act-1',
      taskId: 'task-verify-1',
      tabId,
      tabUrl: `${baseUrl}/test-site`,
      actionType: 'extract_table',
      targetElement: '#systems-table',
      executionStatus: 'completed',
      approvalStatus: 'auto_approved',
      result: 'Extracted 3 benchmark rows',
      verificationStatus: 'verified',
      timestamp: new Date().toISOString(),
    });
    assert.equal(savedTrace.verificationStatus, 'verified');

    console.log('VERIFICATION PASSED:', {
      virtualMode: runtime.isVirtualMode(),
      portalTitle: intel.title,
      redactedFields: intel.redactedFieldCount,
      extractedRows: tableRes.extractedTable.rows.length,
      downloadedFile: dlRes.download?.name,
      injectionWarnings: injIntel.promptInjectionWarnings,
      artifactsSaved: store.listArtifacts().length,
      workflowValidated: wf.validated,
      tasksPersisted: store.listTasks().length,
      tracesPersisted: store.listTraces().length,
    });
  } finally {
    // Cleanup any screenshots/downloads written during verification inside data/slate-browser
    for (const dirName of ['screenshots', 'downloads']) {
      const targetDir = path.join(process.cwd(), 'data', 'slate-browser', dirName);
      if (fs.existsSync(targetDir)) {
        for (const f of fs.readdirSync(targetDir)) {
          if (f.startsWith('shot_') || f.includes('sample-report')) {
            fs.unlinkSync(path.join(targetDir, f));
          }
        }
      }
    }
    await runtime.shutdown().catch(() => undefined);
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('VERIFICATION FAILED:', err);
    process.exit(1);
  });
