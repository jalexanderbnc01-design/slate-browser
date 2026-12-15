import React, { useEffect, useRef, useState } from 'react';
import { Radio, WifiOff } from 'lucide-react';
import type { AiCursorState, ContextMenuInspection, CursorPosition, MouseInputOptions, PageElement } from '../types';
import type { BrowserConnection, LiveBrowserFrame, OsirisBrowserClient } from '../services/browserSession';
import { AiCursorOverlay } from './AiCursorOverlay';
import { BrowserContextMenu, type ContextMenuActionId } from './BrowserContextMenu';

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
  zoom?: number;
  tabKey?: string;
  slateEvidenceConnected?: boolean;
  inspectedHighlight?: { x: number; y: number; width: number; height: number; label?: string } | null;
  onContextMenuOpen?: () => void;
  onContextAction?: (actionId: ContextMenuActionId, context: ContextMenuInspection) => void;
  onUserInterrupt?: (reason: string) => void;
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
  zoom = 100,
  tabKey,
  slateEvidenceConnected = false,
  inspectedHighlight = null,
  onContextMenuOpen,
  onContextAction,
  onUserInterrupt,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRectRef = useRef<DrawRect | null>(null);
  const pendingFrameRef = useRef<{
    bitmap: ImageBitmap;
    sourceWidth: number;
    sourceHeight: number;
    format?: 'jpeg' | 'png';
    quality?: number;
    effectiveQuality?: number;
  } | null>(null);
  const animationRef = useRef<number | null>(null);
  const moveFrameRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number; options?: MouseInputOptions } | null>(null);
  const lastDownRef = useRef<{ time: number; x: number; y: number; button: number; count: number }>({
    time: 0,
    x: 0,
    y: 0,
    button: -1,
    count: 0,
  });
  const contextReqIdRef = useRef(0);
  const [displayRect, setDisplayRect] = useState<DrawRect | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    context: ContextMenuInspection;
  } | null>(null);

  useEffect(() => {
    setContextMenu(null);
  }, [tabKey]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const frameHistory: number[] = [];
    const draw = () => {
      animationRef.current = null;
      const pending = pendingFrameRef.current;
      if (!pending) return;
      pendingFrameRef.current = null;
      const { bitmap, sourceWidth, sourceHeight, format, quality, effectiveQuality } = pending;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(1, root.clientWidth);
      const height = Math.max(1, root.clientHeight);

      const targetCanvasWidth = Math.round(width * dpr);
      const targetCanvasHeight = Math.round(height * dpr);
      if (canvas.width !== targetCanvasWidth || canvas.height !== targetCanvasHeight) {
        canvas.width = targetCanvasWidth;
        canvas.height = targetCanvasHeight;
      }
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const context = canvas.getContext('2d', { alpha: false });
      if (!context) {
        bitmap.close();
        return;
      }

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Proportional contain scaling: fills 100% edge-to-edge under Auto Viewport Resolution
      // and prevents horizontal/vertical cropping under Manual Resolution or window resize transitions.
      const scale = Math.min(width / sourceWidth, height / sourceHeight);
      const drawWidth = sourceWidth * scale;
      const drawHeight = sourceHeight * scale;
      const x = (width - drawWidth) / 2;
      const y = (height - drawHeight) / 2;

      context.fillStyle = '#111214';
      context.fillRect(0, 0, width, height);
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

      // Track client render frame rate
      const now = Date.now();
      frameHistory.push(now);
      while (frameHistory.length > 0 && now - frameHistory[0] > 1000) {
        frameHistory.shift();
      }

      client.recordClientRenderStats({
        viewportWidth: sourceWidth,
        viewportHeight: sourceHeight,
        frameWidth: bitmap.width,
        frameHeight: bitmap.height,
        displayWidth: Math.round(drawWidth),
        displayHeight: Math.round(drawHeight),
        canvasWidth: targetCanvasWidth,
        canvasHeight: targetCanvasHeight,
        devicePixelRatio: dpr,
        scalingRatio: Number(scale.toFixed(3)),
        measuredFps: frameHistory.length,
        format: format || 'jpeg',
        quality: quality || 92,
        effectiveQuality: effectiveQuality ?? quality ?? 92,
      });

      bitmap.close();
    };

    const onFrame = (event: Event) => {
      const detail = (event as CustomEvent<LiveBrowserFrame>).detail;
      void createImageBitmap(detail.blob).then((bitmap) => {
        pendingFrameRef.current?.bitmap.close();
        const sourceWidth = detail.metadata.width > 0 ? detail.metadata.width : bitmap.width;
        const sourceHeight = detail.metadata.height > 0 ? detail.metadata.height : bitmap.height;
        pendingFrameRef.current = {
          bitmap,
          sourceWidth,
          sourceHeight,
          format: detail.metadata.format,
          quality: detail.metadata.quality,
          effectiveQuality: detail.metadata.effectiveQuality,
        };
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
    const syncViewport = () => {
      const factor = Math.max(0.5, Math.min(2, zoom / 100));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(320, Math.round(root.clientWidth / factor));
      const h = Math.max(240, Math.round(root.clientHeight / factor));
      client.setViewport(w, h, dpr);
    };
    const observer = new ResizeObserver(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(syncViewport, 50);
    });
    observer.observe(root);
    syncViewport();
    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [client, zoom, connection]);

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
    if (localX < draw.x - 0.5 || localY < draw.y - 0.5 || localX > draw.x + draw.width + 0.5 || localY > draw.y + draw.height + 0.5) return null;
    const clampedX = Math.max(draw.x, Math.min(draw.x + draw.width, localX));
    const clampedY = Math.max(draw.y, Math.min(draw.y + draw.height, localY));
    return {
      x: ((clampedX - draw.x) / draw.width) * draw.sourceWidth,
      y: ((clampedY - draw.y) / draw.height) * draw.sourceHeight,
    };
  };

  const flushPointerMove = () => {
    moveFrameRef.current = null;
    const pointer = lastPointerRef.current;
    if (pointer) client.sendPointer('move', pointer.x, pointer.y, 0, pointer.options);
  };

  const extractMouseOptions = (event: React.PointerEvent<HTMLDivElement>, clickCount = 1): MouseInputOptions => ({
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    clickCount,
    buttons: event.buttons,
  });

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
  const mappedCursorPosition = activeBox
    ? { x: activeBox.left + activeBox.width / 2, y: activeBox.top + activeBox.height / 2 }
    : displayRect
    ? {
        x: displayRect.x + (cursorPosition.x / (displayRect.sourceWidth || 1440)) * displayRect.width,
        y: displayRect.y + (cursorPosition.y / (displayRect.sourceHeight || 900)) * displayRect.height,
      }
    : cursorPosition;
  const cursorTargetBox = activeBox && showCursorTarget
    ? { x: activeBox.left, y: activeBox.top, width: activeBox.width, height: activeBox.height, label: activeElement?.label || activeElement?.tag }
    : null;

  return (
    <div
      ref={rootRef}
      className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#111214] outline-none cursor-default touch-none overscroll-contain"
      style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
      tabIndex={0}
      role="application"
      aria-label="Browser viewport"
      onPointerMove={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (!point) return;
        lastPointerRef.current = {
          x: point.x,
          y: point.y,
          options: extractMouseOptions(event),
        };
        if (moveFrameRef.current === null) moveFrameRef.current = requestAnimationFrame(flushPointerMove);
      }}
      onPointerDown={(event) => {
        if (contextMenu) setContextMenu(null);
        if (cursorVisible && onUserInterrupt) {
          onUserInterrupt(
            event.button === 2
              ? 'User right-clicked inside the live viewport'
              : 'User clicked inside the live viewport'
          );
        }
        const point = mapPoint(event.clientX, event.clientY);
        if (!point) return;
        if (moveFrameRef.current !== null) {
          cancelAnimationFrame(moveFrameRef.current);
          moveFrameRef.current = null;
        }
        const now = Date.now();
        const prev = lastDownRef.current;
        const isMultiClick =
          prev.button === event.button &&
          now - prev.time <= 450 &&
          Math.abs(prev.x - event.clientX) <= 6 &&
          Math.abs(prev.y - event.clientY) <= 6;
        const clickCount = isMultiClick ? (prev.count % 3) + 1 : 1;
        lastDownRef.current = {
          time: now,
          x: event.clientX,
          y: event.clientY,
          button: event.button,
          count: clickCount,
        };
        lastPointerRef.current = {
          x: point.x,
          y: point.y,
          options: extractMouseOptions(event, clickCount),
        };
        event.currentTarget.focus();
        if (event.button !== 2) {
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // ignore synthetic events
          }
        }
        client.sendPointer(
          'down',
          point.x,
          point.y,
          event.button,
          extractMouseOptions(event, clickCount),
        );
      }}
      onPointerUp={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (moveFrameRef.current !== null) {
          cancelAnimationFrame(moveFrameRef.current);
          moveFrameRef.current = null;
        }
        const clickCount = lastDownRef.current.button === event.button ? lastDownRef.current.count : 1;
        if (point) {
          client.sendPointer(
            'up',
            point.x,
            point.y,
            event.button,
            extractMouseOptions(event, clickCount),
          );
        }
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // ignore synthetic events
        }
      }}
      onPointerCancel={(event) => {
        const point = mapPoint(event.clientX, event.clientY);
        if (point) client.sendPointer('up', point.x, point.y, event.button, extractMouseOptions(event));
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (cursorVisible && onUserInterrupt) {
          onUserInterrupt('User right-clicked inside the live viewport');
        }
        const rootBounds = event.currentTarget.getBoundingClientRect();
        const isKeyboardMenu = event.clientX === 0 && event.clientY === 0;
        const anchorClientX = isKeyboardMenu
          ? rootBounds.left + rootBounds.width / 2
          : event.clientX;
        const anchorClientY = isKeyboardMenu
          ? rootBounds.top + rootBounds.height / 2
          : event.clientY;
        const point = mapPoint(anchorClientX, anchorClientY) || lastPointerRef.current;
        if (!point) return;

        const reqId = ++contextReqIdRef.current;
        onContextMenuOpen?.();
        void client.inspectContextMenu(point.x, point.y).then((inspection) => {
          if (reqId !== contextReqIdRef.current || !inspection) return;
          if (inspection.customMenuHandled) {
            setContextMenu(null);
            return;
          }
          setContextMenu({
            x: anchorClientX,
            y: anchorClientY,
            context: inspection,
          });
        }).catch(() => undefined);
      }}
      onWheel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (contextMenu) setContextMenu(null);
        if (cursorVisible && onUserInterrupt) {
          onUserInterrupt('User scrolled the live viewport');
        }
        setScrollProgress((current) => Math.max(0, Math.min(1, current + event.deltaY / 5000)));
        client.sendWheel(event.deltaX, event.deltaY);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && contextMenu) {
          event.preventDefault();
          setContextMenu(null);
          return;
        }
        if (cursorVisible && onUserInterrupt) {
          onUserInterrupt('User pressed a key on the live viewport');
        }
        if (event.key === 'Tab' || event.key === ' ' || event.key.startsWith('Arrow') || event.key.length === 1 || ['Enter', 'Escape', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
          event.preventDefault();
        }
        client.sendKey(event.nativeEvent);
      }}
      onPaste={(event) => {
        if (cursorVisible && onUserInterrupt) {
          onUserInterrupt('User pasted text into the live viewport');
        }
        event.preventDefault();
        client.sendText(event.clipboardData.getData('text/plain'));
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-1 top-1 bottom-1 z-20 w-1 rounded-full bg-[#222427]/70"
      >
        <div
          className="absolute left-0 right-0 rounded-full bg-[#96999F]/50"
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
        onInterrupt={onUserInterrupt ? () => onUserInterrupt('User clicked Stop AI button') : undefined}
      />
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {overlayElements.map((element) => {
          const box = element.bounding ? mapBounds(element.bounding) : null;
          if (!box) return null;
          const active = element.id === activeTargetId;
          return (
            <div
              key={`${element.id}-${element.selector}`}
              className={`absolute border rounded-[4px] ${active ? 'border-[#FF8A24] bg-[#FF8A24]/15' : 'border-[#FF8A24]/65 bg-[#FF8A24]/5'}`}
              style={box}
            >
              <span className={`absolute -top-5 left-0 max-w-48 truncate rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium ${active ? 'bg-[#FF8A24] text-[#111214]' : 'bg-[#222427]/95 border border-white/[0.09] text-[#ECEDEF]'}`}>
                {active && activeActionText ? activeActionText : `#${element.id} ${element.label || element.tag}`}
              </span>
            </div>
          );
        })}
        {inspectedHighlight && (() => {
          const box = mapBounds(inspectedHighlight);
          if (!box || box.width <= 0 || box.height <= 0) return null;
          return (
            <div
              className="absolute border-2 border-[#FF8A24] bg-[#FF8A24]/15 rounded-[4px]"
              style={box}
            >
              <span className="absolute -top-5 left-0 max-w-60 truncate rounded-[4px] bg-[#FF8A24] px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#111214]">
                {inspectedHighlight.label || 'Inspected element'}
              </span>
            </div>
          );
        })()}
      </div>
      {contextMenu && (
        <BrowserContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          context={contextMenu.context}
          slateEvidenceConnected={slateEvidenceConnected}
          onClose={() => setContextMenu(null)}
          onAction={(actionId, ctx) => {
            onContextAction?.(actionId, ctx);
          }}
        />
      )}
      {connection !== 'live' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#111214]/80 pointer-events-none">
          <div className="flex items-center gap-2 rounded-[10px] border border-white/[0.09] bg-[#26282C]/80 backdrop-blur-[18px] px-4 py-2 text-[13px] text-[#ECEDEF] shadow-lg">
            {connection === 'offline' ? <WifiOff className="h-4 w-4 text-rose-400" /> : <Radio className="h-4 w-4 animate-pulse text-[#FF8A24]" />}
            <span>
              {connection === 'offline'
                ? 'Browser engine offline'
                : connection === 'starting'
                ? 'Connecting browser session...'
                : connection === 'reconnecting'
                ? 'Reconnecting browser session...'
                : 'Browser session paused'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
