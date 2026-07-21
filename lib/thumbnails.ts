import type { Layer, Scene, Shot, StudioData } from "./types";

export type TimelineThumbnail = {
  keyframeId: string;
  mediaAssetId: string;
  src: string;
  title: string;
  time: number;
};

function payload(layer: Layer) {
  try {
    return JSON.parse(layer.payload || "{}") as { source?: string; mediaId?: string; keyframeId?: string };
  } catch {
    return {} as { source?: string; mediaId?: string; keyframeId?: string };
  }
}

export function shotTimelineThumbnails(data: StudioData, shotId: string): TimelineThumbnail[] {
  const group = data.mediaGroups.find((item) => item.shotId === shotId);
  if (group?.items.length) {
    return group.items
      .slice()
      .sort((a, b) => a.start - b.start || a.orderIndex - b.orderIndex)
      .map((item) => ({ keyframeId: item.keyframeId, mediaAssetId: item.mediaAssetId, src: item.previewUrl, title: item.name, time: item.start }));
  }

  const frameOrder = new Map(
    data.shotKeyframes
      .filter((frame) => frame.shotId === shotId)
      .sort((a, b) => a.time - b.time)
      .map((frame, index) => [frame.id, { index, time: frame.time, title: frame.title }]),
  );
  const byFrame = new Map<string, TimelineThumbnail>();
  for (const layer of data.layers) {
    if (layer.shotId !== shotId || layer.hidden || !["image", "ai_image", "visual"].includes(layer.type)) continue;
    const value = payload(layer);
    if (!value.source) continue;
    const keyframeId = value.keyframeId || `layer-${layer.id}`;
    if (byFrame.has(keyframeId)) continue;
    const frame = frameOrder.get(keyframeId);
    byFrame.set(keyframeId, {
      keyframeId,
      mediaAssetId: value.mediaId || layer.id,
      src: value.source,
      title: frame?.title || layer.name,
      time: frame?.time ?? layer.start,
    });
  }
  return [...byFrame.values()].sort((a, b) => a.time - b.time);
}

export function shotPrimaryThumbnail(data: StudioData, shotId: string) {
  return shotTimelineThumbnails(data, shotId)[0];
}

export function orderedSceneShots(data: StudioData, sceneId: string): Shot[] {
  return data.shots
    .filter((shot) => shot.storyboardId === sceneId && !shot.hidden)
    .slice()
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

export function scenePrimaryThumbnail(data: StudioData, sceneOrId: Scene | string) {
  const sceneId = typeof sceneOrId === "string" ? sceneOrId : sceneOrId.id;
  for (const shot of orderedSceneShots(data, sceneId)) {
    const thumbnail = shotPrimaryThumbnail(data, shot.id);
    if (thumbnail) return thumbnail;
  }
  return undefined;
}

export function projectPrimaryThumbnail(data: StudioData) {
  if (data.thumbnailSelection?.source) {
    return { keyframeId: data.thumbnailSelection.keyframeId || "manual", mediaAssetId: data.thumbnailSelection.mediaAssetId, src: data.thumbnailSelection.source, title: "Project thumbnail", time: 0 };
  }
  for (const scene of data.scenes.filter((item) => !item.hidden).slice().sort((a, b) => a.orderIndex - b.orderIndex)) {
    const thumbnail = scenePrimaryThumbnail(data, scene);
    if (thumbnail) return thumbnail;
  }
  return undefined;
}
