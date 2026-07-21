"use client";

import { useCallback, useRef } from "react";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function TimelineScrubber({
  value,
  max,
  onChange,
  label,
  marks = [],
  className = "",
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  marks?: number[];
  className?: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const safeMax = Math.max(0.01, max);
  const safeValue = clamp(value, 0, safeMax);

  const seekFromPointer = useCallback((clientX: number) => {
    const rect = railRef.current?.getBoundingClientRect();
    if (!rect?.width) return;
    const raw = clamp((clientX - rect.left) / rect.width, 0, 1) * safeMax;
    const snapDistance = Math.max(.08, safeMax * .008);
    const nearest = marks.reduce<number | null>((best, mark) => {
      if (Math.abs(mark - raw) > snapDistance) return best;
      return best === null || Math.abs(mark - raw) < Math.abs(best - raw) ? mark : best;
    }, null);
    onChange(Number((nearest ?? raw).toFixed(3)));
  }, [marks, onChange, safeMax]);

  return (
    <div
      ref={railRef}
      className={`timeline-scrubber-control ${className}`.trim()}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        seekFromPointer(event.clientX);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekFromPointer(event.clientX);
      }}
      onPointerUp={(event) => {
        seekFromPointer(event.clientX);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 1 : .1;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
          event.preventDefault();
          onChange(clamp(safeValue - step, 0, safeMax));
        }
        if (event.key === "ArrowRight" || event.key === "ArrowUp") {
          event.preventDefault();
          onChange(clamp(safeValue + step, 0, safeMax));
        }
        if (event.key === "Home") onChange(0);
        if (event.key === "End") onChange(safeMax);
      }}
    >
      <span className="timeline-scrubber-fill" style={{ width: `${(safeValue / safeMax) * 100}%` }} />
      {marks.filter((mark) => mark > 0 && mark < safeMax).map((mark, index) => (
        <i key={`${mark}-${index}`} className="timeline-scrubber-mark" style={{ left: `${(mark / safeMax) * 100}%` }} />
      ))}
      <span className="timeline-scrubber-playhead" style={{ left: `${(safeValue / safeMax) * 100}%` }} />
    </div>
  );
}
