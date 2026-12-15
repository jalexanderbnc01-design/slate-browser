import React, { useEffect, useRef, useState } from 'react';
import { Monitor, Radio, WifiOff } from 'lucide-react';
import type { PageElement } from '../types';
import type { AiCursorState, CursorPosition } from '../types';
import type { BrowserConnection, LiveBrowserFrame, OsirisBrowserClient } from '../services/browserSession';
import { AiCursorOverlay } from './AiCursorOverlay';

interface LiveBrowserSurfaceProps {
  client: OsirisBrowserClient;
  connection: BrowserConnection;
  elements?: PageElement[];
  showElementOverlay?: boolean;
  activeTargetId?: number;
  activeActionText?: string;
  cursorPosition?: CursorPosition;
  cursorState?: AiCursorState;
  cursorVisible?: boolean;
  cursorClicking?: boolean;
  showCursorTarget?: boolean;
  showCursorLabels?: boolean;
}

interface DrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

export const LiveBrowserSurface: React.FC<LiveBrowserSurfaceProps> = ({
  client,
  connection,
  elements = [],
  showElementOverlay = false,
  activeTargetId,
  activeActionText,
  cursorPosition = { x: 120, y: 120 },
  cursorState = 'idle',
  cursorVisible = false,
  cursorClicking = false,
  showCursorTarget = true,
  showCursorLabels = true,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRectRef = useRef<DrawRect | null>(null);
  const pendingFrameRef = useRef<{ bitmap: ImageBitmap; sourceWidth: number; sourceHeight: number } | null>(null);
  const animationRef = useRef<number | null>(null);
  const moveFrameRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [frameSource, setFrameSource] = useState<'cdp' | 'screenshot' | null>(null);
  const [displayRect, setDisplayRect] = useState<DrawRect | null>(null);
  // The remote page is rendered into a canvas, so its native scrollbar is not
  // part of the host DOM. Keep a visual, non-interactive thumb in sync with
  // wheel input without introducing another scroll container.
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const draw = () => {
      animationRef.current = null;
      const pending = pendingFrameRef.current;
      if (!pending) return;
      pendingFrameRef.current = null;
      const { bitmap, sourceWidth, sourceHeight } = pending;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(1, root.clientWidth);
      const height = Math.max(1, root.clientHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) {
        bitmap.close();
        return;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#02050a';
      context.fillRect(0, 0, width, height);
      // Pointer coordinates are in the remote page's CSS viewport space.  A
      // screencast bitmap can be device-pixel sized (and is also capped by
      // CDP's maxWidth/maxHeight), so never use bitmap dimensions as the
      // input coordinate space.
      const scale = Math.min(width / sourceWidth, height / sourceHeight);
      const drawWidth = sourceWidth * scale;
      const drawHeight = sourceHeight * scale;
      const x = (width - drawWidth) / 2;
      const y = (height - drawHeight) / 2;
      context.drawImage(bitmap, x, y, drawWidth, drawHeight);
      const nextRect = { x, y, width: drawWidth, height: drawHeight, sourceWidth, sourceHeight };
      drawRectRef.current = nextRect;
      setDisplayRect((current) => current
        && current.x === nextRect.x
        && current.y === nextRect.y
        && current.width === nextRect.width
        && current.height === nextRect.height
        && current.sourceWidth === nextRect.sourceWidth
        && current.sourceHeight === nextRect.sourceHeight
        ? current
        : nextRect);
      bitmap.close();
    };

    const onFrame = (event: Event) => {
      const detail = (event as CustomEvent<LiveBrowserFrame>).detail;
      setFrameSource((current) => current === detail.metadata.source ? current : detail.metadata.source);
      void createImageBitmap(detail.blob).then((bitmap) => {
        pendingFrameRef.current?.bitmap.close();
        const sourceWidth = detail.metadata.width > 0 ? detail.metadata.width : bitmap.width;
        const sourceHeight = detail.metadata.height > 0 ? detail.metadata.height : bitmap.height;
        pendingFrameRef.current = { bitmap, sourceWidth, sourceHeight };
        if (animationRef.current === null) animationRef.current = requestAnimationFrame(draw);
      }).catch(() => undefined);
    };

    client.addEventListener('frame', onFrame);
    return () => {
      client.removeEventListener('frame', onFrame);
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      pendingFrameRef.current?.bitmap.close();
      pendingFrameRef.current = null;
    };
  }, [client]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer: number | null = null;
    const observer = new ResizeObserver(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => client.setViewport(root.clientWidth, root.clientHeight), 150);
    });
    observer.observe(root);
    client.setViewport(root.clientWidth, root.clientHeight);
    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [client]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && document.visibilityState === 'visible') client.resume();
      else client.pause();
    }, { threshold: 0.01 });
    const onVisibility = () => document.visibilityState === 'visible' ? client.resume() : client.pause();
    observer.observe(root);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [client]);

  const mapPoint = (clientX: number, clientY: number) => {
    const root = rootRef.current;
    const draw = drawRectRef.current;
    if (!root || !draw) return null;
    const bounds = root.getBoundingClientRect();
    const localX = clientX - bounds.left;
    const localY = clientY - bounds.top;
    if (localX < draw.x || localY < draw.y || localX > draw.x + draw.width || localY > draw.y + draw.height) return null;
    return {
      x: ((localX - draw.x) / draw.width) * draw.sourceWidth,
      y: ((localY - draw.y) / draw.height) * draw.sourceHeight,
    };
  };

  const flushPointerMove = () => {
    moveFrameRef.current = null;
    const point = lastPointerRef.current;
    if (point) client.sendPointer('move', point.x, point.y);
  };

  const overlayElements = displayRect
    ? elements.filter((element) => {
        const bounds = element.bounding;
        return bounds && bounds.width > 0 && bounds.height > 0
          && (showElementOverlay || element.id === activeTargetId);
      }).slice(0, 120)
    : [];

  const mapBounds = (bounds: NonNullable<PageElement['bounding']>) => {
    if (!displayRect) return null;
    const scaleX = displayRect.width / displayRect.sourceWidth;
    const scaleY = displayRect.height / displayRect.sourceHeight;
    return {
      left: displayRect.x + bounds.x * scaleX,
      top: displayRect.y + bounds.y * scaleY,
      width: bounds.width * scaleX,
      height: bounds.height * scaleY,
    };
  };

  const activeElement = elements.find((element) => element.id === activeTargetId);
  const activeBox = activeElement?.bounding ? mapBounds(activeElement.bounding) : null;
  // BrowserContainer supplies cursor positions in this surface's displayed
  // CSS coordinate space (the same space used by its target boxes). Do not
  // project them a second time through the remote viewport; doing so makes
  // the visible cursor drift away from the button under it. Remote page
  // coordinates are used only for the actual pointer events above.
  const mappedCursorPosition = activeBox
    ? { x: activeBox.left + activeBox.width / 2, y: activeBox.top + activeBox.height / 2 }
    : cursorPosition;
  const cursorTargetBox = activeBox && showCursorTarget
    ? { x: activeBox.left, y: activeBox.top, width: activeBox.width, height: activeBox.height, label: activeElement?.label || activeElement?.tag }
    : null;

  return (
    <div
      ref={rootRef}
      className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#02050a] outline-none cursor-default touch-none overscroll-contain"
      style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
      tabIndex={0}
      role="application"
      aria-label="Live Chromium browser surface"
      onPointerMove={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (!point) return;
        lastPointerRef.current = point;
        if (moveFrameRef.current === null) moveFrameRef.current = requestAnimationFrame(flushPointerMove);
      }}
      onPointerDown={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (!point) return;
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        client.sendPointer('down', point.x, point.y, event.button);
      }}
      onPointerUp={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (point) client.sendPointer('up', point.x, point.y, event.button);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (point) client.sendPointer('up', point.x, point.y, event.button);
      }}
      onContextMenu={(event) => event.preventDefault()}
      onWheel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setScrollProgress((current) => Math.max(0, Math.min(1, current + event.deltaY / 5000)));
        client.sendWheel(event.deltaX, event.deltaY);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Tab' || event.key === ' ' || event.key.startsWith('Arrow') || event.key.length === 1 || ['Enter', 'Escape', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
          event.preventDefault();
        }
        client.sendKey(event.nativeEvent);
      }}
      onPaste={(event) => {
        event.preventDefault();
        client.sendText(event.clipboardData.getData('text/plain'));
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-1 top-1 bottom-1 z-30 w-1 rounded-full bg-slate-950/45"
      >
        <div
          className="absolute left-0 right-0 rounded-full bg-cyan-300/75 shadow-[0_0_8px_rgba(103,232,249,.65)]"
          style={{ height: '22%', top: `${scrollProgress * 78}%` }}
        />
      </div>
      <AiCursorOverlay
        position={mappedCursorPosition}
        state={cursorState}
        targetBox={cursorTargetBox}
        isVisible={cursorVisible}
        activeActionText={showCursorLabels ? activeActionText : undefined}
        isClicking={cursorClicking}
      />
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {overlayElements.map((element) => {
          const box = element.bounding ? mapBounds(element.bounding) : null;
          if (!box) return null;
          const active = element.id === activeTargetId;
          return (
            <div
              key={`${element.id}-${element.selector}`}
              className={`absolute border ${active ? 'border-fuchsia-300 bg-fuchsia-400/10 shadow-[0_0_18px_rgba(232,121,249,.75)]' : 'border-cyan-300/75 bg-cyan-400/5'}`}
              style={box}
            >
              <span className={`absolute -top-5 left-0 max-w-48 truncate rounded px-1.5 py-0.5 text-[8px] font-mono ${active ? 'bg-fuchsia-500 text-white' : 'bg-cyan-950/95 text-cyan-200'}`}>
                {active && activeActionText ? activeActionText : `#${element.id} ${element.label || element.tag}`}
              </span>
              {active && <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-fuchsia-400 shadow-[0_0_12px_white]" />}
            </div>
          );
        })}
      </div>
      {connection !== 'live' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs pointer-events-none">
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-slate-950 px-4 py-2 text-xs font-mono text-cyan-200 shadow-xl">
            {connection === 'offline' ? <WifiOff className="h-4 w-4 text-red-400" /> : <Radio className="h-4 w-4 animate-pulse text-cyan-400" />}
            <span>{connection.toUpperCase()} · CHROMIUM SURFACE</span>
          </div>
        </div>
      )}
      <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-slate-950/80 px-2 py-1 text-[9px] font-mono text-slate-300 pointer-events-none">
        <Monitor className="h-3 w-3 text-cyan-400" />
        <span>{frameSource ? `${frameSource.toUpperCase()} LIVE` : 'WAITING FOR FRAME'}</span>
      </div>
    </div>
  );
};
