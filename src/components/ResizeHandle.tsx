import React, { useRef } from 'react';
import { GripVertical, GripHorizontal } from 'lucide-react';

export type ResizeDirection = 'horizontal' | 'vertical';

interface ResizeHandleProps {
  direction: ResizeDirection;
  value: number;
  min: number;
  max: number;
  onResize: (value: number) => void;
  onReset: () => void;
  label: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({ direction, value, min, max, onResize, onReset, label }) => {
  const start = useRef<{ coordinate: number; value: number } | null>(null);
  const isVertical = direction === 'vertical';

  const clamp = (next: number) => Math.max(min, Math.min(max, next));
  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    start.current = { coordinate: isVertical ? event.clientY : event.clientX, value };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const delta = (isVertical ? event.clientY : event.clientX) - start.current.coordinate;
    onResize(clamp(start.current.value + delta));
  };
  const handlePointerUp = () => { start.current = null; };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Home' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onReset();
      return;
    }
    const increase = isVertical ? event.key === 'ArrowDown' : event.key === 'ArrowRight';
    const decrease = isVertical ? event.key === 'ArrowUp' : event.key === 'ArrowLeft';
    if (increase || decrease) {
      event.preventDefault();
      onResize(clamp(value + (increase ? 16 : -16)));
    }
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={`${label}. Drag to resize. Double-click or press Home to reset.`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      className={isVertical
        ? 'group relative z-20 h-2 w-full shrink-0 cursor-row-resize rounded focus:outline-none focus:ring-1 focus:ring-cyan-400'
        : 'group relative z-20 h-full w-2 shrink-0 cursor-col-resize rounded focus:outline-none focus:ring-1 focus:ring-cyan-400'}
    >
      {isVertical ? <GripHorizontal className="absolute left-1/2 top-1/2 h-4 w-8 -translate-x-1/2 -translate-y-1/2 text-slate-700 group-hover:text-cyan-400" /> : <GripVertical className="absolute left-1/2 top-1/2 h-8 w-4 -translate-x-1/2 -translate-y-1/2 text-slate-700 group-hover:text-cyan-400" />}
    </button>
  );
};
