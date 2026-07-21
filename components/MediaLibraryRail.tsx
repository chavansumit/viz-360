"use client";

import { ChevronDown, Film, GripVertical, Image as ImageIcon, Images, LoaderCircle, Music2, Star, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { StudioData } from "@/lib/types";

export type TimelineMedia = {
  id: string;
  name: string;
  type: "image" | "ai_video" | "audio" | "group";
  source?: string;
  duration: number;
  groupItems?: Array<{ mediaAssetId: string; keyframeId: string; start: number; duration: number; previewUrl: string; name: string }>;
};

export const TIMELINE_MEDIA_MIME = "application/x-viz360-media";

export function projectMedia(data: StudioData): TimelineMedia[] {
  const groupedAssetIds = new Set(data.mediaGroups.flatMap((group) => group.items.map((item) => item.mediaAssetId)));
  const groupedKeyframeIds = new Set(data.mediaGroups.flatMap((group) => group.items.map((item) => item.keyframeId)));
  for (const layer of data.layers) {
    if (layer.type !== "ai_image") continue;
    try {
      const payload = JSON.parse(layer.payload || "{}") as { mediaId?: string; keyframeId?: string };
      if (payload.mediaId && payload.keyframeId && groupedKeyframeIds.has(payload.keyframeId)) groupedAssetIds.add(payload.mediaId);
    } catch { /* Keep malformed legacy assets visible. */ }
  }
  const items: TimelineMedia[] = [
    {
      id: `project-${data.activeProject.id}`,
      name: `${data.activeProject.title} key art`,
      type: "image",
      source: data.activeProject.thumbnail,
      duration: 4,
    },
  ];
  for (const group of data.mediaGroups) {
    items.unshift({ id: group.id, name: group.name, type: "group", source: group.items[0]?.previewUrl, duration: group.duration, groupItems: group.items });
  }
  if (data.referenceClip)
    items.unshift({
      id: data.referenceClip.id,
      name: data.referenceClip.originalName,
      type: data.referenceClip.mimeType.startsWith("video/") ? "ai_video" : "image",
      source: data.referenceClip.previewUrl,
      duration: 4,
    });
  for (const asset of data.mediaAssets) {
    if (groupedAssetIds.has(asset.id)) continue;
    items.unshift({
      id: asset.id,
      name: asset.originalName,
      type: asset.mimeType.startsWith("audio/")
        ? "audio"
        : asset.mimeType.startsWith("video/")
          ? "ai_video"
          : "image",
      source: asset.previewUrl,
      duration: asset.duration,
    });
  }
  const known = new Set(items.map((item) => item.name));
  for (const layer of data.layers) {
    if (layer.type !== "audio" || known.has(layer.name)) continue;
    known.add(layer.name);
    items.push({ id: `media-${layer.id}`, name: layer.name, type: "audio", duration: layer.duration });
  }
  return items;
}

export function MediaLibraryRail({ data, compact = false, onImported }: { data: StudioData; compact?: boolean; onImported?: () => Promise<void> | void }) {
  const items = projectMedia(data);
  const inputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [expandedGroup, setExpandedGroup] = useState("");
  async function importMedia(file?: File) {
    if (!file) return;
    setImporting(true);
    setError("");
    const body = new FormData();
    body.append("projectId", data.activeProject.id);
    body.append("media", file);
    const response = await fetch("/api/media", { method: "POST", body });
    const payload = await response.json();
    setImporting(false);
    if (!response.ok) {
      setError(payload.error || "Unable to import media.");
      return;
    }
    await onImported?.();
    if (inputRef.current) inputRef.current.value = "";
  }
  async function setProjectThumbnail(mediaAssetId: string, keyframeId = "") {
    setError("");
    const response = await fetch("/api/thumbnails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, mediaAssetId, keyframeId, mode: "manual" }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Unable to set the project thumbnail.");
      return;
    }
    await onImported?.();
  }
  return (
    <section className={`media-library-rail ${compact ? "compact" : ""}`} aria-label="Media library">
      <header>
        <div><strong>Media</strong><span>{items.length} reusable items</span></div>
        <button title="Import media" aria-label="Import media" onClick={() => inputRef.current?.click()} disabled={importing}>
          {importing ? <LoaderCircle className="spin" size={14} /> : <Upload size={14} />}
        </button>
        <input ref={inputRef} hidden type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg" onChange={(event) => void importMedia(event.target.files?.[0])} />
      </header>
      <p>Drag media onto any shot or layer track.</p>
      {error ? <p className="media-rail-error" role="alert">{error}</p> : null}
      <div className="media-rail-list">
        {items.map((item) => {
          const Icon = item.type === "audio" ? Music2 : item.type === "ai_video" ? Film : item.type === "group" ? Images : ImageIcon;
          return (
            <div className="media-rail-entry" key={item.id}>
            <div
              className="media-rail-item"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "copy";
                event.dataTransfer.setData(TIMELINE_MEDIA_MIME, JSON.stringify(item));
              }}
            >
              <span className="media-rail-thumb" style={item.source && (item.type === "image" || item.type === "group") ? { backgroundImage: `url(${item.source})` } : undefined}><Icon size={15} /></span>
              <span><strong>{item.name}</strong><small>{item.type === "group" ? `${item.groupItems?.length || 0} timed keyframes` : item.type.replace("ai_", "")} · {item.duration.toFixed(1)}s</small></span>
              <span className="media-item-actions">
                {!item.id.startsWith("project-") && item.type !== "audio" && item.type !== "ai_video" ? <button className="media-thumbnail-button" title="Set as project thumbnail" aria-label={`Set ${item.name} as project thumbnail`} onClick={(event) => { event.stopPropagation(); const child = item.type === "group" ? item.groupItems?.[0] : undefined; void setProjectThumbnail(child?.mediaAssetId || item.id, child?.keyframeId || ""); }}><Star size={12} fill={data.thumbnailSelection?.mediaAssetId === (item.type === "group" ? item.groupItems?.[0]?.mediaAssetId : item.id) ? "currentColor" : "none"} /></button> : null}
                {item.type === "group" ? <button className="media-group-toggle" aria-label={`Expand ${item.name}`} onClick={() => setExpandedGroup((current) => current === item.id ? "" : item.id)}><ChevronDown size={13} /></button> : <GripVertical size={13} />}
              </span>
            </div>
            {item.type === "group" && expandedGroup === item.id ? <div className="media-group-items">{item.groupItems?.map((child, index) => <div key={child.keyframeId} draggable title="Drag this keyframe image by itself" onDragStart={(event) => { event.dataTransfer.effectAllowed = "copy"; event.dataTransfer.setData(TIMELINE_MEDIA_MIME, JSON.stringify({ id: child.mediaAssetId, name: child.name, type: "image", source: child.previewUrl, duration: child.duration } satisfies TimelineMedia)); }}><span style={{ backgroundImage: `url(${child.previewUrl})` }} /><small>{index + 1}. {child.name}<br />{child.start.toFixed(1)}s · {child.duration.toFixed(1)}s</small><button title="Set as project thumbnail" aria-label={`Set ${child.name} as project thumbnail`} onClick={(event) => { event.stopPropagation(); void setProjectThumbnail(child.mediaAssetId, child.keyframeId); }}><Star size={11} fill={data.thumbnailSelection?.mediaAssetId === child.mediaAssetId ? "currentColor" : "none"} /></button></div>)}</div> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
