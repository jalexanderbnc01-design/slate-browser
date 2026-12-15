import express from 'express';
import http from 'node:http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { WebSocket, WebSocketServer } from 'ws';
import { BrowserRuntime } from './src/server/BrowserRuntime';
import { BrowserStream } from './src/server/BrowserStream';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

function isAllowedOrigin(origin: string, host?: string) {
  if (!origin) return true;
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (host && parsed.host === host) return true;
    if (/\.run\.app$/i.test(parsed.hostname)) return true;
  } catch {
    return false;
  }
  return false;
}

app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  if (origin && isAllowedOrigin(origin, req.headers.host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Slate-Local-Token');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const runtime = new BrowserRuntime();
const browserClients = new Set<WebSocket>();
const browserStream = new BrowserStream({
  onStatus: (connection, message) => broadcastJson({ type: 'browser.status', connection, message, timestamp: Date.now() }),
  onError: (error) => broadcastJson({ type: 'browser.error', message: error.message, timestamp: Date.now() }),
});
let idleShutdownTimer: NodeJS.Timeout | null = null;

function broadcastJson(payload: Record<string, unknown>) {
  const data = JSON.stringify(payload);
  for (const client of browserClients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

function sendClientJson(client: WebSocket, payload: Record<string, unknown>) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(payload));
}

function asyncRoute(handler: (req: express.Request, res: express.Response) => Promise<unknown>) {
  return (req: express.Request, res: express.Response) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      const code = (error as { code?: string })?.code;
      if (code === 'OSIRIS_LOCKED_ENDPOINT_BLOCKED') {
        console.warn('[SLATE BROWSER API]', message);
      } else {
        console.error('[SLATE BROWSER API]', error);
      }
      const status = code === 'OSIRIS_LOCKED_ENDPOINT_BLOCKED'
        ? 403
        : /^(Blocked OSIRIS navigation scheme|Navigation input is required|Invalid browser)/i.test(message) ? 400 : 500;
      res.status(status).json({
        ok: false,
        error: message,
        code,
        url: (error as { url?: string })?.url,
        reason: (error as { reason?: string })?.reason,
      });
    });
  };
}

runtime.on('active-page', ({ page, tabId }) => {
  void browserStream.setPage(page, tabId);
});
runtime.on('state', (state) => broadcastJson({ type: 'browser.state', state }));
runtime.on('dom', (observation) => broadcastJson({ type: 'browser.dom', observation }));
runtime.on('status', (status) => broadcastJson({ type: 'browser.status', ...status }));
runtime.on('frame', ({ buffer, metadata }: { buffer: Buffer; metadata: Record<string, unknown> }) => {
  const metadataBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(metadataBuffer.length, 0);
  const packet = Buffer.concat([header, metadataBuffer, buffer]);
  for (const client of browserClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(packet, { binary: true });
    }
  }
});
runtime.on('error', (error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('[SLATE BROWSER Chromium]', message);
  broadcastJson({ type: 'browser.error', message, timestamp: Date.now() });
});

async function buildCanonicalSession(tabId?: string) {
  const [state, diagnostics] = await Promise.all([
    runtime.getState(),
    runtime.getTabDiagnostics(tabId).catch(() => undefined),
  ]);
  const tabs = state.tabs.map((tab) => ({
    tabId: tab.id,
    url: tab.url,
    title: tab.title,
    favicon: tab.favicon,
    canGoBack: tab.canGoBack,
    canGoForward: tab.canGoForward,
    loading: tab.loading,
    lastResponseStatus: diagnostics?.lastHttpStatus ?? 200,
  }));
  const activeTab = tabs.find((t) => t.tabId === (tabId || state.activeTabId)) || tabs[0];
  return {
    session: {
      browserSessionId: state.sessionId,
      activeTabId: state.activeTabId,
      tabs,
      viewport: state.viewport,
      authState: state.authorizationEnabled ? 'AUTHENTICATED' : 'ANONYMOUS',
      diagnostics,
    },
    tab: activeTab,
  };
}

// Server-side Gemini initialization
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY is not set in environment.');
  }
  return new GoogleGenAI({
    apiKey: apiKey || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// Health Check API
app.get('/api/health', (_req, res) => {
  res.json({
    service: 'osiris-browser',
    status: 'ok',
    browser: runtime.getActivePage() ? 'live' : 'idle',
    clients: browserStream.getClientCount(),
    time: new Date().toISOString(),
  });
});

app.post('/api/browser/session', asyncRoute(async (_req, res) => {
  await runtime.ensureStarted();
  const [state, observation] = await Promise.all([runtime.getState(), runtime.observe()]);
  res.json({ ok: true, state, observation });
}));

app.get('/api/browser/state', asyncRoute(async (_req, res) => {
  await runtime.ensureStarted();
  res.json({ ok: true, state: await runtime.getState() });
}));

app.get('/api/browser/observe', asyncRoute(async (req, res) => {
  await runtime.ensureStarted();
  res.json({ ok: true, observation: await runtime.observe(String(req.query.tabId || '')) });
}));

app.post('/api/browser/navigate', asyncRoute(async (req, res) => {
  const state = await runtime.navigate(req.body?.tabId, req.body?.input || req.body?.url || '');
  res.json({ ok: true, state });
}));

app.post('/api/browser/authorization', asyncRoute(async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') {
    res.status(400).json({ ok: false, error: 'Authorization enabled must be a boolean.' });
    return;
  }
  const state = await runtime.setAuthorization(req.body.enabled);
  res.json({ ok: true, state });
}));

app.post('/api/browser/history', asyncRoute(async (req, res) => {
  const action = req.body?.action;
  if (!['back', 'forward', 'reload'].includes(action)) {
    res.status(400).json({ ok: false, error: 'Invalid browser history action.' });
    return;
  }
  const state = await runtime.history(req.body?.tabId, action);
  res.json({ ok: true, state });
}));

app.post('/api/browser/tabs', asyncRoute(async (req, res) => {
  const action = req.body?.action;
  let state;
  if (action === 'open') state = await runtime.openTab(req.body?.url);
  else if (action === 'activate') state = await runtime.activateTab(req.body?.tabId);
  else if (action === 'close') state = await runtime.closeTab(req.body?.tabId);
  else {
    res.status(400).json({ ok: false, error: 'Invalid browser tab action.' });
    return;
  }
  res.json({ ok: true, state });
}));

app.post('/api/browser/execute', asyncRoute(async (req, res) => {
  const state = await runtime.execute(req.body?.action || {}, req.body?.tabId);
  res.json({ ok: true, state });
}));

// Canonical Slate Browser Bridge Endpoints (used by src/services/browserSession.ts)
app.post('/api/browser/sessions', asyncRoute(async (_req, res) => {
  await runtime.ensureStarted();
  const { session } = await buildCanonicalSession();
  res.json({ ok: true, session });
}));

app.get('/api/browser/sessions/:sessionId', asyncRoute(async (_req, res) => {
  await runtime.ensureStarted();
  const { session } = await buildCanonicalSession();
  res.json({ ok: true, session });
}));

app.post('/api/browser/sessions/:sessionId/tabs', asyncRoute(async (req, res) => {
  const state = await runtime.openTab(req.body?.url || 'about:blank');
  const { session, tab } = await buildCanonicalSession(state.activeTabId);
  res.json({ ok: true, session, tab });
}));

app.post('/api/browser/sessions/:sessionId/viewport', asyncRoute(async (req, res) => {
  await runtime.setViewport(Number(req.body?.width), Number(req.body?.height));
  const { session } = await buildCanonicalSession();
  res.json({ ok: true, session });
}));

app.get('/api/browser/sessions/:sessionId/stream-status', asyncRoute(async (_req, res) => {
  await runtime.ensureStarted();
  res.json({ ok: true, ready: true, virtual: runtime.isVirtualMode() });
}));

app.post('/api/browser/tabs/:tabId/navigate', asyncRoute(async (req, res) => {
  await runtime.navigate(req.params.tabId, req.body?.url || req.body?.input || '');
  const { session, tab } = await buildCanonicalSession(req.params.tabId);
  res.json({ ok: true, session, tab });
}));

app.post('/api/browser/tabs/:tabId/history', asyncRoute(async (req, res) => {
  const action = req.body?.action;
  if (!['back', 'forward', 'reload'].includes(action)) {
    res.status(400).json({ ok: false, error: 'Invalid browser history action.' });
    return;
  }
  await runtime.history(req.params.tabId, action);
  const { session, tab } = await buildCanonicalSession(req.params.tabId);
  res.json({ ok: true, session, tab });
}));

app.post('/api/browser/tabs/:tabId/activate', asyncRoute(async (req, res) => {
  await runtime.activateTab(req.params.tabId);
  const { session, tab } = await buildCanonicalSession(req.params.tabId);
  res.json({ ok: true, session, tab });
}));

app.delete('/api/browser/tabs/:tabId', asyncRoute(async (req, res) => {
  await runtime.closeTab(req.params.tabId);
  const { session } = await buildCanonicalSession();
  res.json({ ok: true, session });
}));

app.post('/api/browser/tabs/:tabId/action', asyncRoute(async (req, res) => {
  const type = req.body?.type === 'read' ? 'read_page' : req.body?.type;
  if (type && type !== 'read_page') {
    await runtime.execute({
      type,
      selector: req.body?.selector || req.body?.elementRef,
      text: req.body?.text,
      amount: req.body?.amount,
      direction: req.body?.direction,
    }, req.params.tabId);
  }
  const { session, tab } = await buildCanonicalSession(req.params.tabId);
  res.json({ ok: true, session, tab });
}));

app.post('/api/browser/tabs/:tabId/input', asyncRoute(async (req, res) => {
  const payload = { ...req.body, tabId: req.params.tabId };
  if (payload.type === 'pointer') await runtime.pointer(payload);
  else if (payload.type === 'wheel') await runtime.wheel(payload);
  else if (payload.type === 'key') await runtime.key(payload);
  else if (payload.type === 'text') await runtime.insertText(payload);
  res.json({ ok: true });
}));

app.get('/api/browser/tabs/:tabId/read', asyncRoute(async (req, res) => {
  const observation = await runtime.observe(req.params.tabId);
  const { tab } = await buildCanonicalSession(req.params.tabId);
  res.json({
    ok: true,
    result: {
      tab,
      visibleText: observation.textSummary,
      interactive: observation.elements,
    },
  });
}));

app.post('/api/browser/tabs/:tabId/screenshot', asyncRoute(async (req, res) => {
  const capture = await runtime.captureScreenshotBuffer(req.params.tabId);
  if (!capture) {
    res.status(404).json({ ok: false, error: 'Screenshot unavailable.' });
    return;
  }
  res.json({
    ok: true,
    fileRef: `/api/browser/tabs/${encodeURIComponent(req.params.tabId)}/screenshot.png?t=${Date.now()}`,
  });
}));

app.get('/api/browser/tabs/:tabId/screenshot.png', asyncRoute(async (req, res) => {
  const capture = await runtime.captureScreenshotBuffer(req.params.tabId);
  if (!capture) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', capture.mimeType);
  res.setHeader('Cache-Control', 'no-store');
  res.send(capture.buffer);
}));

app.get('/api/browser/tabs/:tabId/diagnostics', asyncRoute(async (req, res) => {
  const diagnostics = await runtime.getTabDiagnostics(req.params.tabId);
  res.json({ ok: true, diagnostics });
}));

app.get('/api/browser/tabs/:tabId/auth', asyncRoute(async (_req, res) => {
  const state = await runtime.getState();
  res.json({
    ok: true,
    authState: state.authorizationEnabled ? 'AUTHENTICATED' : 'ANONYMOUS',
    authorizationEnabled: state.authorizationEnabled,
  });
}));

// Auto-complete Search Suggestions Endpoint
app.get('/api/search/suggestions', async (req, res) => {
  try {
    const q = (req.query.q as string) || '';
    if (!q.trim()) {
      return res.json({ query: q, suggestions: [] });
    }

    // Try fetching real auto-complete suggestions from Google Chrome complete API
    try {
      const googleRes = await fetch(
        `https://suggestqueries.google.com/complete/search?client=chrome&q=${encodeURIComponent(q)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(2500),
        }
      );

      if (googleRes.ok) {
        const data = await googleRes.json();
        // Google complete API returns [query, [sug1, sug2, sug3...]]
        if (Array.isArray(data) && Array.isArray(data[1])) {
          const suggestions = data[1].slice(0, 8);
          return res.json({ query: q, suggestions });
        }
      }
    } catch (e) {
      // Fallback if network or CORS restricted
    }

    // High-quality fallback suggestions for research queries
    const queryLower = q.toLowerCase();
    const defaultTopics = [
      'ITER Tokamak nuclear fusion energy project',
      'Gulfstream G700 and Global 8000 aircraft specifications',
      'Columbus OH architecture and engineering directory',
      'Wikipedia nuclear fusion energy formulas',
      'Google search engine',
      'GitHub open source research repositories',
    ];

    const matching = defaultTopics.filter((t) => t.toLowerCase().includes(queryLower));
    const generated = [
      q,
      `${q} research`,
      `${q} specifications`,
      `${q} official documentation`,
      ...matching,
    ];

    const unique = Array.from(new Set(generated)).slice(0, 7);
    return res.json({ query: q, suggestions: unique });
  } catch (err: any) {
    return res.status(500).json({ error: String(err), suggestions: [req.query.q || ''] });
  }
});

// Trending Search Topics API
app.get('/api/search/trending', (_req, res) => {
  const trendingTopics = [
    {
      id: 'trend-1',
      topic: 'ITER Tokamak Fusion Milestone 2026',
      category: 'Nuclear Energy',
      searches: '450K+ queries',
      growth: '+124%',
      query: 'ITER Tokamak Fusion Milestone 2026',
    },
    {
      id: 'trend-2',
      topic: 'Gulfstream G700 Jet Specs & Range',
      category: 'Aviation Fleet',
      searches: '310K+ queries',
      growth: '+92%',
      query: 'Gulfstream G700 Jet Specs & Range',
    },
    {
      id: 'trend-3',
      topic: 'Columbus OH AI Engineering Directory',
      category: 'Local Business',
      searches: '185K+ queries',
      growth: '+67%',
      query: 'Columbus OH AI Engineering Directory',
    },
    {
      id: 'trend-4',
      topic: 'Bombardier Global 8000 Flight Records',
      category: 'Aerospace',
      searches: '220K+ queries',
      growth: '+85%',
      query: 'Bombardier Global 8000 Flight Records',
    },
    {
      id: 'trend-5',
      topic: 'Wikipedia Nuclear Fusion Plasma Formulas',
      category: 'Physics Science',
      searches: '140K+ queries',
      growth: '+43%',
      query: 'Wikipedia Nuclear Fusion Plasma Formulas',
    },
  ];

  return res.json({
    updatedAt: new Date().toISOString(),
    trending: trendingTopics,
  });
});

// AI Agent Decision Endpoint (General Research & Configurable Extraction)
app.post('/api/agent/decide', async (req, res) => {
  try {
    const {
      goal,
      currentUrl,
      title,
      textSummary,
      elements,
      mode,
      permissions,
      historyLogs,
      extractedCount,
      customSchema,
    } = req.body;

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(400).json({
        error: 'Missing GEMINI_API_KEY. Please check Settings > Secrets.',
      });
    }

    const ai = getAiClient();

    // Format elements into readable DOM accessibility tree
    const elementListText = (elements || [])
      .map(
        (el: any) =>
          `[${el.id}] ${el.tag.toUpperCase()} "${el.label}" ${
            el.href ? `(href: ${el.href})` : ''
          } ${el.value ? `(value: ${el.value})` : ''} ${
            el.risk ? `[risk: ${el.risk}]` : ''
          }`
      )
      .join('\n');

    const prompt = `
You are SLATE BROWSER, an AI Web Research & Extraction Browser Agent powered by Playwright & Gemini.
Goal: "${goal}"
Current Mode: ${mode}
Current Tab URL: ${currentUrl}
Page Title: "${title}"
Extracted Records so far: ${extractedCount || 0}
Active Schema / Field Requirements: ${customSchema ? JSON.stringify(customSchema) : 'General Research & Entity Extraction'}

PAGE ACCESSIBILITY TREE / NUMBERED INTERACTIVE ELEMENTS:
${elementListText || 'No interactive elements detected on page.'}

PAGE VISIBLE TEXT (Truncated):
"""
${(textSummary || '').slice(0, 1800)}
"""

PERMISSIONS CONSTRAINTS:
- Fill forms: ${permissions?.fillForms ? 'ALLOWED' : 'REQUIRES_APPROVAL'}
- High Impact / Purchases: ${permissions?.makePurchases ? 'ALLOWED' : 'REQUIRES_APPROVAL'}

RECENT AGENT LOGS:
${(historyLogs || [])
  .slice(-3)
  .map((l: any) => `- ${l.type}: ${l.message}`)
  .join('\n')}

YOUR TASK:
Decide the SINGLE next best browser action to achieve the research/extraction goal across the web.
Available tool actions:
1. open_url: { "type": "goto", "url": "https://..." }
2. click: { "type": "click", "element_id": number, "selector": "..." }
3. type: { "type": "type", "element_id": number, "text": "..." }
4. scroll: { "type": "scroll", "direction": "down" | "up", "amount": 300 }
5. back: { "type": "back" }
6. open_tab: { "type": "open_tab", "url": "https://..." }
7. extract_data: { "type": "extract_data", "extractedData": { "title": "...", "category": "...", "data": { "key": "value" }, "tags": ["tag1"] } }
8. extract_similar: { "type": "extract_similar", "element_id": number, "reasoning": "Extract all matching entities across page" }
9. ask_permission: { "type": "ask_permission", "actionDetails": "Brief explanation why approval is needed", "riskLevel": "high" }

RULES:
- Extract structured facts matching the user's research goal (e.g., aircraft specs, nuclear reactors, company data, quotes, statistics, files).
- Output ONLY valid JSON matching this structure:
{
  "thought": "Your concise 1-sentence step reasoning",
  "statusMessage": "Short UI status, e.g., Extracting aircraft model specifications",
  "nextAction": "Brief summary of next step",
  "action": { ... browser action object ... },
  "codeSnippet": "TypeScript Playwright code for this step"
}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const jsonText = response.text || '{}';
    let parsed = {};
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      parsed = {
        thought: 'Analyzed web page layout and extracted relevant research elements.',
        statusMessage: 'Inspecting page structure for extraction',
        nextAction: 'Evaluating links and data cards',
        action: { type: 'scroll', direction: 'down', amount: 200 },
        codeSnippet: 'await page.mouse.wheel(0, 200);',
      };
    }

    return res.json(parsed);
  } catch (err: any) {
    console.error('Agent decision API error:', err);
    return res.status(500).json({
      error: 'Failed to process agent step',
      details: err?.message || String(err),
    });
  }
});

// Dynamic Custom Schema Generator Endpoint
app.post('/api/schema/generate', async (req, res) => {
  try {
    const { promptText } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(400).json({ error: 'Missing GEMINI_API_KEY' });
    }

    const ai = getAiClient();
    const prompt = `
The user typed a custom web extraction request:
"${promptText}"

Generate a structured extraction schema for Slate Agent.
Return JSON format:
{
  "name": "Short Schema Title (e.g. Aircraft Specs)",
  "entityKey": "aircraft",
  "prompt": "${promptText}",
  "fields": ["field1", "field2", "field3"],
  "jsonTemplate": "{\\n  \\"entityKey\\": [\\n    {\\n      \\"field1\\": \\"\\",\\n      \\"field2\\": \\"\\"\\n    }\\n  ]\\n}"
}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json(parsed);
  } catch (err: any) {
    return res.status(500).json({ error: String(err) });
  }
});

// Dynamic Web Page Generation Proxy for external/custom URLs
app.post('/api/browser/fetch-page', async (req, res) => {
  try {
    const { url } = req.body;

    // Try fetching real site HTML if possible
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const fetchRes = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 OSIRIS-Browser/2.5',
          },
          signal: AbortSignal.timeout(4000),
        });
        if (fetchRes.ok) {
          const html = await fetchRes.text();
          const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
          const title = titleMatch ? titleMatch[1].trim() : url;

          const textOnly = html
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 3000);

          return res.json({
            url,
            title,
            contentHeading: title,
            contentText: textOnly,
            elements: [
              {
                id: 1,
                tag: 'textbox',
                label: 'Search / Input on page',
                selector: 'input',
                interactive: true,
              },
              {
                id: 2,
                tag: 'link',
                label: 'Navigate to Slate Browser Search',
                href: 'https://osiris-search.org',
                selector: 'a',
                interactive: true,
              },
              {
                id: 3,
                tag: 'button',
                label: 'Refresh Page Reader',
                selector: 'button#refresh',
                interactive: true,
              },
            ],
          });
        }
      } catch (fetchErr) {
        // Fallback to Gemini page generator below
      }
    }

    // Generate page representation using Gemini if requested
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const ai = getAiClient();
      const prompt = `Generate a realistic web page snapshot for URL: "${url}".
Return JSON format:
{
  "title": "Page Title",
  "contentHeading": "Main Heading",
  "contentText": "Paragraph text explaining page contents",
  "elements": [
    { "id": 1, "tag": "button" | "link" | "textbox" | "card", "label": "Label text", "selector": "#id", "href": "optional url", "interactive": true, "risk": "none" | "low" | "medium" | "high" }
  ]
}`;
      const genRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });
      const parsed = JSON.parse(genRes.text || '{}');
      return res.json({
        url,
        title: parsed.title || 'Simulated Web Page',
        contentHeading: parsed.contentHeading || 'Web Content',
        contentText: parsed.contentText || 'Web page content loaded.',
        elements: parsed.elements || [],
      });
    }

    return res.json({
      url,
      title: 'Web Page - ' + url,
      contentHeading: 'Web Page Content',
      contentText: `Loaded content for ${url}.`,
      elements: [
        {
          id: 1,
          tag: 'link',
          label: 'Back to Search',
          href: 'https://osiris-search.org',
          selector: 'a',
          interactive: true,
        },
      ],
    });
  } catch (err: any) {
    return res.status(500).json({ error: String(err) });
  }
});

// Start Vite or production static server
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const requestUrl = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`);
    const origin = request.headers.origin || '';
    if (requestUrl.pathname !== '/ws/browser' || !isAllowedOrigin(origin, request.headers.host)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (client) => wss.emit('connection', client, request));
  });

  wss.on('connection', (client) => {
    if (idleShutdownTimer) {
      clearTimeout(idleShutdownTimer);
      idleShutdownTimer = null;
    }
    browserClients.add(client);
    void runtime.ensureStarted()
      .then(async () => {
        if (!runtime.isVirtualMode()) {
          browserStream.addClient(client);
          await browserStream.setPage(runtime.getActivePage(), runtime.getActiveTabId());
        }
        sendClientJson(client, { type: 'browser.state', state: await runtime.getState() });
        sendClientJson(client, { type: 'browser.dom', observation: await runtime.observe() });
        if (runtime.isVirtualMode()) {
          const capture = await runtime.captureScreenshotBuffer();
          if (capture) {
            const metadataBuffer = Buffer.from(JSON.stringify({
              type: 'browser.frame',
              tabId: runtime.getActiveTabId(),
              width: capture.width,
              height: capture.height,
              timestamp: Date.now(),
              source: 'screenshot',
            }), 'utf8');
            const header = Buffer.allocUnsafe(4);
            header.writeUInt32BE(metadataBuffer.length, 0);
            client.send(Buffer.concat([header, metadataBuffer, capture.buffer]), { binary: true });
          }
        }
        sendClientJson(client, { type: 'browser.status', connection: 'live', message: 'Browser session connected.', timestamp: Date.now() });
      })
      .catch((error) => {
        sendClientJson(client, { type: 'browser.error', message: error instanceof Error ? error.message : String(error), timestamp: Date.now() });
      });

    client.on('message', (data, isBinary) => {
      if (isBinary) return;
      let message: Record<string, any>;
      try {
        message = JSON.parse(data.toString());
      } catch {
        sendClientJson(client, { type: 'browser.error', message: 'Invalid browser command payload.', timestamp: Date.now() });
        return;
      }
      const handle = async () => {
        if (message.type === 'browser.pointer') await runtime.pointer(message);
        else if (message.type === 'browser.wheel') await runtime.wheel(message);
        else if (message.type === 'browser.key') await runtime.key(message);
        else if (message.type === 'browser.text') await runtime.insertText(message);
        else if (message.type === 'browser.viewport') await runtime.setViewport(message.width, message.height);
        else if (message.type === 'browser.pause') await browserStream.setPaused(true);
        else if (message.type === 'browser.resume') {
          await browserStream.setPaused(false);
          await browserStream.setPage(runtime.getActivePage(), runtime.getActiveTabId());
          sendClientJson(client, { type: 'browser.state', state: await runtime.getState() });
        }
      };
      void handle().catch((error) => {
        sendClientJson(client, { type: 'browser.error', message: error instanceof Error ? error.message : String(error), timestamp: Date.now() });
      });
    });

    client.on('close', () => {
      browserClients.delete(client);
      browserStream.removeClient(client);
      if (browserClients.size === 0) {
        idleShutdownTimer = setTimeout(() => {
          void browserStream.destroy();
          void runtime.shutdown();
          idleShutdownTimer = null;
        }, 60_000);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SLATE BROWSER Agent running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    if (idleShutdownTimer) clearTimeout(idleShutdownTimer);
    await browserStream.destroy();
    await runtime.shutdown();
    wss.close();
    httpServer.close();
  };
  process.once('SIGINT', () => void shutdown().finally(() => process.exit(0)));
  process.once('SIGTERM', () => void shutdown().finally(() => process.exit(0)));
}

startServer();
