"use client";

import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { TimelineScrubber } from "./TimelineScrubber";

export type PreviewItem = {
  id: string;
  selectionId?: string;
  title: string;
  description: string;
  duration: number;
  eyebrow?: string;
  metadata?: string;
  imageUrl?: string;
  imageUrls?: string[];
  showText?: boolean;
};

function clock(value: number) {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
  const seconds = (safe % 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
}

function timelineOffsets(durations: number[]) {
  const offsets: number[] = [];
  let offset = 0;
  for (const duration of durations) {
    offsets.push(offset);
    offset += duration;
  }
  return offsets;
}

export function TextPreviewPlayer({
  items,
  label,
  onActiveChange,
  ratio = "16:9",
  fps = 24,
  seekTime,
  onTimeChange,
  emptyAction,
}: {
  items: PreviewItem[];
  label: string;
  onActiveChange?: (id: string) => void;
  ratio?: string;
  fps?: number;
  seekTime?: number;
  onTimeChange?: (seconds: number) => void;
  emptyAction?: ReactNode;
}) {
  const safeItems = useMemo(
    () =>
      items.length
        ? items
        : [
            {
              id: "empty",
              title: "Nothing on the timeline yet",
              description: "Create the next item to begin playback.",
              duration: 1,
              metadata: "Text preview fallback",
            },
          ],
    [items],
  );
  const durations = useMemo(
    () => safeItems.map((item) => Math.max(1 / Math.max(1, fps), item.duration || 1)),
    [fps, safeItems],
  );
  const total = useMemo(() => durations.reduce((sum, value) => sum + value, 0), [durations]);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const lastTick = useRef(0);
  const playbackPosition = useRef(0);
  const playerRef = useRef<HTMLElement>(null);
  const position = seekTime ?? elapsed;
  const safeFps = Math.max(1, Math.round(fps));

  const offsets = useMemo(() => timelineOffsets(durations), [durations]);
  const foundIndex = offsets.findIndex(
    (offset, index) => position >= offset && position < offset + durations[index],
  );
  const activeIndex = foundIndex >= 0 ? foundIndex : position >= total ? safeItems.length - 1 : 0;
  const active = safeItems[activeIndex] || safeItems[0];
  const activeImageUrls = active.imageUrls?.length
    ? active.imageUrls
    : active.imageUrl
      ? [active.imageUrl]
      : [];
  const showCopy = active.showText ?? activeImageUrls.length === 0;
  const displayedElapsed = position;
  const ratioParts = ratio.split(":").map(Number);
  const aspectRatio = ratioParts.length === 2 && ratioParts.every((value) => value > 0)
    ? `${ratioParts[0]} / ${ratioParts[1]}`
    : "16 / 9";
  const portrait = ratioParts.length === 2 && ratioParts[0] / ratioParts[1] < 1;

  useEffect(() => {
    if (!playing) return;
    lastTick.current = performance.now();
    let animationFrame = 0;
    const tick = (now: number) => {
      const delta = (now - lastTick.current) / 1000;
      lastTick.current = now;
      playbackPosition.current = Math.min(total, playbackPosition.current + delta);
      const next = playbackPosition.current >= total
        ? total
        : Math.floor(playbackPosition.current * safeFps) / safeFps;
      setElapsed((current) => current === next ? current : next);
      if (playbackPosition.current >= total) {
        setPlaying(false);
        return;
      }
      animationFrame = window.requestAnimationFrame(tick);
    };
    animationFrame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animationFrame);
  }, [playing, safeFps, total]);

  useEffect(() => {
    if (active.id !== "empty") onActiveChange?.(active.selectionId || active.id);
  }, [active.id, active.selectionId, onActiveChange]);

  useEffect(() => { onTimeChange?.(elapsed); }, [elapsed, onTimeChange]);

  const jump = useCallback((index: number) => {
    const next = Math.min(safeItems.length - 1, Math.max(0, index));
    playbackPosition.current = offsets[next];
    setElapsed(offsets[next]);
    onTimeChange?.(offsets[next]);
    if (safeItems[next].id !== "empty") onActiveChange?.(safeItems[next].selectionId || safeItems[next].id);
  }, [offsets, onActiveChange, onTimeChange, safeItems]);

  function seek(value: number) {
    setPlaying(false);
    playbackPosition.current = value;
    setElapsed(value);
    onTimeChange?.(value);
    const index = offsets.findIndex(
      (offset, itemIndex) =>
        value >= offset && value < offset + durations[itemIndex],
    );
    const next = index >= 0 ? index : safeItems.length - 1;
    if (safeItems[next].id !== "empty") onActiveChange?.(safeItems[next].selectionId || safeItems[next].id);
  }

  const togglePlayback = useCallback(() => {
    if (position >= total) {
      playbackPosition.current = 0;
      setElapsed(0);
      onTimeChange?.(0);
    } else if (!playing && Math.abs(elapsed - position) > .04) {
      playbackPosition.current = position;
      setElapsed(position);
    } else if (!playing) {
      playbackPosition.current = position;
    }
    setPlaying((value) => !value);
  }, [elapsed, onTimeChange, playing, position, total]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!['Space', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.code) || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, [contenteditable='true'], [role='dialog']")) return;
      const player = playerRef.current;
      if (!player) return;
      const rect = player.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      event.preventDefault();
      if (event.code === "Space") togglePlayback();
      else if (event.code === "ArrowLeft") jump(activeIndex - 1);
      else if (event.code === "ArrowRight") jump(activeIndex + 1);
      else if (event.code === "Home") jump(0);
      else jump(safeItems.length - 1);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, jump, safeItems.length, togglePlayback]);

  return (
    <section
      ref={playerRef}
      className="text-preview-player"
      aria-label={`${label} preview player`}
      aria-keyshortcuts="Space ArrowLeft ArrowRight Home End"
    >
      <div className="preview-frame-shell">
      <div className={`preview-viewport ${activeImageUrls.length && !showCopy ? "image-only" : ""}`} style={portrait ? { aspectRatio, height: "min(430px, 62vh)", width: "auto" } : { aspectRatio }}>
        {activeImageUrls.map((source, index) => <div className="preview-media" key={`${source}-${index}`} style={{ backgroundImage: `url(${source})`, zIndex: index }} />)}
        <div className="preview-safe-area" />
        {showCopy && <div className="preview-copy">
          <span>{active.eyebrow || `${label} · text fallback`}</span>
          <h2>{active.title}</h2>
          <p>{active.description}</p>
          <small>
            {active.metadata ||
              "Media will replace this text without changing the edit."}
          </small>
        </div>}
        <span className="preview-counter">
          {activeIndex + 1} / {safeItems.length}
        </span>
        {items.length === 0 && emptyAction ? <div className="preview-empty-action">{emptyAction}</div> : null}
      </div>
      </div>
      <div className="preview-sequence-strip" aria-label={`${label} nested timeline`}>
        {safeItems.map((item, index) => (
          <button key={item.id} className={index === activeIndex ? "active" : ""} style={{ flexGrow: durations[index] }} onClick={() => jump(index)}>
            <span>{item.eyebrow || `${label} ${index + 1}`}</span>
            <strong>{item.title}</strong>
          </button>
        ))}
      </div>
      <div className="preview-controls">
        <div className="player-buttons">
          <button
            aria-label="First keyframe"
            title="First keyframe (Home)"
            onClick={() => jump(0)}
            disabled={activeIndex === 0}
          >
            <SkipBack size={15} />
          </button>
          <button
            aria-label="Previous keyframe"
            title="Previous keyframe (Left arrow)"
            onClick={() => jump(activeIndex - 1)}
            disabled={activeIndex === 0}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="player-primary"
            aria-label={playing ? "Pause" : "Play"}
            title="Play or pause (Space)"
            onClick={togglePlayback}
          >
            {playing ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" />
            )}
          </button>
          <button
            aria-label="Next keyframe"
            title="Next keyframe (Right arrow)"
            onClick={() => jump(activeIndex + 1)}
            disabled={activeIndex === safeItems.length - 1}
          >
            <ChevronRight size={16} />
          </button>
          <button
            aria-label="Last keyframe"
            title="Last keyframe (End)"
            onClick={() => jump(safeItems.length - 1)}
            disabled={activeIndex === safeItems.length - 1}
          >
            <SkipForward size={15} />
          </button>
        </div>
        <span>
          {clock(displayedElapsed)} / {clock(total)}
        </span>
        <TimelineScrubber
          label={`${label} playhead`}
          value={Math.min(displayedElapsed, total)}
          max={total}
          marks={offsets}
          onChange={seek}
        />
        <span>{label}</span>
      </div>
    </section>
  );
}
