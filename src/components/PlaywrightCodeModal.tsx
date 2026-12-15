import React, { useState } from 'react';
import { Code2, Copy, Check, Download, X } from 'lucide-react';
import type { AgentLogEntry } from '../types';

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

  const actionHistoryCode = logs
    .filter((l) => l.action)
    .map((l) => {
      const act = l.action!;
      if (act.type === 'goto') return `  await executeAction(page, { type: "goto", url: ${JSON.stringify(act.url)} });`;
      if (act.type === 'click') return `  await executeAction(page, { type: "click", selector: ${JSON.stringify(act.selector || '#element')} });`;
      if (act.type === 'type') return `  await executeAction(page, { type: "type", selector: ${JSON.stringify(act.selector || '#element')}, text: ${JSON.stringify(act.text || '')} });`;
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
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

${actionHistoryCode || '  await page.goto("https://www.google.com");\n  console.log(await getBrowserState(page));'}

  console.log("Current Page State:", await getBrowserState(page));
}

main().catch(console.error);
`;

  const copyCode = () => {
    void navigator.clipboard?.writeText(fullPlaywrightScript);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const downloadScript = () => {
    const blob = new Blob([fullPlaywrightScript], { type: 'text/typescript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slate_automation_${Date.now()}.ts`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex items-center justify-center p-4">
      <div className="bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.09] rounded-[14px] max-w-3xl w-full p-5 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] flex flex-col max-h-[85vh] text-[#ECEDEF]">
        <div className="flex items-center justify-between border-b border-white/[0.09] pb-3">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-[#FF8A24]" />
            <div>
              <h3 className="text-[14px] font-semibold">
                Browser Automation Script
              </h3>
              <p className="text-[12px] text-[#96999F]">
                Executable Playwright TypeScript exported from recorded AI steps
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="flex items-center gap-1.5 h-8 px-3 rounded-[7px] text-[12.5px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#FF8A24]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={downloadScript}
              className="flex items-center gap-1.5 h-8 px-3 rounded-[7px] text-[12.5px] font-medium bg-[#FF8A24] text-[#111214] hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ts</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close automation script"
              className="p-1.5 text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C] rounded-[6px]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#17191C] border border-white/[0.09] rounded-[9px] p-4 overflow-y-auto font-mono text-[12.5px] text-[#ECEDEF] slate-scrollbar">
          <pre>
            <code>{fullPlaywrightScript}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
