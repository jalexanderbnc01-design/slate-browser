import React, { useEffect, useState } from 'react';
import { 
  AiCursorState, 
  CursorPosition, 
  TargetBoundingBox 
} from '../types';
import { 
  MousePointer, 
  Sparkles, 
  Search, 
  Eye, 
  CheckCircle2, 
  Flame, 
  Crosshair, 
  Target 
} from 'lucide-react';

interface AiCursorOverlayProps {
  position: CursorPosition;
  state: AiCursorState;
  targetBox?: TargetBoundingBox | null;
  isVisible: boolean;
  activeActionText?: string;
  isClicking?: boolean;
}

export const AiCursorOverlay: React.FC<AiCursorOverlayProps> = ({
  position,
  state,
  targetBox,
  isVisible,
  activeActionText,
  isClicking = false,
}) => {
  // Store trailing dots for AI mouse trajectory
  const [trail, setTrail] = useState<Array<{ x: number; y: number; opacity: number }>>([]);
  const [ripple, setRipple] = useState<{ x: number; y: number; id: number } | null>(null);

  // Update cursor trail whenever position changes
  useEffect(() => {
    if (!isVisible) return;
    setTrail((prev) => {
      const next = [{ x: position.x, y: position.y, opacity: 1 }, ...prev.slice(0, 4)];
      return next.map((pt, idx) => ({ ...pt, opacity: 1 - idx * 0.22 }));
    });
  }, [position.x, position.y, isVisible]);

  // Trigger ripple when clicking
  useEffect(() => {
    if (state === 'clicking' || isClicking) {
      setRipple({ x: position.x, y: position.y, id: Date.now() });
      const timer = setTimeout(() => setRipple(null), 600);
      return () => clearTimeout(timer);
    }
  }, [state, isClicking, position.x, position.y]);

  if (!isVisible) return null;

  // Determine State Badge Styles & Symbol
  const getStateBadge = () => {
    switch (state) {
      case 'moving':
        return {
          symbol: '◉ AI',
          color: 'text-cyan-400',
          bg: 'bg-cyan-950/90 border-cyan-500/80',
          shadow: 'shadow-cyan-500/40',
          ring: 'border-cyan-400',
          text: 'moving',
        };
      case 'targeting':
        return { symbol: '⌖ AI', color: 'text-cyan-300', bg: 'bg-cyan-950/90 border-cyan-400/80', shadow: 'shadow-cyan-500/40', ring: 'border-cyan-300', text: 'targeting' };
      case 'hovering':
        return { symbol: '◉ AI', color: 'text-teal-300', bg: 'bg-teal-950/90 border-teal-400/80', shadow: 'shadow-teal-500/40', ring: 'border-teal-300', text: 'hovering' };
      case 'reading':
        return {
          symbol: '◎ AI',
          color: 'text-emerald-400',
          bg: 'bg-emerald-950/90 border-emerald-500/80',
          shadow: 'shadow-emerald-500/40',
          ring: 'border-emerald-400',
          text: 'reading',
        };
      case 'clicking':
        return {
          symbol: '● AI',
          color: 'text-amber-400',
          bg: 'bg-amber-950/90 border-amber-500/80',
          shadow: 'shadow-amber-500/50',
          ring: 'border-amber-400',
          text: 'clicking',
        };
      case 'typing':
        return {
          symbol: '| AI',
          color: 'text-indigo-400',
          bg: 'bg-indigo-950/90 border-indigo-500/80',
          shadow: 'shadow-indigo-500/40',
          ring: 'border-indigo-400',
          text: 'typing',
        };
      case 'searching':
        return {
          symbol: '⌕ AI',
          color: 'text-purple-400',
          bg: 'bg-purple-950/90 border-purple-500/80',
          shadow: 'shadow-purple-500/40',
          ring: 'border-purple-400',
          text: 'searching',
        };
      case 'scrolling':
        return { symbol: '↕ AI', color: 'text-sky-300', bg: 'bg-sky-950/90 border-sky-400/80', shadow: 'shadow-sky-500/40', ring: 'border-sky-300', text: 'scrolling' };
      case 'waiting':
        return { symbol: '… AI', color: 'text-slate-300', bg: 'bg-slate-900/90 border-slate-600', shadow: 'shadow-slate-500/20', ring: 'border-slate-400', text: 'waiting' };
      case 'error':
        return { symbol: '! AI', color: 'text-red-300', bg: 'bg-red-950/90 border-red-500/80', shadow: 'shadow-red-500/40', ring: 'border-red-400', text: 'error' };
      default:
        return {
          symbol: '◉ AI',
          color: 'text-slate-300',
          bg: 'bg-slate-900/90 border-slate-700',
          shadow: 'shadow-slate-500/20',
          ring: 'border-slate-400',
          text: 'idle',
        };
    }
  };

  const badge = getStateBadge();

  return (
    <div className="absolute inset-0 pointer-events-none z-40 overflow-hidden select-none">
      {/* 1. Target Bounding Box Highlight Overlay */}
      {targetBox && targetBox.width > 0 && (
        <div
          className="absolute transition-all duration-300 ease-out border-2 border-cyan-400/90 rounded-xl bg-cyan-500/10 shadow-lg shadow-cyan-500/20 animate-pulse pointer-events-none"
          style={{
            left: `${targetBox.x}px`,
            top: `${targetBox.y}px`,
            width: `${targetBox.width}px`,
            height: `${targetBox.height}px`,
          }}
        >
          {/* Target Label Tag */}
          <div className="absolute -top-6 left-0 bg-cyan-950/95 text-cyan-300 border border-cyan-500/80 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md shadow-md flex items-center space-x-1 whitespace-nowrap">
            <Target className="w-3 h-3 text-cyan-400 animate-spin" />
            <span>PLAYWRIGHT TARGET: {targetBox.label || 'DOM Node'}</span>
          </div>

          {/* Corner accents */}
          <div className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-cyan-300 rounded-tl-sm"></div>
          <div className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-cyan-300 rounded-tr-sm"></div>
          <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-cyan-300 rounded-bl-sm"></div>
          <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-cyan-300 rounded-br-sm"></div>
        </div>
      )}

      {/* 2. Cursor Motion Trail */}
      {trail.map((pt, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-cyan-400 transition-all duration-75"
          style={{
            left: `${pt.x}px`,
            top: `${pt.y}px`,
            width: `${Math.max(4, 12 - i * 2)}px`,
            height: `${Math.max(4, 12 - i * 2)}px`,
            opacity: pt.opacity * 0.4,
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}

      {/* 3. Click Ripple Animation */}
      {ripple && (
        <div
          className="absolute rounded-full border-2 border-amber-400 animate-ping"
          style={{
            left: `${ripple.x}px`,
            top: `${ripple.y}px`,
            width: '42px',
            height: '42px',
            transform: 'translate(-50%, -50%)',
          }}
        />
      )}

      {/* 4. Physical AI Cursor Circle & Pointer */}
      <div
        className="absolute transition-all duration-200 ease-out flex items-center"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        {/* Main AI Ring */}
        <div
          className={`w-7 h-7 rounded-full border-2 ${badge.ring} ${badge.shadow} shadow-lg flex items-center justify-center bg-slate-950/90 backdrop-blur-sm relative transition-all duration-200 ${
            state === 'clicking' ? 'scale-90 border-amber-400' : 'scale-100'
          }`}
        >
          {/* Inner Core Pulsing Glow */}
          <div className={`w-2.5 h-2.5 rounded-full ${badge.color.replace('text-', 'bg-')} animate-ping`} />
          <div className={`w-2 h-2 rounded-full ${badge.color.replace('text-', 'bg-')} absolute`} />
        </div>

        {/* AI State Badge Label */}
        <div className={`ml-2 px-2.5 py-1 rounded-xl border text-xs font-mono font-bold shadow-xl flex items-center space-x-1.5 whitespace-nowrap ${badge.bg}`}>
          <span className={`${badge.color} tracking-wider font-extrabold`}>
            {badge.symbol}
          </span>
          <span className="text-[10px] text-slate-300 uppercase tracking-widest">
            {badge.text}
          </span>
          <span className="text-[9px] text-slate-500 border-l border-slate-700 pl-1.5 font-normal">
            ({Math.round(position.x)}, {Math.round(position.y)})
          </span>
        </div>

        {/* Active Action Bubble */}
        {activeActionText && (
          <div className="absolute top-8 left-2 bg-slate-900/95 border border-cyan-500/60 px-2.5 py-1 rounded-lg text-[10px] font-mono text-cyan-200 shadow-xl max-w-xs truncate">
            {activeActionText}
          </div>
        )}
      </div>
    </div>
  );
};
