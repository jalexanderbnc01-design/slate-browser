import React, { useEffect, useState } from 'react';
import {
  MousePointer2,
  Keyboard,
  ArrowUpDown,
  Clock,
  BookOpen,
  Search,
  Square,
  AlertCircle,
} from 'lucide-react';
import type { AiCursorState, CursorPosition, TargetBoundingBox } from '../types';

interface AiCursorOverlayProps {
  position: CursorPosition;
  state: AiCursorState;
  targetBox?: TargetBoundingBox | null;
  isVisible: boolean;
  activeActionText?: string;
  isClicking?: boolean;
  onInterrupt?: () => void;
}

export const AiCursorOverlay: React.FC<AiCursorOverlayProps> = ({
  position,
  state,
  targetBox,
  isVisible,
  activeActionText,
  isClicking = false,
  onInterrupt,
}) => {
  const [ripple, setRipple] = useState<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    if (state === 'clicking' || isClicking) {
      setRipple({ x: position.x, y: position.y, id: Date.now() });
      const timer = window.setTimeout(() => setRipple(null), 500);
      return () => window.clearTimeout(timer);
    }
  }, [state, isClicking, position.x, position.y]);

  if (!isVisible || state === 'idle') return null;

  const renderStateIcon = () => {
    switch (state) {
      case 'typing':
        return <Keyboard className="w-3 h-3 text-[#FF8A24]" />;
      case 'scrolling':
        return <ArrowUpDown className="w-3 h-3 text-[#FF8A24]" />;
      case 'waiting':
        return <Clock className="w-3 h-3 text-[#FF8A24] animate-spin" />;
      case 'reading':
        return <BookOpen className="w-3 h-3 text-[#FF8A24]" />;
      case 'searching':
        return <Search className="w-3 h-3 text-[#FF8A24]" />;
      case 'error':
        return <AlertCircle className="w-3 h-3 text-rose-400" />;
      default:
        return <MousePointer2 className="w-3 h-3 text-[#FF8A24]" />;
    }
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden select-none">
      {/* Subtle Top-Right Interruption Banner while AI is operating */}
      {onInterrupt && (
        <div className="absolute top-3 right-3 pointer-events-auto flex items-center gap-2 rounded-[8px] bg-[#222427]/90 backdrop-blur-[14px] border border-white/[0.12] px-2.5 py-1.5 shadow-lg">
          <span className="text-[11.5px] text-[#ECEDEF]">
            AI operating · Interact with page or stop
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInterrupt();
            }}
            className="px-2 py-0.5 rounded-[5px] bg-[#FF8A24] text-[#111214] text-[11px] font-semibold hover:opacity-90 flex items-center gap-1"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            <span>Stop</span>
          </button>
        </div>
      )}

      {/* Target Element Highlight Box */}
      {targetBox && targetBox.width > 0 && targetBox.height > 0 && (
        <div
          className="absolute transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] border border-[#FF8A24] rounded-[6px] bg-[#FF8A24]/10 shadow-[0_0_16px_rgba(255,138,36,0.18)]"
          style={{
            transform: `translate3d(${targetBox.x}px, ${targetBox.y}px, 0)`,
            width: `${targetBox.width}px`,
            height: `${targetBox.height}px`,
          }}
        >
          {targetBox.label && (
            <div className="absolute -top-6 left-0 bg-[#222427]/95 backdrop-blur-md text-[#ECEDEF] border border-white/[0.09] text-[11px] font-medium px-2 py-0.5 rounded-[5px] whitespace-nowrap max-w-[260px] truncate">
              {targetBox.label}
            </div>
          )}
        </div>
      )}

      {/* Click Ripple */}
      {ripple && (
        <div
          key={ripple.id}
          className="absolute rounded-full border-2 border-[#FF8A24] animate-ping"
          style={{
            left: `${ripple.x}px`,
            top: `${ripple.y}px`,
            width: '36px',
            height: '36px',
            transform: 'translate(-50%, -50%)',
          }}
        />
      )}

      {/* Smoothly Interpolated AI Cursor */}
      <div
        className="absolute top-0 left-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center"
        style={{
          transform: `translate3d(${position.x}px, ${position.y}px, 0) translate(-10px, -10px)`,
        }}
      >
        <div
          className={`w-5 h-5 rounded-full border-2 bg-[#111214]/90 flex items-center justify-center shadow-[0_0_14px_rgba(255,138,36,0.35)] ${
            state === 'error' ? 'border-rose-400' : 'border-[#FF8A24]'
          }`}
        >
          <div
            className={`w-2 h-2 rounded-full ${
              state === 'typing'
                ? 'bg-[#FF8A24] animate-pulse'
                : state === 'error'
                ? 'bg-rose-400'
                : 'bg-[#FF8A24]'
            }`}
          />
        </div>

        <div className="ml-2 px-2 py-0.5 rounded-[6px] bg-[#222427]/95 backdrop-blur-md border border-white/[0.12] text-[11.5px] font-medium text-[#ECEDEF] shadow-lg whitespace-nowrap flex items-center gap-1.5">
          {renderStateIcon()}
          <span className="text-[#FF8A24] font-mono text-[10.5px]">AI</span>
          <span className="text-[#96999F] capitalize">{state}</span>
        </div>

        {activeActionText && (
          <div className="absolute top-7 left-2 bg-[#222427]/95 backdrop-blur-md border border-white/[0.09] px-2.5 py-1 rounded-[6px] text-[11.5px] text-[#ECEDEF] shadow-lg max-w-xs truncate">
            {activeActionText}
          </div>
        )}
      </div>
    </div>
  );
};
