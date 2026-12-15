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
import { slateSecurityMiddleware, getOrCreateLocalToken } from '../src/server/SecurityGuard';

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slate-prod-'));
  const storeDir = path.join(tempRoot, 'store');
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const runtime = new BrowserRuntime();
  const store = new OperatorStore(storeDir);
  const registry = new SlateIntegrationRegistry(runtime, store);

  app.use('/test-site', createTestSiteRouter());
  app.get('/api/auth/local-token', (_req, res) => {
    res.json({ ok: true, token: getOrCreateLocalToken() });
  });

  app.use('/api/slate', slateSecurityMiddleware);

  app.get('/api/slate/state', (_req, res) => {
    res.json({ ok: true, ...store.getSnapshot(), downloads: runtime.getDownloads() });
  });

  app.post('/api/slate/tasks', (req, res) => {
    res.json({ ok: true, task: store.upsertTask(req.body) });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind verification server');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Test Security Hardening: POST /api/slate/tasks without token should return 401
    const unauthRes = await fetch(`${baseUrl}/api/slate/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'Unauthorized task' }),
    });
    assert.equal(unauthRes.status, 401, 'Expected 401 Unauthorized for mutation without local token');

    // 2. Obtain local token and invoke with headers
    const tokenRes = await fetch(`${baseUrl}/api/auth/local-token`);
    const tokenData = await tokenRes.json();
    assert(tokenData.token, 'Expected local token');
    const localToken = tokenData.token;

    const authRes = await fetch(`${baseUrl}/api/slate/state`, {
      headers: {
        'X-Slate-Local-Token': localToken,
        'X-Slate-Consumer': 'Slate AI',
      },
    });
    assert.equal(authRes.status, 200, 'Expected 200 OK with valid local token and consumer header');
    const authData = await authRes.json();
    assert(authData.ok === true);

    // 3. Test Real Chromium & Performance Metrics
    await runtime.ensureStarted();
    const state = await runtime.getState();
    const tabId = state.activeTabId;
    await runtime.navigate(tabId, `${baseUrl}/test-site`);

    const diagnostics = await runtime.getTabDiagnostics(tabId);
    assert(diagnostics.performance, 'Expected performance metrics object in tab diagnostics');
    assert(typeof diagnostics.performance.memoryRssMb === 'number');
    assert(typeof diagnostics.performance.screencastFps === 'number');

    // 4. Test Verified Action Execution
    const outcome = await runtime.executeVerified({ type: 'type', selector: '#query-input', text: 'Production Verification' }, tabId);
    assert.equal(outcome.verification.verified, true);

    console.log('PRODUCTION VERIFICATION PASSED:', {
      tokenAuthWorking: true,
      performanceTelemetry: diagnostics.performance,
      actionVerified: outcome.verification.verified,
    });
  } finally {
    server.closeAllConnections?.();
    server.close();
    await runtime.shutdown().catch(() => undefined);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('PRODUCTION VERIFICATION FAILED:', err);
    process.exit(1);
  });
