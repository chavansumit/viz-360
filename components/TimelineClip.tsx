"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";

const MIN_DURATION = 0.25;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function TimelineClip({
  start,
  duration,
  total,
  label,
  detail,
  color,
  selected,
  className = "",
  onSelect,
  onChange,
  onMediaDrop,
  onOpen,
  thumbnails = [],
  actions,
}: {
  start: number;
  duration: number;
  total: number;
  label: string;
  detail?: string;
  color?: string;
  selected?: boolean;
  className?: string;
  onSelect?: () => void;
  onChange: (values: { start: number; duration: number }) => Promise<void> | void;
  onMediaDrop?: (event: React.DragEvent) => void;
  onOpen?: () => void;
  thumbnails?: Array<{ src: string; title: string }>;
  actions?: ReactNode;
}) {
  const [draft, setDraft] = useState<{ start: number; duration: number } | null>(null);
  const visible = draft || { start, duration };
  const draftRef = useRef(visible);

  function begin(event: React.PointerEvent, mode: "move" | "start" | "end") {
    event.preventDefault();
    event.stopPropagation();
    onSelect?.();
    const track = event.currentTarget.closest("[data-timeline-track]");
    if (!(track instanceof HTMLElement)) return;
    const trackWidth = track.getBoundingClientRect().width;
    const originX = event.clientX;
    const origin = visible;
    draftRef.current = origin;

    const move = (pointer: PointerEvent) => {
      const delta = ((pointer.clientX - originX) / Math.max(1, trackWidth)) * total;
      let next = origin;
      if (mode === "move") {
        next = {
          start: clamp(origin.start + delta, 0, Math.max(0, total - origin.duration)),
          duration: origin.duration,
        };
      } else if (mode === "start") {
        const nextStart = clamp(origin.start + delta, 0, origin.start + origin.duration - MIN_DURATION);
        next = {
          start: nextStart,
          duration: origin.duration + origin.start - nextStart,
        };
      } else {
        next = {
          start: origin.start,
          duration: clamp(origin.duration + delta, MIN_DURATION, total - origin.start),
        };
      }
      next = {
        start: Number(next.start.toFixed(2)),
        duration: Number(next.duration.toFixed(2)),
      };
      draftRef.current = next;
      setDraft(next);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      void Promise.resolve(onChange(draftRef.current)).finally(() => setDraft(null));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end, { once: true });
  }

  return (
    <div
      className={`interactive-timeline-clip ${selected ? "selected" : ""} ${thumbnails.length ? "has-thumbnails" : ""} ${className}`}
      style={{
        left: `${(visible.start / Math.max(total, 0.01)) * 100}%`,
        width: `${Math.max(2, (visible.duration / Math.max(total, 0.01)) * 100)}%`,
        background: color,
      }}
      onPointerDown={(event) => begin(event, "move")}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.();
      }}
      onDoubleClick={(event) => { event.stopPropagation(); onOpen?.(); }}
      role="button"
      tabIndex={0}
      aria-label={`${label}, starts at ${visible.start.toFixed(1)} seconds, duration ${visible.duration.toFixed(1)} seconds`}
      onDragOver={onMediaDrop ? (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } : undefined}
      onDrop={onMediaDrop}
    >
      {thumbnails.length ? <span className="clip-contact-sheet" aria-hidden="true">{thumbnails.map((thumbnail, index) => <i key={`${thumbnail.src}-${index}`} title={thumbnail.title} style={{ backgroundImage: `url(${thumbnail.src})` }} />)}</span> : null}
      <span className="clip-resize-handle start" onPointerDown={(event) => begin(event, "start")} />
      <span className="clip-copy"><strong>{label}</strong>{detail ? <small>{detail}</small> : null}</span>
      {actions ? <span className="clip-actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>{actions}</span> : null}
      <span className="clip-resize-handle end" onPointerDown={(event) => begin(event, "end")} />
    </div>
  );
}
