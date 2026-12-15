import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Camera,
  ChevronRight,
  Code2,
  Copy,
  Crosshair,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Frame,
  Image as ImageIcon,
  Link2,
  Pause,
  Play,
  Printer,
  RotateCw,
  ScanSearch,
  Scissors,
  Search,
  Send,
  Sparkles,
  TextCursorInput,
  Volume2,
  VolumeX,
  ClipboardPaste,
} from 'lucide-react';
import type { ContextMenuInspection } from '../types';

export type ContextMenuActionId =
  | 'back'
  | 'forward'
  | 'reload'
  | 'open_link_tab'
  | 'open_link_window'
  | 'copy_link'
  | 'save_link'
  | 'open_image_tab'
  | 'save_image'
  | 'copy_image'
  | 'media_toggle_play'
  | 'media_toggle_mute'
  | 'copy_media_url'
  | 'save_media'
  | 'open_frame_tab'
  | 'copy_frame_url'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'select_all'
  | 'search_selection'
  | 'print'
  | 'view_source'
  | 'inspect_element'
  | 'copy_page_url'
  | 'copy_selector'
  | 'copy_element_text'
  | 'copy_markdown_link'
  | 'ai_ask'
  | 'ai_explain_selection'
  | 'ai_summarize'
  | 'ai_analyze_image'
  | 'ai_extract_element'
  | 'ai_inspect_dom'
  | 'ai_save_research'
  | 'ai_send_evidence'
  | 'ai_capture_screenshot';

interface BrowserContextMenuProps {
  x: number;
  y: number;
  context: ContextMenuInspection;
  slateEvidenceConnected: boolean;
  onClose: () => void;
  onAction: (actionId: ContextMenuActionId, context: ContextMenuInspection) => void;
}

interface MenuItemRowProps {
  icon: React.ElementType;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  accent?: boolean;
  badge?: string;
  onClick: () => void;
}

const MenuItemRow: React.FC<MenuItemRowProps> = ({
  icon: Icon,
  label,
  shortcut,
  disabled = false,
  accent = false,
  badge,
  onClick,
}) => (
  <button
    type="button"
    role="menuitem"
    disabled={disabled}
    onClick={() => {
      if (!disabled) onClick();
    }}
    className={`group w-full h-[28px] px-2.5 rounded-[6px] flex items-center justify-between gap-3 text-left text-[12.5px] tracking-[-0.01em] transition-colors ${
      disabled
        ? 'text-[#96999F]/40 cursor-not-allowed'
        : accent
        ? 'text-[#ECEDEF] hover:bg-[#FF8A24]/16 hover:text-[#ECEDEF]'
        : 'text-[#ECEDEF] hover:bg-[#FF8A24]/14 hover:text-[#ECEDEF]'
    }`}
  >
    <span className="flex items-center gap-2 min-w-0">
      <Icon
        className={`w-[13.5px] h-[13.5px] shrink-0 transition-colors ${
          disabled
            ? 'text-[#96999F]/35'
            : accent
            ? 'text-[#FF8A24]'
            : 'text-[#96999F] group-hover:text-[#FF8A24]'
        }`}
      />
      <span className="truncate">{label}</span>
    </span>
    {badge ? (
      <span className="shrink-0 text-[10px] font-mono text-[#96999F]/70">
        {badge}
      </span>
    ) : shortcut ? (
      <span className="shrink-0 text-[10.5px] font-mono tabular-nums text-[#96999F]/80">
        {shortcut}
      </span>
    ) : null}
  </button>
);

export const BrowserContextMenu: React.FC<BrowserContextMenuProps> = ({
  x,
  y,
  context,
  slateEvidenceConnected,
  onClose,
  onAction,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: x, top: y });
  const [openSubmenu, setOpenSubmenu] = useState<'frame' | 'export' | null>(null);
  const [flipSubmenuLeft, setFlipSubmenuLeft] = useState(false);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let nextLeft = x;
    let nextTop = y;
    if (nextLeft + rect.width > vw - pad) {
      nextLeft = Math.max(pad, x - rect.width);
    }
    if (nextTop + rect.height > vh - pad) {
      nextTop = Math.max(pad, vh - rect.height - pad);
    }
    setPos({ left: Math.max(pad, nextLeft), top: Math.max(pad, nextTop) });
    setFlipSubmenuLeft(nextLeft + rect.width + 212 > vw - pad);
  }, [x, y, context]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    const handleBlur = () => onClose();
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [onClose]);

  const trigger = (id: ContextMenuActionId) => {
    onAction(id, context);
    onClose();
  };

  const trimmedSelection = context.selectedText.replace(/\s+/g, ' ').trim();
  const selectionPreview = trimmedSelection.length > 22
    ? `${trimmedSelection.slice(0, 22)}…`
    : trimmedSelection;
  const hasMedia = Boolean(context.videoSrc || context.audioSrc);
  const showEditBlock = context.isInput || context.isEditable || Boolean(trimmedSelection);

  const detectedSummary = context.targetTypes
    .filter((t) => t !== 'background')
    .slice(0, 3)
    .join(' · ') || 'page';

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Slate Browser context menu"
      data-slate-context-menu="true"
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 w-[262px] max-h-[calc(100vh-16px)] overflow-y-auto overflow-x-visible rounded-[10px] bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.11] p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.62)] select-none slate-scrollbar"
    >
      {/* Context Target Header */}
      <div className="px-2.5 py-1 mb-0.5 flex items-center justify-between text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#96999F]">
        <span className="truncate">{detectedSummary}</span>
        <span className="tabular-nums text-[#96999F]/70">
          {Math.round(context.x)},{Math.round(context.y)}
        </span>
      </div>

      {/* Link Actions */}
      {context.linkHref && (() => {
        const canOpenHref = /^https?:/i.test(context.linkHref);
        return (
          <div className="space-y-0.5 pb-1 mb-1 border-b border-white/[0.08]">
            <MenuItemRow
              icon={ExternalLink}
              label="Open link in new tab"
              disabled={!canOpenHref}
              onClick={() => trigger('open_link_tab')}
            />
            <MenuItemRow
              icon={ExternalLink}
              label="Open link in new window"
              disabled={!canOpenHref}
              onClick={() => trigger('open_link_window')}
            />
            <MenuItemRow
              icon={Link2}
              label="Copy link address"
              onClick={() => trigger('copy_link')}
            />
            <MenuItemRow
              icon={Download}
              label="Save link as..."
              disabled={!canOpenHref}
              onClick={() => trigger('save_link')}
            />
          </div>
        );
      })()}

      {/* Image Actions */}
      {context.imageSrc && (() => {
        const canOpenImage = /^https?:/i.test(context.imageSrc);
        return (
          <div className="space-y-0.5 pb-1 mb-1 border-b border-white/[0.08]">
            <MenuItemRow
              icon={ImageIcon}
              label="Open image in new tab"
              disabled={!canOpenImage}
              badge={!canOpenImage ? 'Inline' : undefined}
              onClick={() => trigger('open_image_tab')}
            />
            <MenuItemRow
              icon={Download}
              label="Save image as..."
              onClick={() => trigger('save_image')}
            />
            <MenuItemRow
              icon={Copy}
              label="Copy image address"
              onClick={() => trigger('copy_image')}
            />
          </div>
        );
      })()}

      {/* Video / Audio Media Actions */}
      {hasMedia && (
        <div className="space-y-0.5 pb-1 mb-1 border-b border-white/[0.08]">
          <MenuItemRow
            icon={context.mediaPaused ? Play : Pause}
            label={context.mediaPaused ? 'Play' : 'Pause'}
            onClick={() => trigger('media_toggle_play')}
          />
          <MenuItemRow
            icon={context.mediaMuted ? Volume2 : VolumeX}
            label={context.mediaMuted ? 'Unmute' : 'Mute'}
            onClick={() => trigger('media_toggle_mute')}
          />
          <MenuItemRow
            icon={Copy}
            label="Copy media address"
            onClick={() => trigger('copy_media_url')}
          />
          <MenuItemRow
            icon={Download}
            label="Save media as..."
            onClick={() => trigger('save_media')}
          />
        </div>
      )}

      {/* Text / Editable / Selection Actions */}
      {showEditBlock && (
        <div className="space-y-0.5 pb-1 mb-1 border-b border-white/[0.08]">
          {(context.isInput || context.isEditable) && (
            <MenuItemRow
              icon={Scissors}
              label="Cut"
              shortcut="Ctrl+X"
              disabled={!context.canCut}
              onClick={() => trigger('cut')}
            />
          )}
          <MenuItemRow
            icon={Copy}
            label="Copy"
            shortcut="Ctrl+C"
            disabled={!context.canCopy}
            onClick={() => trigger('copy')}
          />
          {(context.isInput || context.isEditable) && (
            <MenuItemRow
              icon={ClipboardPaste}
              label="Paste"
              shortcut="Ctrl+V"
              disabled={!context.canPaste}
              onClick={() => trigger('paste')}
            />
          )}
          <MenuItemRow
            icon={TextCursorInput}
            label="Select all"
            shortcut="Ctrl+A"
            onClick={() => trigger('select_all')}
          />
          {trimmedSelection && (
            <MenuItemRow
              icon={Search}
              label={`Search for "${selectionPreview}"`}
              onClick={() => trigger('search_selection')}
            />
          )}
        </div>
      )}

      {/* Navigation & Conventional Page Actions */}
      <div className="space-y-0.5 pb-1 mb-1 border-b border-white/[0.08]">
        <MenuItemRow
          icon={ArrowLeft}
          label="Back"
          shortcut="Alt+←"
          disabled={!context.canGoBack}
          onClick={() => trigger('back')}
        />
        <MenuItemRow
          icon={ArrowRight}
          label="Forward"
          shortcut="Alt+→"
          disabled={!context.canGoForward}
          onClick={() => trigger('forward')}
        />
        <MenuItemRow
          icon={RotateCw}
          label="Reload"
          shortcut="Ctrl+R"
          onClick={() => trigger('reload')}
        />
        {!showEditBlock && (
          <MenuItemRow
            icon={TextCursorInput}
            label="Select all"
            shortcut="Ctrl+A"
            onClick={() => trigger('select_all')}
          />
        )}
        <MenuItemRow
          icon={Printer}
          label="Print..."
          shortcut="Ctrl+P"
          onClick={() => trigger('print')}
        />
        <MenuItemRow
          icon={FileCode2}
          label="View page source"
          shortcut="Ctrl+U"
          onClick={() => trigger('view_source')}
        />
        <MenuItemRow
          icon={Code2}
          label="Inspect element"
          shortcut="F12"
          onClick={() => trigger('inspect_element')}
        />

        {/* Nested Submenu: Embedded Frame */}
        {context.isFrame && (
          <div
            className="relative"
            onMouseEnter={() => setOpenSubmenu('frame')}
            onMouseLeave={() => setOpenSubmenu((curr) => (curr === 'frame' ? null : curr))}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openSubmenu === 'frame'}
              onClick={() => setOpenSubmenu((curr) => (curr === 'frame' ? null : 'frame'))}
              className={`w-full h-[28px] px-2.5 rounded-[6px] flex items-center justify-between text-[12.5px] transition-colors ${
                openSubmenu === 'frame'
                  ? 'bg-[#FF8A24]/16 text-[#FF8A24]'
                  : 'text-[#ECEDEF] hover:bg-[#FF8A24]/14'
              }`}
            >
              <span className="flex items-center gap-2">
                <Frame className="w-[13.5px] h-[13.5px] text-[#96999F]" />
                <span>Frame</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#96999F]" />
            </button>
            {openSubmenu === 'frame' && (
              <div
                role="menu"
                className={`absolute top-0 z-50 w-48 rounded-[10px] bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.11] p-1 shadow-[0_14px_36px_rgba(0,0,0,0.62)] ${
                  flipSubmenuLeft ? 'right-full mr-1' : 'left-full ml-1'
                }`}
              >
                <MenuItemRow
                  icon={ExternalLink}
                  label="Open frame in new tab"
                  disabled={!context.frameSrc}
                  onClick={() => trigger('open_frame_tab')}
                />
                <MenuItemRow
                  icon={Copy}
                  label="Copy frame address"
                  disabled={!context.frameSrc}
                  onClick={() => trigger('copy_frame_url')}
                />
              </div>
            )}
          </div>
        )}

        {/* Nested Submenu: Copy & Export Details */}
        <div
          className="relative"
          onMouseEnter={() => setOpenSubmenu('export')}
          onMouseLeave={() => setOpenSubmenu((curr) => (curr === 'export' ? null : curr))}
        >
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openSubmenu === 'export'}
            onClick={() => setOpenSubmenu((curr) => (curr === 'export' ? null : 'export'))}
            className={`w-full h-[28px] px-2.5 rounded-[6px] flex items-center justify-between text-[12.5px] transition-colors ${
              openSubmenu === 'export'
                ? 'bg-[#FF8A24]/16 text-[#FF8A24]'
                : 'text-[#ECEDEF] hover:bg-[#FF8A24]/14'
            }`}
          >
            <span className="flex items-center gap-2">
              <Copy className="w-[13.5px] h-[13.5px] text-[#96999F]" />
              <span>Copy details</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[#96999F]" />
          </button>
          {openSubmenu === 'export' && (
            <div
              role="menu"
              className={`absolute top-0 z-50 w-52 rounded-[10px] bg-[#222427]/95 backdrop-blur-[18px] border border-white/[0.11] p-1 shadow-[0_14px_36px_rgba(0,0,0,0.62)] ${
                flipSubmenuLeft ? 'right-full mr-1' : 'left-full ml-1'
              }`}
            >
              <MenuItemRow
                icon={Link2}
                label="Copy page URL"
                onClick={() => trigger('copy_page_url')}
              />
              <MenuItemRow
                icon={Code2}
                label="Copy CSS selector"
                disabled={!context.element?.selector}
                onClick={() => trigger('copy_selector')}
              />
              <MenuItemRow
                icon={FileText}
                label="Copy element text"
                disabled={!context.element?.textSnippet || context.sensitive}
                onClick={() => trigger('copy_element_text')}
              />
              <MenuItemRow
                icon={Copy}
                label="Copy Markdown link"
                onClick={() => trigger('copy_markdown_link')}
              />
            </div>
          )}
        </div>
      </div>

      {/* Slate AI Context Actions */}
      <div className="space-y-0.5">
        <div className="px-2.5 py-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#FF8A24]">
          <Sparkles className="w-3 h-3" />
          <span>Slate AI</span>
        </div>
        <MenuItemRow
          icon={Sparkles}
          label="Ask Slate AI"
          accent
          onClick={() => trigger('ai_ask')}
        />
        <MenuItemRow
          icon={FileText}
          label="Explain selected text"
          accent
          disabled={!trimmedSelection}
          onClick={() => trigger('ai_explain_selection')}
        />
        <MenuItemRow
          icon={FileText}
          label="Summarize webpage"
          accent
          onClick={() => trigger('ai_summarize')}
        />
        <MenuItemRow
          icon={ScanSearch}
          label="Analyze image"
          accent
          disabled={!context.imageSrc}
          onClick={() => trigger('ai_analyze_image')}
        />
        <MenuItemRow
          icon={Database}
          label="Extract element data"
          accent
          disabled={!context.element}
          onClick={() => trigger('ai_extract_element')}
        />
        <MenuItemRow
          icon={Crosshair}
          label="Inspect DOM element"
          accent
          disabled={!context.element}
          onClick={() => trigger('ai_inspect_dom')}
        />
        <MenuItemRow
          icon={BookmarkPlus}
          label="Save to Research"
          accent
          onClick={() => trigger('ai_save_research')}
        />
        <MenuItemRow
          icon={Send}
          label="Send to Slate Evidence"
          accent
          disabled={!slateEvidenceConnected}
          badge={slateEvidenceConnected ? undefined : 'Offline'}
          onClick={() => trigger('ai_send_evidence')}
        />
        <MenuItemRow
          icon={Camera}
          label="Capture screenshot"
          accent
          onClick={() => trigger('ai_capture_screenshot')}
        />
      </div>
    </div>
  );
};
