import React, { useState } from 'react';
import { Code2, Copy, Check, Download, X, Terminal } from 'lucide-react';
import { AgentLogEntry } from '../types';

interface PlaywrightCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: AgentLogEntry[];
}

export const PlaywrightCodeModal: React.FC<PlaywrightCodeModalProps> = ({
  isOpen,
  onClose,
  logs,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  // Generate complete Playwright TypeScript script based on user prompt architecture
  const actionHistoryCode = logs
    .filter((l) => l.action)
    .map((l) => {
      const act = l.action!;
      if (act.type === 'goto') return `  await executeAction(page, { type: "goto", url: "${act.url}" });`;
      if (act.type === 'click') return `  await executeAction(page, { type: "click", selector: "${act.selector || '#element'}" });`;
      if (act.type === 'type') return `  await executeAction(page, { type: "type", selector: "${act.selector || '#element'}", text: "${act.text || ''}" });`;
      if (act.type === 'scroll') return `  await executeAction(page, { type: "scroll", amount: ${act.amount || 300} });`;
      if (act.type === 'back') return `  await executeAction(page, { type: "back" });`;
      return `  // Executed ${act.type}`;
    })
    .join('\n');

  const fullPlaywrightScript = `import { chromium, Page } from "playwright";

type BrowserAction =
  | { type: "goto"; url: string }
  | { type: "click"; selector: string }
  | { type: "type"; selector: string; text: string }
  | { type: "scroll"; amount: number }
  | { type: "back" };

async function executeAction(page: Page, action: BrowserAction) {
  switch (action.type) {
    case "goto":
      await page.goto(action.url, { waitUntil: "domcontentloaded" });
      break;

    case "click":
      await page.locator(action.selector).click();
      break;

    case "type":
      await page.locator(action.selector).fill(action.text);
      break;

    case "scroll":
      await page.mouse.wheel(0, action.amount);
      break;

    case "back":
      await page.goBack();
      break;
  }
}

async function getBrowserState(page: Page) {
  return {
    url: page.url(),
    title: await page.title(),
    text: (await page.locator("body").innerText()).slice(0, 15000),
  };
}

async function main() {
  const browser = await chromium.launch({
    headless: false,
  });

  const page = await browser.newPage();

  console.log("Starting Slate Browser Agent sequence...");

  // --- Recorded Agent Action Loop Steps ---
${actionHistoryCode || '  await page.goto("https://columbus-architecture.org");\n  console.log(await getBrowserState(page));'}

  console.log("Current Page State:", await getBrowserState(page));
  
  // Keep browser open for inspection
  // await browser.close();
}

main().catch(console.error);
`;

  const copyCode = () => {
    navigator.clipboard.writeText(fullPlaywrightScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadScript = () => {
    const blob = new Blob([fullPlaywrightScript], { type: 'text/typescript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osiris_browser_agent_${Date.now()}.ts`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Generated Playwright TypeScript Script
              </h3>
              <p className="text-xs text-slate-400">
                Executable Node.js / Playwright code corresponding to Slate Agent steps
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={copyCode}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy TS Code'}</span>
            </button>

            <button
              onClick={downloadScript}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ts</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Code Box */}
        <div className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-y-auto font-mono text-xs text-slate-300">
          <pre>
            <code>{fullPlaywrightScript}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
