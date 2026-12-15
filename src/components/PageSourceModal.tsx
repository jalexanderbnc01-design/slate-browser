import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Printer, Search, X } from 'lucide-react';

interface PageSourceModalProps {
  isOpen: boolean;
  url: string;
  title: string;
  html: string;
  truncated?: boolean;
  loading?: boolean;
  onClose: () => void;
}

export const PageSourceModal: React.FC<PageSourceModalProps> = ({
  isOpen,
  url,
  title,
  html,
  truncated = false,
  loading = false,
  onClose,
}) => {
  const [filter, setFilter] = useState('');
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => {
    if (!html) return [];
    const all = html.split('\n');
    const q = filter.trim().toLowerCase();
    return all
      .map((text, idx) => ({ num: idx + 1, text }))
      .filter((line) => !q || line.text.toLowerCase().includes(q))
      .slice(0, 2500);
  }, [html, filter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl h-[78vh] flex flex-col rounded-[12px] bg-[#17191C] border border-white/[0.11] shadow-2xl overflow-hidden">
        <div className="h-12 px-4 bg-[#222427] border-b border-white/[0.09] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCode2 className="w-4 h-4 text-[#FF8A24] shrink-0" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#ECEDEF] truncate">
                Page Source · {title || url}
              </div>
              <div className="text-[11px] font-mono text-[#96999F] truncate">
                {url} {truncated ? '(truncated at 500 KB)' : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 h-7 px-2.5 rounded-[7px] bg-[#111214] border border-white/[0.09]">
              <Search className="w-3.5 h-3.5 text-[#96999F]" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter HTML lines..."
                className="w-40 bg-transparent text-[12px] text-[#ECEDEF] placeholder:text-[#96999F] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(html);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
              className="h-7 px-2.5 rounded-[7px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09] text-[12px] text-[#ECEDEF] flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#FF8A24]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy HTML'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close source viewer"
              className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-[#111214] p-3 font-mono text-[12px] leading-[1.55] text-[#ECEDEF] slate-scrollbar select-text">
          {loading ? (
            <div className="text-[#96999F] p-4">Reading live Chromium DOM source...</div>
          ) : lines.length === 0 ? (
            <div className="text-[#96999F] p-4">No matching HTML lines.</div>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line) => (
                  <tr key={line.num} className="hover:bg-white/[0.03]">
                    <td className="w-12 pr-3 text-right text-[#96999F]/55 select-none align-top tabular-nums">
                      {line.num}
                    </td>
                    <td className="whitespace-pre-wrap break-all text-[#ECEDEF]">
                      {line.text}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

interface PrintPreviewModalProps {
  isOpen: boolean;
  pdfUrl: string;
  pageTitle: string;
  onClose: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  pdfUrl,
  pageTitle,
  onClose,
}) => {
  const iframeRef = React.useRef<HTMLIFrameElement>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl h-[82vh] flex flex-col rounded-[12px] bg-[#17191C] border border-white/[0.11] shadow-2xl overflow-hidden">
        <div className="h-12 px-4 bg-[#222427] border-b border-white/[0.09] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Printer className="w-4 h-4 text-[#FF8A24] shrink-0" />
            <span className="text-[13px] font-semibold text-[#ECEDEF] truncate">
              Print / PDF · {pageTitle || 'Active Webpage'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={pdfUrl}
              download={`${(pageTitle || 'slate-page').replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`}
              className="h-7 px-3 rounded-[7px] bg-[#292B2F] hover:bg-[#35383C] border border-white/[0.09] text-[12px] text-[#ECEDEF] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save PDF</span>
            </a>
            <button
              type="button"
              onClick={() => {
                try {
                  iframeRef.current?.contentWindow?.focus();
                  iframeRef.current?.contentWindow?.print();
                } catch {
                  window.print();
                }
              }}
              className="h-7 px-3 rounded-[7px] bg-[#FF8A24] hover:bg-[#ff9b42] text-[#111214] font-semibold text-[12px] flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 bg-[#111214]">
          <iframe
            ref={iframeRef}
            title="Chromium PDF Print Preview"
            src={pdfUrl}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
};
