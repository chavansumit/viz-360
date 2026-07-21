import type { JobStatus } from "./types";

export type OverrideValue<T> = { scope: "project" | "storyboard" | "shot"; value: T };

export function resolveSetting<T>(project: T, storyboard?: T | null, shot?: T | null): OverrideValue<T> {
  if (shot !== undefined && shot !== null) return { scope: "shot", value: shot };
  if (storyboard !== undefined && storyboard !== null) return { scope: "storyboard", value: storyboard };
  return { scope: "project", value: project };
}

export function fitMedia(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number, mode: "fit" | "fill") {
  const scale = mode === "fit"
    ? Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight)
    : Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  return { width: Math.round(sourceWidth * scale), height: Math.round(sourceHeight * scale), scale };
}

const allowedTransitions: Record<JobStatus, JobStatus[]> = {
  queued: ["preparing", "paused", "cancelled"],
  preparing: ["generating", "paused", "failed", "cancelled"],
  generating: ["processing", "paused", "failed", "cancelled"],
  processing: ["completed", "paused", "failed", "cancelled"],
  paused: ["queued", "cancelled"],
  completed: [],
  failed: ["queued"],
  cancelled: ["queued"],
};

export function canTransitionJob(from: JobStatus, to: JobStatus) {
  return allowedTransitions[from].includes(to);
}

export function canRender(shots: Array<{ locked: number; hidden: number }>) {
  const visible = shots.filter((shot) => !shot.hidden);
  return visible.length > 0 && visible.every((shot) => shot.locked === 1);
}

export function frameToSeconds(frame: number, fps: number) {
  if (fps <= 0) throw new Error("FPS must be positive");
  return frame / fps;
}

export function splitClip(start: number, duration: number, playhead: number) {
  const end = start + duration;
  if (playhead <= start || playhead >= end) throw new Error("Playhead must be inside the clip");
  return [
    { start, duration: playhead - start },
    { start: playhead, duration: end - playhead },
  ];
}
