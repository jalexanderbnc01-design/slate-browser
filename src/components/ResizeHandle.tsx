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
  invert?: boolean;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  direction,
  value,
  min,
  max,
  onResize,
  onReset,
  label,
  invert = false,
}) => {
  const start = useRef<{ coordinate: number; value: number } | null>(null);
  const isVertical = direction === 'vertical';

  const clamp = (next: number) => Math.max(min, Math.min(max, next));

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    start.current = {
      coordinate: isVertical ? event.clientY : event.clientX,
      value,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const rawDelta =
      (isVertical ? event.clientY : event.clientX) - start.current.coordinate;
    const delta = invert ? -rawDelta : rawDelta;
    onResize(clamp(start.current.value + delta));
  };

  const handlePointerUp = () => {
    start.current = null;
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Home' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onReset();
      return;
    }
    const increase = isVertical
      ? event.key === 'ArrowDown'
      : event.key === 'ArrowRight';
    const decrease = isVertical
      ? event.key === 'ArrowUp'
      : event.key === 'ArrowLeft';
    if (increase || decrease) {
      event.preventDefault();
      const step = (increase ? 16 : -16) * (invert ? -1 : 1);
      onResize(clamp(value + step));
    }
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={`${label}. Drag to resize or double-click to reset.`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      className={
        isVertical
          ? 'group relative z-20 h-1.5 w-full shrink-0 cursor-row-resize bg-[#111214] hover:bg-[#FF8A24]/30 transition-colors focus:outline-none'
          : 'group relative z-20 h-full w-1.5 shrink-0 cursor-col-resize bg-[#111214] hover:bg-[#FF8A24]/30 transition-colors focus:outline-none'
      }
    >
      {isVertical ? (
        <GripHorizontal className="absolute left-1/2 top-1/2 h-3.5 w-6 -translate-x-1/2 -translate-y-1/2 text-[#96999F]/60 group-hover:text-[#FF8A24]" />
      ) : (
        <GripVertical className="absolute left-1/2 top-1/2 h-6 w-3.5 -translate-x-1/2 -translate-y-1/2 text-[#96999F]/60 group-hover:text-[#FF8A24]" />
      )}
    </button>
  );
};
