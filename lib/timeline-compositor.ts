import type { Layer, ShotKeyframe, StudioData, VersionKind } from "./types";

const VISUAL_LAYER_TYPES = new Set([
  "image",
  "ai_image",
  "ai_video",
  "keyframe",
  "ai_keyframe",
  "visual",
  "drawing",
]);
const TEXT_LAYER_TYPES = new Set(["text", "caption", "annotation", "ai_keyframe"]);
const VISUAL_VERSION_KINDS = new Set<VersionKind>(["image", "import", "drawing", "animatic"]);
const TIME_PRECISION = 1_000_000;

type LayerPayload = {
  source?: string;
  keyframeId?: string;
};

export type ComposedVisualLayer = {
  layerId: string;
  type: Layer["type"];
  source: string;
  orderIndex: number;
  sourceOffset: number;
};

export type ShotTimelineSegment = {
  id: string;
  shotId: string;
  frameId?: string;
  start: number;
  duration: number;
  title: string;
  description: string;
  visuals: ComposedVisualLayer[];
  showText: boolean;
};

function payload(layer: Layer): LayerPayload {
  try {
    return JSON.parse(layer.payload || "{}") as LayerPayload;
  } catch {
    return {};
  }
}

function roundTime(value: number) {
  return Math.round(value * TIME_PRECISION) / TIME_PRECISION;
}

function inRange(start: number, duration: number, at: number) {
  return start <= at && at < start + Math.max(0, duration);
}

function activeFrameAt(frames: ShotKeyframe[], at: number) {
  const active = frames
    .filter((frame) => inRange(frame.time, frame.duration, at))
    .sort((a, b) => b.orderIndex - a.orderIndex)[0];
  if (active) return active;

  // Keyframes hold their narrative metadata through timing gaps. Visuals do not:
  // only active, visible layers are allowed into the composition below.
  return frames.filter((frame) => frame.time <= at).at(-1) || frames[0];
}

function visualSource(
  layer: Layer,
  value: LayerPayload,
  activeVersions: Map<string, StudioData["entityVersions"][number]>,
) {
  const activeVersion = value.keyframeId ? activeVersions.get(value.keyframeId) : undefined;
  if (!activeVersion) return value.source;
  return VISUAL_VERSION_KINDS.has(activeVersion.kind) ? activeVersion.source || undefined : undefined;
}

export function composeShotTimeline(
  data: Pick<StudioData, "layers" | "shotKeyframes" | "entityVersions">,
  shotId: string,
  shotDuration: number,
): ShotTimelineSegment[] {
  const duration = Math.max(0.25, shotDuration || 0.25);
  const frames = data.shotKeyframes
    .filter((frame) => frame.shotId === shotId)
    .slice()
    .sort((a, b) => a.time - b.time || a.orderIndex - b.orderIndex);
  const visibleLayers = data.layers
    .filter((layer) => layer.shotId === shotId && !layer.hidden)
    .slice()
    .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  const authoredLayers = data.layers.filter(
    (layer) => layer.shotId === shotId && (VISUAL_LAYER_TYPES.has(layer.type) || TEXT_LAYER_TYPES.has(layer.type)),
  );
  const activeVersions = new Map(
    data.entityVersions
      .filter((version) => version.entityType === "keyframe" && version.isActive)
      .map((version) => [version.entityId, version]),
  );

  const boundaries = new Set<number>([0, roundTime(duration)]);
  for (const frame of frames) {
    boundaries.add(roundTime(Math.max(0, Math.min(duration, frame.time))));
    boundaries.add(roundTime(Math.max(0, Math.min(duration, frame.time + frame.duration))));
  }
  for (const layer of visibleLayers) {
    if (!VISUAL_LAYER_TYPES.has(layer.type) && !TEXT_LAYER_TYPES.has(layer.type)) continue;
    boundaries.add(roundTime(Math.max(0, Math.min(duration, layer.start))));
    boundaries.add(roundTime(Math.max(0, Math.min(duration, layer.start + layer.duration))));
  }

  const points = [...boundaries].sort((a, b) => a - b);
  const segments: ShotTimelineSegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (end <= start) continue;

    const frame = activeFrameAt(frames, start);
    const activeLayers = visibleLayers.filter((layer) => inRange(layer.start, layer.duration, start));
    const visuals = activeLayers
      .filter((layer) => VISUAL_LAYER_TYPES.has(layer.type))
      .flatMap((layer) => {
        const value = payload(layer);
        const source = visualSource(layer, value, activeVersions);
        return source
          ? [{
              layerId: layer.id,
              type: layer.type,
              source,
              orderIndex: layer.orderIndex,
              sourceOffset: Math.max(0, start - layer.start),
            }]
          : [];
      })
      .filter((visual, visualIndex, all) =>
        all.findLastIndex((candidate) => candidate.source === visual.source) === visualIndex,
      );
    const hasVisibleText = activeLayers.some((layer) => TEXT_LAYER_TYPES.has(layer.type));
    const hasAuthoredTimelineContent = authoredLayers.length > 0;

    segments.push({
      id: `${shotId}:${start.toFixed(6)}`,
      shotId,
      frameId: frame?.id,
      start,
      duration: roundTime(end - start),
      title: frame?.title || "Timeline gap",
      description: frame?.description || "No visible layer is active at this time.",
      visuals,
      showText: hasVisibleText || (!hasAuthoredTimelineContent && visuals.length === 0),
    });
  }

  return segments;
}
