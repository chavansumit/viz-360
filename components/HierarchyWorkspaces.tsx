"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Layers3,
  LoaderCircle,
  Music2,
  Pencil,
  Plus,
  Scissors,
  Share2,
  Sparkles,
  Star,
  Trash2,
  WandSparkles,
} from "lucide-react";
import type { Layer, Scene, Shot, ShotKeyframe, StudioData, VersionKind } from "@/lib/types";
import type { Screen } from "./AppShell";
import { EntityDialog, type EntityValues } from "./EntityDialog";
import { ProjectTabs } from "./ProjectTabs";
import { TextPreviewPlayer, type PreviewItem } from "./TextPreviewPlayer";
import { TIMELINE_MEDIA_MIME, type TimelineMedia } from "./MediaLibraryRail";
import { TimelineClip } from "./TimelineClip";
import { TimelineScrubber } from "./TimelineScrubber";
import { TimelineVersionMenu } from "./TimelineVersionMenu";
import { DrawingDialog, type DrawingFrameOutput, type DrawingSaveOptions } from "./DrawingDialog";
import { scenePrimaryThumbnail, shotTimelineThumbnails } from "@/lib/thumbnails";
import { composeShotTimeline } from "@/lib/timeline-compositor";

type Navigate = (screen: Screen) => void;
type Refresh = () => Promise<void>;
function settings(value: string) {
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}
function durationLabel(seconds: number) {
  const safe = Number.isFinite(seconds) ? seconds : 0;
  return `${Math.floor(safe / 60)
    .toString()
    .padStart(2, "0")}:${Math.round(safe % 60)
    .toString()
    .padStart(2, "0")}`;
}

function layerPayload(layer: Layer) {
  try { return JSON.parse(layer.payload || "{}") as { source?: string; mediaId?: string; generationState?: string; continuityVersion?: number; animaticGroupId?: string; role?: string }; }
  catch { return {} as { source?: string; mediaId?: string; generationState?: string; continuityVersion?: number; animaticGroupId?: string; role?: string }; }
}

type DrawingVersionMetadata = {
  animaticGroupId?: string;
  frameIndex?: number;
  note?: string;
  sourceSketchUrl?: string;
  sourceSketchVersionId?: string;
};

function drawingVersionMetadata(value: string) {
  try { return JSON.parse(value || "{}") as DrawingVersionMetadata; }
  catch { return {} as DrawingVersionMetadata; }
}

function shotPreviewItems(data: StudioData, scene: Scene, shot: Shot, sceneIndex: number, shotIndex: number): PreviewItem[] {
  const frames = data.shotKeyframes.filter((frame) => frame.shotId === shot.id).sort((a, b) => a.time - b.time);
  const frameIndexes = new Map(frames.map((frame, index) => [frame.id, index]));
  return composeShotTimeline(data, shot.id, shot.duration).map((segment) => {
    const frameIndex = segment.frameId ? frameIndexes.get(segment.frameId) : undefined;
    return {
      id: segment.id,
      selectionId: segment.frameId || shot.id,
      title: segment.title === "Timeline gap" ? shot.title : segment.title,
      description: segment.title === "Timeline gap" ? String(settings(shot.settings).scriptExcerpt || shot.description) : segment.description,
      duration: segment.duration,
      eyebrow: `Scene ${sceneIndex + 1} · Shot ${shotIndex + 1}${frameIndex === undefined ? "" : ` · Keyframe ${frameIndex + 1}`}`,
      metadata: `${scene.title} / ${shot.title} · ${segment.start.toFixed(2)}s`,
      imageUrls: segment.visuals.map((visual) => visual.source),
      imageUrl: segment.visuals.at(-1)?.source,
      showText: segment.showText,
    };
  });
}

function readTimelineMedia(event: React.DragEvent): TimelineMedia | null {
  try {
    const value = event.dataTransfer.getData(TIMELINE_MEDIA_MIME);
    return value ? JSON.parse(value) as TimelineMedia : null;
  } catch { return null; }
}

async function mutate(
  method: "POST" | "PATCH" | "DELETE",
  payload: Record<string, unknown>,
) {
  const response = await fetch("/api/hierarchy", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Unable to save the change.");
  return body;
}

function confirmDelete(label: string) {
  return window.confirm(
    `Delete ${label}? This removes its child timeline items. Project deletion remains recoverable.`,
  );
}

function EntityActions({
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  horizontal = false,
}: {
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  horizontal?: boolean;
}) {
  return (
    <div
      className="entity-actions"
      onClick={(event) => event.stopPropagation()}
    >
      {onMoveUp && (
        <button aria-label={horizontal ? "Move left" : "Move up"} onClick={onMoveUp}>
          {horizontal ? <ArrowLeft size={13} /> : <ChevronUp size={13} />}
        </button>
      )}
      {onMoveDown && (
        <button aria-label={horizontal ? "Move right" : "Move down"} onClick={onMoveDown}>
          {horizontal ? <ArrowRight size={13} /> : <ChevronDown size={13} />}
        </button>
      )}
      <button aria-label="Edit" onClick={onEdit}>
        <Pencil size={13} />
      </button>
      <button className="danger" aria-label="Delete" onClick={onDelete}>
        <Trash2 size={13} />
      </button>
    </div>
  );
}

function ProductionActions({
  onViewScript,
  prompt,
  downloadHref,
  onCopied,
}: {
  onViewScript: () => void;
  prompt: string;
  downloadHref: string;
  onCopied: () => void;
}) {
  return (
    <div className="production-actions">
      <button className="button secondary" onClick={onViewScript}><FileText size={14} /> View script</button>
      <a className="button secondary" href={downloadHref}><Download size={14} /> Download MP4</a>
      <button className="button secondary" onClick={async () => { await navigator.clipboard.writeText(prompt); onCopied(); }}><Share2 size={14} /> Copy prompt</button>
    </div>
  );
}

function TextViewer({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal text-viewer-modal">
        <button className="modal-close" onClick={onClose}>×</button>
        <p className="eyeline">Source context</p>
        <h2>{title}</h2>
        <pre>{text}</pre>
        <div className="modal-actions">
          <button className="button secondary" onClick={onClose}>Close</button>
          <button className="button primary" onClick={() => void navigator.clipboard.writeText(text)}><Clipboard size={14} /> Copy script</button>
        </div>
      </div>
    </div>
  );
}

export function ProjectWorkspace({
  data,
  setScreen,
  selectScene,
  onRefresh,
  onProjectDeleted,
}: {
  data: StudioData;
  setScreen: Navigate;
  selectScene: (id: string) => void;
  onRefresh: Refresh;
  onProjectDeleted: (nextProjectId: string | null) => Promise<void>;
}) {
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<{
    kind: "project" | "scene";
    scene?: Scene;
  } | null>(null);
  const [activeSceneId, setActiveSceneId] = useState("");
  const [draggedSceneId, setDraggedSceneId] = useState("");
  const visibleScenes = data.scenes.filter((scene) => !scene.hidden);
  const previewItems: PreviewItem[] = visibleScenes.flatMap((scene, sceneIndex) => {
    const sceneShots = data.shots.filter((shot) => shot.storyboardId === scene.id && !shot.hidden).sort((a, b) => a.orderIndex - b.orderIndex);
    if (!sceneShots.length) {
      const detail = settings(scene.settings);
      return [{ id: scene.id, title: scene.title, description: String(detail.scriptExcerpt || scene.description), duration: Number(detail.duration || 6), eyebrow: `Scene ${sceneIndex + 1}`, metadata: "No shots yet · scene text fallback" }];
    }
    return sceneShots.flatMap((shot, shotIndex) => shotPreviewItems(data, scene, shot, sceneIndex, shotIndex));
  });
  function projectSceneForPreview(previewId: string) {
    const frame = data.shotKeyframes.find((item) => item.id === previewId);
    const shot = data.shots.find((item) => item.id === (frame?.shotId || previewId));
    return shot?.storyboardId || (data.scenes.some((item) => item.id === previewId) ? previewId : "");
  }

  async function generateScenes() {
    setGenerating(true);
    setNotice("");
    const response = await fetch("/api/ai/scenes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        script: data.script.content,
        title: data.activeProject.title,
        ratio: data.activeProject.ratio,
      }),
    });
    const body = await response.json();
    setGenerating(false);
    if (!response.ok) {
      setNotice(body.error || "Unable to create scenes.");
      return;
    }
    setNotice(`${body.sceneCount} scenes created with ${body.model}.`);
    await onRefresh();
  }

  async function copyAllPrompts() {
    const prompt = visibleScenes
      .map((scene, index) => {
        const detail = settings(scene.settings);
        return `SCENE ${index + 1}: ${scene.title}\n${String(detail.visualPrompt || scene.description)}`;
      })
      .join("\n\n---\n\n");
    await navigator.clipboard.writeText(prompt);
    setNotice("All scene prompts copied.");
  }
  async function restoreAutomaticProjectThumbnail() {
    const response = await fetch("/api/thumbnails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, mode: "auto" }),
    });
    setNotice(response.ok ? "Project thumbnail now follows the first available timeline image." : "Unable to restore automatic thumbnail selection.");
    if (response.ok) await onRefresh();
  }
  async function saveDialog(values: EntityValues) {
    if (dialog?.kind === "project")
      await mutate("PATCH", {
        kind: "project",
        id: data.activeProject.id,
        values,
      });
    else if (dialog?.scene)
      await mutate("PATCH", { kind: "scene", id: dialog.scene.id, values });
    else
      await mutate("POST", {
        kind: "scene",
        parentId: data.activeProject.id,
        values,
      });
    await onRefresh();
  }
  async function removeProject() {
    if (!confirmDelete(`project “${data.activeProject.title}”`)) return;
    const body = await mutate("DELETE", {
      kind: "project",
      id: data.activeProject.id,
    });
    await onProjectDeleted(body.nextProjectId);
  }
  async function removeScene(scene: Scene) {
    if (!confirmDelete(`scene “${scene.title}”`)) return;
    await mutate("DELETE", { kind: "scene", id: scene.id });
    await onRefresh();
  }
  async function moveScene(scene: Scene, direction: -1 | 1) {
    const current = visibleScenes.findIndex((item) => item.id === scene.id);
    const neighbor = visibleScenes[current + direction];
    if (!neighbor) return;
    await Promise.all([
      mutate("PATCH", {
        kind: "scene",
        id: scene.id,
        values: { orderIndex: neighbor.orderIndex },
      }),
      mutate("PATCH", {
        kind: "scene",
        id: neighbor.id,
        values: { orderIndex: scene.orderIndex },
      }),
    ]);
    await onRefresh();
  }
  async function reorderScene(draggedId: string, targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const ordered = [...visibleScenes];
    const from = ordered.findIndex((scene) => scene.id === draggedId);
    const to = ordered.findIndex((scene) => scene.id === targetId);
    if (from < 0 || to < 0) return;
    const [dragged] = ordered.splice(from, 1);
    ordered.splice(to, 0, dragged);
    await Promise.all(ordered.map((scene, orderIndex) => scene.orderIndex === orderIndex
      ? Promise.resolve()
      : mutate("PATCH", { kind: "scene", id: scene.id, values: { orderIndex } })));
    setDraggedSceneId("");
    await onRefresh();
  }

  if (!data.script.content.trim() && !visibleScenes.length)
    return (
      <main className="hierarchy-page hierarchy-empty">
        <WandSparkles size={34} />
        <p className="eyeline">Project workspace</p>
        <h1>Start with your story</h1>
        <p>
          Your project description is already loaded into the AI prompt. Tweak
          it or generate the script as-is.
        </p>
        <button className="button primary" onClick={() => setScreen("script")}>
          <Sparkles size={16} /> Create a script using AI
        </button>
      </main>
    );

  return (
    <main className="hierarchy-page project-hierarchy">
      <header className="hierarchy-heading">
        <div>
          <p className="eyeline">Project workspace</p>
          <h1>{data.activeProject.title}</h1>
          <span>
            {visibleScenes.length} scenes · {data.shots.length} shots ·{" "}
            {data.activeProject.ratio} · {data.activeProject.fps} fps
          </span>
        </div>
        <div className="heading-actions">
          {data.thumbnailSelection ? <button className="button secondary" onClick={() => void restoreAutomaticProjectThumbnail()}><Star size={14} /> Use automatic thumbnail</button> : null}
          <button
            className="button secondary"
            onClick={() => setDialog({ kind: "project" })}
          >
            <Pencil size={15} /> Edit project
          </button>
          <button className="button ghost-danger" onClick={removeProject}>
            <Trash2 size={15} /> Delete
          </button>
          <button
            className="button secondary"
            onClick={copyAllPrompts}
            disabled={!visibleScenes.length}
          >
            <Clipboard size={15} /> Copy prompts
          </button>
          <button
            className="button primary"
            onClick={generateScenes}
            disabled={generating || data.script.content.trim().length < 40}
          >
            {generating ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Sparkles size={16} />
            )}{" "}
            {generating
              ? "Breaking into scenes…"
              : visibleScenes.length
                ? "Regenerate scenes"
                : "Create scenes"}
          </button>
        </div>
      </header>
      <ProjectTabs active="view" setScreen={setScreen} />
      {notice && <p className="ai-feedback">{notice}</p>}
      <TextPreviewPlayer
        items={previewItems}
        label="Project"
        ratio={data.activeProject.ratio}
        fps={data.activeProject.fps}
        onActiveChange={(id) => setActiveSceneId(projectSceneForPreview(id))}
      />
      <div className="section-heading hierarchy-section-title">
        <div>
          <h2>Scenes</h2>
          <p>
            Scenes play in timeline order. Double-click a card to open its
            editor.
          </p>
        </div>
        <button
          className="button secondary compact-button"
          onClick={() => setDialog({ kind: "scene" })}
        >
          <Plus size={14} /> New scene
        </button>
      </div>
      <section className="scene-grid">
        {visibleScenes.map((scene, index) => {
          const detail = settings(scene.settings);
          const shotCount = data.shots.filter(
            (shot) => shot.storyboardId === scene.id,
          ).length;
          const sceneDuration = data.shots.filter((shot) => shot.storyboardId === scene.id && !shot.hidden).reduce((total, shot) => total + shot.duration, 0);
          const sceneThumbnail = scenePrimaryThumbnail(data, scene);
          return (
            <article
              className={`scene-card ${activeSceneId === scene.id ? "selected" : ""} ${draggedSceneId === scene.id ? "dragging" : ""}`}
              key={scene.id}
              draggable
              onDragStart={(event) => { setDraggedSceneId(scene.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/x-viz360-scene", scene.id); }}
              onDragEnd={() => setDraggedSceneId("")}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
              onDrop={(event) => { event.preventDefault(); void reorderScene(event.dataTransfer.getData("text/x-viz360-scene") || draggedSceneId, scene.id); }}
              onClick={() => setActiveSceneId(scene.id)}
              onDoubleClick={() => {
                selectScene(scene.id);
                setScreen("scene");
              }}
            >
              <div className={`scene-card-preview ${sceneThumbnail ? "has-image" : ""}`} style={sceneThumbnail ? { backgroundImage: `url(${sceneThumbnail.src})` } : undefined}>
                <span>SC {String(index + 1).padStart(2, "0")}</span>
                <EntityActions
                  onEdit={() => setDialog({ kind: "scene", scene })}
                  onDelete={() => void removeScene(scene)}
                  onMoveUp={index ? () => void moveScene(scene, -1) : undefined}
                  onMoveDown={
                    index < visibleScenes.length - 1
                      ? () => void moveScene(scene, 1)
                      : undefined
                  }
                  horizontal
                />
                {!sceneThumbnail ? <p>{String(detail.scriptExcerpt || scene.description)}</p> : null}
              </div>
              <div className="scene-card-body">
                <h3>{scene.title}</h3>
                <p>{scene.description}</p>
                <footer>
                  <span>
                    {shotCount} shots ·{" "}
                    {durationLabel(sceneDuration || Number(detail.duration || 0))}
                  </span>
                  <button
                    onClick={() => {
                      selectScene(scene.id);
                      setScreen("scene");
                    }}
                  >
                    Open scene
                  </button>
                </footer>
              </div>
            </article>
          );
        })}
        {!visibleScenes.length && (
          <button
            className="new-scene-card"
            onClick={() => setDialog({ kind: "scene" })}
          >
            <Plus size={24} />
            <strong>Create the first scene</strong>
            <span>Start manually or use local AI above.</span>
          </button>
        )}
      </section>
      {dialog && (
        <EntityDialog
          title={
            dialog.kind === "project"
              ? "Edit project"
              : dialog.scene
                ? "Edit scene"
                : "Create scene"
          }
          submitLabel={
            dialog.scene || dialog.kind === "project"
              ? "Save changes"
              : "Create scene"
          }
          duration={dialog.kind === "scene"}
          initial={
            dialog.kind === "project"
              ? {
                  title: data.activeProject.title,
                  description: data.activeProject.description,
                }
              : dialog.scene
                ? {
                    title: dialog.scene.title,
                    description: dialog.scene.description,
                    duration: Number(
                      settings(dialog.scene.settings).duration || 8,
                    ),
                  }
                : {
                    title: "New scene",
                    description:
                      "Describe the story beat covered by this scene.",
                    duration: 8,
                  }
          }
          onClose={() => setDialog(null)}
          onSubmit={saveDialog}
        />
      )}
    </main>
  );
}

export function SceneEditor({
  data,
  sceneId,
  setScreen,
  selectShot,
  openShotDrawing,
  onRefresh,
}: {
  data: StudioData;
  sceneId: string;
  setScreen: Navigate;
  selectShot: (id: string) => void;
  openShotDrawing: (shotId: string, frameId: string) => void;
  onRefresh: Refresh;
}) {
  const scene =
    data.scenes.find((item) => item.id === sceneId) || data.scenes[0];
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");
  const [viewingScript, setViewingScript] = useState(false);
  const [activeShotId, setActiveShotId] = useState("");
  const [dialog, setDialog] = useState<{
    kind: "scene" | "shot";
    shot?: Shot;
  } | null>(null);
  if (!scene)
    return (
      <main className="hierarchy-page hierarchy-empty">
        <h1>No scene selected</h1>
        <button
          className="button primary"
          onClick={() => setScreen("overview")}
        >
          Back to project
        </button>
      </main>
    );
  const detail = settings(scene.settings);
  const shots = data.shots
    .filter((shot) => shot.storyboardId === scene.id && !shot.hidden)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const sceneDuration =
    shots.reduce((total, shot) => total + shot.duration, 0) ||
    Number(detail.duration || 1);
  const audioLayers = shots.flatMap((shot) =>
    data.layers
      .filter((layer) => layer.shotId === shot.id && layer.type === "audio")
      .map((layer) => ({ shot, layer })),
  );
  const previewItems = shots.flatMap((shot, shotIndex) => shotPreviewItems(data, scene, shot, 0, shotIndex));
  const shotOffsets = shots.map((_, index) => shots.slice(0, index).reduce((total, item) => total + item.duration, 0));
  function sceneShotForPreview(previewId: string) {
    return data.shotKeyframes.find((item) => item.id === previewId)?.shotId || previewId;
  }
  async function generateShots() {
    setGenerating(true);
    setNotice("");
    const response = await fetch("/api/ai/shots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        sceneId: scene.id,
        sceneTitle: scene.title,
        sceneDescription: scene.description,
        script: String(detail.scriptExcerpt || scene.description),
        ratio: data.activeProject.ratio,
        projectTitle: data.activeProject.title,
      }),
    });
    const body = await response.json();
    setGenerating(false);
    if (!response.ok) {
      setNotice(body.error || "Unable to create shots.");
      return;
    }
    setNotice(`${body.shotCount} shots created with ${body.model}.`);
    await onRefresh();
  }
  function openShot(shotId: string) {
    selectShot(shotId);
    setScreen("shot");
  }
  async function drawShot(shot: Shot) {
    let frame = data.shotKeyframes
      .filter((item) => item.shotId === shot.id)
      .sort((a, b) => a.time - b.time)[0];
    if (!frame) {
      frame = await mutate("POST", {
        kind: "keyframe",
        parentId: shot.id,
        values: {
          title: `${shot.title} · Sketch frame 1`,
          description: shot.description || "First hand-drawn animatic frame.",
          duration: Math.max(.25, shot.duration),
          time: 0,
          prompt: String(settings(shot.settings).visualPrompt || shot.description || "Hand-drawn animatic frame"),
        },
      }) as ShotKeyframe;
      await onRefresh();
    }
    openShotDrawing(shot.id, frame.id);
  }
  async function saveDialog(values: EntityValues) {
    if (dialog?.kind === "scene")
      await mutate("PATCH", { kind: "scene", id: scene.id, values });
    else if (dialog?.shot)
      await mutate("PATCH", { kind: "shot", id: dialog.shot.id, values });
    else await mutate("POST", { kind: "shot", parentId: scene.id, values });
    await onRefresh();
  }
  async function removeScene() {
    if (!confirmDelete(`scene “${scene.title}”`)) return;
    await mutate("DELETE", { kind: "scene", id: scene.id });
    await onRefresh();
    setScreen("overview");
  }
  async function removeShot(shot: Shot) {
    if (!confirmDelete(`shot “${shot.title}”`)) return;
    await mutate("DELETE", { kind: "shot", id: shot.id });
    setActiveShotId("");
    await onRefresh();
  }
  async function moveShot(shot: Shot, direction: -1 | 1) {
    const current = shots.findIndex((item) => item.id === shot.id);
    const neighbor = shots[current + direction];
    if (!neighbor) return;
    await Promise.all([
      mutate("PATCH", {
        kind: "shot",
        id: shot.id,
        values: { orderIndex: neighbor.orderIndex },
      }),
      mutate("PATCH", {
        kind: "shot",
        id: neighbor.id,
        values: { orderIndex: shot.orderIndex },
      }),
    ]);
    await onRefresh();
  }
  async function positionShot(shot: Shot, values: { start: number; duration: number }) {
    const targetIndex = Math.max(0, Math.min(shots.length - 1, Math.round((values.start / Math.max(sceneDuration, .01)) * Math.max(0, shots.length - 1))));
    const reordered = shots.filter((item) => item.id !== shot.id);
    reordered.splice(targetIndex, 0, shot);
    await Promise.all([
      mutate("PATCH", { kind: "shot", id: shot.id, values: { duration: Math.max(.5, values.duration) } }),
      ...reordered.map((item, index) => item.orderIndex === index ? Promise.resolve(null) : mutate("PATCH", { kind: "shot", id: item.id, values: { orderIndex: index } })),
    ]);
    await onRefresh();
  }
  async function addMediaToShot(shot: Shot, media: TimelineMedia) {
    const layers = media.type === "group" && media.groupItems?.length
      ? media.groupItems.map((item) => ({ name: item.name, type: "ai_image", start: item.start, duration: Math.min(item.duration, Math.max(.25, shot.duration - item.start)), payload: { source: item.previewUrl, mediaId: item.mediaAssetId, mediaGroupId: media.id, keyframeId: item.keyframeId } }))
      : [{ name: media.name, type: media.type, start: 0, duration: Math.min(shot.duration, media.duration), payload: { source: media.source, mediaId: media.id } }];
    await Promise.all(layers.map((values) => mutate("POST", { kind: "layer", parentId: shot.id, values })));
    setNotice(`${media.name} added to ${shot.title}.`);
    await onRefresh();
  }
  async function shotVersionAction(shot: Shot, action: "create-version" | "activate-version" | "rename-version" | "duplicate-version" | "delete-version", values: Record<string, unknown> = {}) {
    if (action === "delete-version" && !window.confirm("Delete this shot version?")) return;
    const response = await fetch("/api/editor/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, entityType: "shot", entityId: shot.id, ...values }) });
    const body = await response.json();
    setNotice(response.ok ? "Shot version updated." : body.error || "Unable to update the shot version.");
    if (response.ok) await onRefresh();
  }
  async function importShotVersion(shot: Shot, file: File) {
    const form = new FormData();
    form.append("projectId", data.activeProject.id);
    form.append("media", file);
    const response = await fetch("/api/media", { method: "POST", body: form });
    const asset = await response.json();
    if (!response.ok) { setNotice(asset.error || "Unable to import this shot version."); return; }
    await addMediaToShot(shot, { id: asset.id, name: asset.originalName, type: file.type.startsWith("video/") ? "ai_video" : "image", source: asset.previewUrl, duration: shot.duration });
    await shotVersionAction(shot, "create-version", { kind: "import", provider: "import", model: file.type, source: asset.previewUrl, duration: shot.duration });
  }
  return (
    <main className="hierarchy-page scene-editor-page">
      <header className="hierarchy-heading">
        <div>
          <button className="back-button" onClick={() => setScreen("overview")}>
            <ArrowLeft size={15} /> Project
          </button>
          <p className="hierarchy-crumb">
            Projects / {data.activeProject.title} / {scene.title}
          </p>
          <h1>
            {scene.title} <em>Scene</em>
          </h1>
          <span>
            {shots.length} shots · {durationLabel(sceneDuration)} ·{" "}
            {data.activeProject.ratio}
          </span>
        </div>
        <div className="heading-actions">
          <ProductionActions
            onViewScript={() => setViewingScript(true)}
            prompt={String(detail.visualPrompt || scene.description)}
            downloadHref={`/api/export/scene/${scene.id}`}
            onCopied={() => setNotice("Scene prompt copied.")}
          />
          <button
            className="button secondary"
            onClick={() => setDialog({ kind: "scene" })}
          >
            <Pencil size={15} /> Edit
          </button>
          <button className="button ghost-danger" onClick={removeScene}>
            <Trash2 size={15} /> Delete
          </button>
          <button
            className="button secondary"
            onClick={() => setDialog({ kind: "shot" })}
          >
            <Plus size={15} /> New shot
          </button>
          <button
            className="button primary"
            onClick={generateShots}
            disabled={generating}
          >
            {generating ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Sparkles size={16} />
            )}{" "}
            {generating
              ? "Designing shots…"
              : shots.length
                ? "Regenerate shots"
                : "Create shots"}
          </button>
        </div>
      </header>
      {notice && <p className="ai-feedback">{notice}</p>}
      <div className="editor-with-media">
        <div className="editor-primary">
          <TextPreviewPlayer
            items={previewItems}
            label="Scene"
            ratio={data.activeProject.ratio}
            fps={data.activeProject.fps}
            onActiveChange={(id) => setActiveShotId(sceneShotForPreview(id))}
            emptyAction={<div><WandSparkles size={26} /><strong>Turn this scene into shots</strong><p>Viz 360 will use the scene script to create an ordered shot timeline.</p><button className="button primary" onClick={() => void generateShots()} disabled={generating}>{generating ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />} {generating ? "Creating shots…" : "Auto-create shots"}</button><button className="button secondary" onClick={() => setDialog({ kind: "shot" })}><Plus size={15} /> Add manually</button></div>}
          />
      <section className="scene-timeline-card">
        <div className="timeline-header">
          <div>
            <h2>Scene timeline</h2>
            <p>Click to preview; double-click to open the Shot Editor.</p>
          </div>
          <span>{durationLabel(sceneDuration)}</span>
        </div>
        <div className="scene-ruler">
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index}>{Math.round((sceneDuration * index) / 5)}s</span>
          ))}
        </div>
        <div className="scene-track">
          <div className="track-label">
            <Film size={15} /> Shots
          </div>
          <div className="shot-clip-track interactive-track" data-timeline-track>
            {shots.map((shot, index) => {
              const versions = data.entityVersions.filter((version) => version.entityType === "shot" && version.entityId === shot.id);
              const activeVersion = versions.find((version) => version.isActive);
              return <TimelineClip
                key={shot.id}
                start={shotOffsets[index]}
                duration={shot.duration}
                total={sceneDuration}
                label={`Shot ${index + 1} · ${shot.title}`}
                detail={`${shot.duration.toFixed(1)}s`}
                selected={activeShotId === shot.id}
                onSelect={() => setActiveShotId(shot.id)}
                onChange={(values) => positionShot(shot, values)}
                onMediaDrop={(event) => { event.preventDefault(); const media = readTimelineMedia(event); if (media) void addMediaToShot(shot, media); }}
                onOpen={() => openShot(shot.id)}
                thumbnails={activeVersion ? activeVersion.source ? [{ src: activeVersion.source, title: activeVersion.label }] : [] : shotTimelineThumbnails(data, shot.id)}
                actions={<TimelineVersionMenu
                  versions={versions}
                  activeLabel={shot.title}
                  onActivate={(versionId) => void shotVersionAction(shot, "activate-version", { versionId })}
                  onRename={(versionId, label) => void shotVersionAction(shot, "rename-version", { versionId, label })}
                  onDuplicate={(versionId) => void shotVersionAction(shot, "duplicate-version", { versionId })}
                  onDelete={(versionId) => void shotVersionAction(shot, "delete-version", { versionId })}
                  onCreate={(kind) => { if (kind === "image") openShot(shot.id); else void shotVersionAction(shot, "create-version", { kind: "blank", duration: shot.duration }); }}
                  onImport={(file) => void importShotVersion(shot, file)}
                  onDraw={() => void drawShot(shot)}
                />}
              />;
            })}
          </div>
        </div>
        <div className="scene-track">
          <div className="track-label">
            <Music2 size={15} /> Audio
          </div>
          <div className="audio-clip-track">
            {audioLayers.length ? (
              audioLayers.map(({ layer, shot }) => (
                <span
                  key={layer.id}
                  style={{
                    left: `${((shotOffsets[shots.findIndex((item) => item.id === shot.id)] + layer.start) / sceneDuration) * 100}%`,
                    width: `${Math.max(14, (layer.duration / sceneDuration) * 100)}%`,
                  }}
                >
                  {layer.name}
                </span>
              ))
            ) : (
              <span className="empty-audio">Audio tracks align here</span>
            )}
          </div>
        </div>
      </section>
        </div>
      </div>
      <section className="scene-shot-list">
        <div className="section-heading hierarchy-section-title">
          <div>
            <h2>Shots</h2>
            <p>Ordered compositions inside this scene.</p>
          </div>
        </div>
        {shots.map((shot, index) => (
          <div
            className="shot-list-row"
            key={shot.id}
            onClick={() => setActiveShotId(shot.id)}
            onDoubleClick={() => openShot(shot.id)}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            <div>
              <strong>{shot.title}</strong>
              <p>{shot.description}</p>
            </div>
            <small>
              {shot.camera} · {shot.duration.toFixed(1)}s
            </small>
            <EntityActions
              onEdit={() => setDialog({ kind: "shot", shot })}
              onDelete={() => void removeShot(shot)}
              onMoveUp={index ? () => void moveShot(shot, -1) : undefined}
              onMoveDown={
                index < shots.length - 1
                  ? () => void moveShot(shot, 1)
                  : undefined
              }
            />
            <button className="open-entity" onClick={() => openShot(shot.id)}>
              Open
            </button>
          </div>
        ))}
        {!shots.length && (
          <div className="empty-timeline">
            <p>
              No shots yet. Add one manually or let Ollama design the shot
              sequence.
            </p>
          </div>
        )}
      </section>
      {dialog && (
        <EntityDialog
          title={
            dialog.kind === "scene"
              ? "Edit scene"
              : dialog.shot
                ? "Edit shot"
                : "Create shot"
          }
          submitLabel={
            dialog.shot || dialog.kind === "scene"
              ? "Save changes"
              : "Create shot"
          }
          duration
          initial={
            dialog.kind === "scene"
              ? {
                  title: scene.title,
                  description: scene.description,
                  duration: Number(detail.duration || sceneDuration),
                }
              : dialog.shot
                ? {
                    title: dialog.shot.title,
                    description: dialog.shot.description,
                    duration: dialog.shot.duration,
                  }
                : {
                    title: "New shot",
                    description:
                      "Describe the single visual beat covered by this shot.",
                    duration: 4,
                  }
          }
          onClose={() => setDialog(null)}
          onSubmit={saveDialog}
        />
      )}
      {viewingScript ? <TextViewer title={`${scene.title} script`} text={String(detail.scriptExcerpt || scene.description)} onClose={() => setViewingScript(false)} /> : null}
    </main>
  );
}

const supportedLayerTypes = [
  "keyframe",
  "ai_keyframe",
  "image",
  "text",
  "ai_image",
  "ai_video",
  "audio",
] as const;

export function ShotEditorWorkspace({
  data,
  shotId,
  setScreen,
  selectScene,
  initialDrawingFrameId,
  onDrawingClosed,
  onRefresh,
}: {
  data: StudioData;
  shotId: string;
  setScreen: Navigate;
  selectScene: (id: string) => void;
  initialDrawingFrameId?: string;
  onDrawingClosed?: () => void;
  onRefresh: Refresh;
}) {
  const shot = data.shots.find((item) => item.id === shotId) || data.shots[0];
  const scene = data.scenes.find((item) => item.id === shot?.storyboardId);
  const [generating, setGenerating] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [imageModel, setImageModel] = useState<"flux-1-schnell" | "sdxl-1.0" | "stable-diffusion-1.5">(
    ["flux-1-schnell", "sdxl-1.0", "stable-diffusion-1.5"].includes(data.continuity.imageModel)
      ? data.continuity.imageModel as "flux-1-schnell" | "sdxl-1.0" | "stable-diffusion-1.5"
      : "flux-1-schnell",
  );
  const [notice, setNotice] = useState("");
  const [includeScene, setIncludeScene] = useState(true);
  const [includeCharacters, setIncludeCharacters] = useState(true);
  const [includeAppearance, setIncludeAppearance] = useState(true);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState("");
  const [selectedLayerId, setSelectedLayerId] = useState("");
  const [playhead, setPlayhead] = useState(0);
  const [drawingFrame, setDrawingFrame] = useState<ShotKeyframe | null>(() =>
    initialDrawingFrameId
      ? data.shotKeyframes.find((frame) => frame.id === initialDrawingFrameId && frame.shotId === shot?.id) || null
      : null,
  );
  const [viewingScript, setViewingScript] = useState<null | { title: string; text: string }>(null);
  const [newLayerType, setNewLayerType] =
    useState<(typeof supportedLayerTypes)[number]>("text");
  const [dialog, setDialog] = useState<{
    kind: "shot" | "keyframe";
    frame?: ShotKeyframe;
  } | null>(null);
  const shotFrames = useMemo(
    () =>
      data.shotKeyframes
        .filter((frame) => frame.shotId === shot?.id)
        .sort((a, b) => a.time - b.time),
    [data.shotKeyframes, shot?.id],
  );
  const shotLayers = useMemo(
    () =>
      data.layers
        .filter((layer) => layer.shotId === shot?.id)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [data.layers, shot?.id],
  );
  const selectedFrame =
    shotFrames.find((frame) => frame.id === selectedKeyframeId) ||
    shotFrames[0];
  const selectedLayer =
    shotLayers.find((layer) => layer.id === selectedLayerId) || shotLayers[0];
  const shotVersions = data.entityVersions.filter((version) => version.entityType === "shot" && version.entityId === shot?.id);
  const frameVersions = data.entityVersions.filter((version) => version.entityType === "keyframe" && version.entityId === selectedFrame?.id);
  if (!shot || !scene)
    return (
      <main className="hierarchy-page hierarchy-empty">
        <h1>No shot selected</h1>
        <button
          className="button primary"
          onClick={() => setScreen("overview")}
        >
          Back to project
        </button>
      </main>
    );
  const currentShot = shot;
  const currentScene = scene;
  const sceneDetail = settings(currentScene.settings);
  const characterContext = data.characters
    .map(
      (character) =>
        `${character.name} (${character.role}): ${character.description}; traits/appearance tags: ${character.tags}`,
    )
    .join("\n");
  const shotThumbnails = shotTimelineThumbnails(data, currentShot.id);
  const selectedFrameThumbnail = selectedFrame ? shotThumbnails.find((item) => item.keyframeId === selectedFrame.id) : undefined;
  const previewItems = shotPreviewItems(data, currentScene, currentShot, 0, 0).map((item) => ({
    ...item,
    eyebrow: item.selectionId === currentShot.id ? "Shot timeline" : item.eyebrow?.replace(/^Scene 1 · Shot 1 · /, ""),
  }));
  function drawingSetupFor(frame: ShotKeyframe) {
    const drawingVersions = data.entityVersions
      .filter((version) => version.entityType === "keyframe" && version.kind === "drawing")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const frameVersion = drawingVersions.filter((version) => version.entityId === frame.id).at(-1);
    const frameMetadata = drawingVersionMetadata(frameVersion?.annotations || "");
    const groupId = frameMetadata.animaticGroupId;
    if (!groupId) return {
      groupId: undefined,
      background: undefined,
      frames: [{ keyframeId: frame.id, dataUrl: frameVersion?.source, duration: frame.duration, note: frameMetadata.note || "" }],
    };
    const backgroundLayer = data.layers.find((layer) => {
      const payload = layerPayload(layer);
      return layer.shotId === frame.shotId && layer.type === "drawing" && payload.role === "background" && payload.animaticGroupId === groupId;
    });
    const latestByIndex = new Map<number, (typeof drawingVersions)[number]>();
    for (const version of drawingVersions) {
      const metadata = drawingVersionMetadata(version.annotations);
      if (metadata.animaticGroupId === groupId) latestByIndex.set(metadata.frameIndex || 0, version);
    }
    return {
      groupId,
      background: backgroundLayer ? layerPayload(backgroundLayer).source : undefined,
      frames: [...latestByIndex.entries()].sort(([a], [b]) => a - b).map(([, version]) => {
        const metadata = drawingVersionMetadata(version.annotations);
        const keyframe = data.shotKeyframes.find((item) => item.id === version.entityId);
        return { keyframeId: version.entityId, dataUrl: version.source, duration: keyframe?.duration || version.duration, note: metadata.note || "" };
      }),
    };
  }
  const activeDrawingSetup = drawingFrame ? drawingSetupFor(drawingFrame) : null;
  async function generateKeyframes() {
    setGenerating(true);
    setNotice("");
    const response = await fetch("/api/ai/keyframes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        shotId: currentShot.id,
        projectTitle: data.activeProject.title,
        ratio: data.activeProject.ratio,
        sceneTitle: currentScene.title,
        sceneContext: String(
          sceneDetail.scriptExcerpt || currentScene.description,
        ),
        shotTitle: currentShot.title,
        shotDescription: currentShot.description,
        shotDuration: currentShot.duration,
        characters: characterContext,
        includeScene,
        includeCharacters,
        includeAppearance,
      }),
    });
    const body = await response.json();
    setGenerating(false);
    if (!response.ok) {
      setNotice(body.error || "Unable to create keyframes.");
      return;
    }
    setNotice(
      `${body.keyframeCount} progressive textual keyframes created with ${body.model}.`,
    );
    await onRefresh();
  }
  async function openSketchAnimatic() {
    if (selectedFrame) {
      setDrawingFrame(selectedFrame);
      return;
    }
    const created = await mutate("POST", {
      kind: "keyframe",
      parentId: currentShot.id,
      values: {
        title: `${currentShot.title} · Sketch frame 1`,
        description: currentShot.description || "First hand-drawn animatic frame.",
        duration: Math.max(.25, currentShot.duration),
        time: 0,
        prompt: String(settings(currentShot.settings).visualPrompt || currentShot.description || "Hand-drawn animatic frame"),
      },
    }) as ShotKeyframe;
    setDrawingFrame(created);
    setSelectedKeyframeId(created.id);
    await onRefresh();
  }
  async function saveDialog(values: EntityValues) {
    if (dialog?.kind === "shot")
      await mutate("PATCH", { kind: "shot", id: currentShot.id, values });
    else if (dialog?.frame)
      await mutate("PATCH", {
        kind: "keyframe",
        id: dialog.frame.id,
        values: { ...values, prompt: values.description },
      });
    else
      await mutate("POST", {
        kind: "keyframe",
        parentId: currentShot.id,
        values: { ...values, prompt: values.description },
      });
    await onRefresh();
  }
  async function removeShot() {
    if (!confirmDelete(`shot “${currentShot.title}”`)) return;
    await mutate("DELETE", { kind: "shot", id: currentShot.id });
    await onRefresh();
    selectScene(currentScene.id);
    setScreen("scene");
  }
  async function removeFrame(frame: ShotKeyframe) {
    if (!confirmDelete(`keyframe “${frame.title}”`)) return;
    await mutate("DELETE", { kind: "keyframe", id: frame.id });
    setSelectedKeyframeId("");
    await onRefresh();
  }
  async function duplicateFrame(frame: ShotKeyframe) {
    await mutate("POST", {
      kind: "keyframe",
      parentId: currentShot.id,
      values: {
        title: `${frame.title} copy`,
        description: frame.description,
        duration: frame.duration,
        time: Math.min(currentShot.duration, frame.time + 0.25),
        prompt: frame.prompt,
      },
    });
    await onRefresh();
  }
  async function copyAllKeyframes() {
    const combined = [
      `PROJECT: ${data.activeProject.title}`,
      `FORMAT: ${data.activeProject.ratio} · ${data.activeProject.fps} fps`,
      `SCENE: ${currentScene.title}\n${String(sceneDetail.scriptExcerpt || currentScene.description)}`,
      `SHOT: ${currentShot.title}\n${currentShot.description}`,
      includeCharacters && characterContext ? `CHARACTER CONTINUITY:\n${characterContext}` : "",
      includeAppearance ? "CONTINUITY RULE: Preserve character face, wardrobe, scale, environment, lighting direction, and screen geography across every frame." : "",
      ...shotFrames.map((frame, index) => `KEYFRAME ${index + 1} · ${frame.time.toFixed(2)}s · ${frame.title}\n${frame.description}\nPROMPT: ${frame.prompt}`),
    ].filter(Boolean).join("\n\n---\n\n");
    await navigator.clipboard.writeText(combined);
    setNotice(`${shotFrames.length} keyframes copied as one complete prompt.`);
  }
  async function createVersion(entityType: "shot" | "keyframe", entityId: string, options: { label?: string; provider?: string; model?: string; kind?: VersionKind; source?: string; duration?: number; annotations?: string } = {}, refreshAfter = true) {
    const response = await fetch("/api/editor/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create-version", entityType, entityId, ...options }),
    });
    const body = await response.json();
    setNotice(response.ok ? `${body.label} saved and selected.` : body.error || "Unable to create a version.");
    if (response.ok && refreshAfter) await onRefresh();
    return response.ok ? body as StudioData["entityVersions"][number] : null;
  }
  async function activateVersion(versionId: string, entityType: "shot" | "keyframe", entityId: string) {
    const response = await fetch("/api/editor/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "activate-version", versionId, entityType, entityId }),
    });
    const body = await response.json();
    setNotice(response.ok ? "Version switched. Parent previews now use it." : body.error || "Unable to switch version.");
    if (response.ok) await onRefresh();
  }
  async function changeVersion(action: "rename-version" | "duplicate-version" | "delete-version", versionId: string, entityType: "shot" | "keyframe", entityId: string, label?: string) {
    if (action === "delete-version" && !window.confirm("Delete this version? Other iterations remain available.")) return;
    const response = await fetch("/api/editor/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, versionId, entityType, entityId, ...(label ? { label } : {}) }),
    });
    const body = await response.json();
    setNotice(response.ok ? `${action.replace("-version", "").replace("duplicate", "Version duplicated").replace("rename", "Version renamed").replace("delete", "Version deleted")}.` : body.error || "Unable to update the version.");
    if (response.ok) await onRefresh();
  }
  async function ensureOriginalVersion(frame: ShotKeyframe) {
    const existing = data.entityVersions.some((version) => version.entityType === "keyframe" && version.entityId === frame.id);
    if (!existing) await createVersion("keyframe", frame.id, { label: "v1.0 Original script", kind: "script", duration: frame.duration }, false);
  }
  async function splitLayer(layer: Layer) {
    const response = await fetch("/api/editor/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "split-layer", layerId: layer.id, playhead }),
    });
    const body = await response.json();
    setNotice(response.ok ? `Layer split at ${playhead.toFixed(2)}s.` : body.error || "Move the playhead inside the selected layer first.");
    if (response.ok) await onRefresh();
  }
  async function generateSound() {
    setGenerating(true);
    const response = await fetch("/api/ai/sound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, shotId: currentShot.id, script: String(settings(currentShot.settings).scriptExcerpt || currentShot.description), duration: currentShot.duration }),
    });
    const body = await response.json();
    setGenerating(false);
    setNotice(response.ok ? "A local narration track was generated and added to the timeline." : body.error || "Unable to generate sound.");
    if (response.ok) await onRefresh();
  }
  async function generateKeyframeImage(frame: ShotKeyframe) {
    setGeneratingImage(true);
    setNotice("");
    await ensureOriginalVersion(frame);
    const response = await fetch("/api/ai/images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        shotId: currentShot.id,
        keyframeId: frame.id,
        prompt: frame.prompt || frame.description,
        ratio: data.activeProject.ratio,
        model: imageModel,
        start: frame.time,
        duration: Math.max(.25, frame.duration),
      }),
    });
    const body = await response.json();
    setGeneratingImage(false);
    setNotice(response.ok ? `${frame.title} rendered with ${body.model} and added as a timed AI-image layer.` : body.error || "Unable to generate the keyframe image.");
    if (response.ok) {
      await createVersion("keyframe", frame.id, { kind: "image", provider: String(body.provider || "pixazo"), model: String(body.model || imageModel), source: String(body.asset?.previewUrl || ""), duration: frame.duration }, false);
      setSelectedLayerId(String(body.layer?.id || ""));
      await onRefresh();
    }
  }
  async function importFrameVersion(
    frame: ShotKeyframe,
    file: File,
    kind: "import" | "drawing" = "import",
    refreshAfter = true,
    drawingMetadata?: DrawingVersionMetadata,
  ) {
    setGeneratingImage(true);
    setNotice("");
    await ensureOriginalVersion(frame);
    const form = new FormData();
    form.append("projectId", data.activeProject.id);
    form.append("media", file);
    const response = await fetch("/api/media", { method: "POST", body: form });
    const asset = await response.json();
    if (!response.ok) {
      setGeneratingImage(false);
      setNotice(asset.error || "Unable to import this version.");
      return null;
    }
    const layerType = kind === "drawing" ? "image" : file.type.startsWith("video/") ? "ai_video" : "image";
    const layer = await mutate("POST", { kind: "layer", parentId: currentShot.id, values: { name: file.name || `${frame.title} drawing`, type: layerType, start: frame.time, duration: frame.duration, payload: { source: asset.previewUrl, mediaId: asset.id, keyframeId: frame.id, provider: kind, ...(drawingMetadata ? { linkedSketch: drawingMetadata } : {}) } } });
    const version = await createVersion("keyframe", frame.id, {
      kind,
      provider: kind === "drawing" ? "hand-drawn" : "import",
      model: file.type,
      source: asset.previewUrl,
      duration: frame.duration,
      annotations: drawingMetadata ? JSON.stringify(drawingMetadata) : undefined,
    }, false);
    setGeneratingImage(false);
    setNotice(`${kind === "drawing" ? "Hand-drawn" : "Imported"} version added and selected.`);
    if (refreshAfter) await onRefresh();
    return { asset, layer, version };
  }
  async function saveDrawingVersion(frame: ShotKeyframe, outputs: DrawingFrameOutput[], options: DrawingSaveOptions) {
    setGeneratingImage(true);
    if (options.backgroundBlob) {
      const file = new File([options.backgroundBlob], `${frame.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-shared-background.png`, { type: "image/png" });
      const form = new FormData();
      form.append("projectId", data.activeProject.id);
      form.append("media", file);
      const response = await fetch("/api/media", { method: "POST", body: form });
      const asset = await response.json();
      if (!response.ok) {
        setGeneratingImage(false);
        setNotice(asset.error || "Unable to save the shared sketch background.");
        return;
      }
      const existingBackground = data.layers.find((layer) => {
        const payload = layerPayload(layer);
        return layer.shotId === currentShot.id && layer.type === "drawing" && payload.role === "background" && payload.animaticGroupId === options.groupId;
      });
      const values = {
        name: "Sketch background",
        type: "drawing",
        start: frame.time,
        duration: Math.max(.25, outputs.reduce((total, output) => total + output.duration, 0)),
        payload: { source: asset.previewUrl, mediaId: asset.id, animaticGroupId: options.groupId, role: "background" },
      };
      if (existingBackground) await mutate("PATCH", { kind: "layer", id: existingBackground.id, values });
      else await mutate("POST", { kind: "layer", parentId: currentShot.id, values });
    }
    let cursor = frame.time;
    const saved: Array<{ target: ShotKeyframe; sourceSketchUrl: string; sourceSketchVersionId: string; note: string; index: number }> = [];
    for (const output of outputs) {
      const existingTarget = output.keyframeId ? data.shotKeyframes.find((item) => item.id === output.keyframeId && item.shotId === currentShot.id) : undefined;
      const target = existingTarget
        ? { ...existingTarget, duration: output.duration, time: Math.min(currentShot.duration, cursor) }
        : output.index === 0
          ? { ...frame, duration: output.duration, time: Math.min(currentShot.duration, cursor) }
        : await mutate("POST", {
            kind: "keyframe",
            parentId: currentShot.id,
            values: {
              title: `${frame.title} · Drawn frame ${output.index + 1}`,
              description: `Hand-drawn continuation frame ${output.index + 1} for ${frame.title}.`,
              duration: output.duration,
              time: Math.min(currentShot.duration, cursor),
              prompt: `Hand-drawn keyframe ${output.index + 1} for ${frame.description}`,
            },
          }) as ShotKeyframe;
      if (existingTarget || output.index === 0)
        await mutate("PATCH", { kind: "keyframe", id: target.id, values: { duration: output.duration, time: Math.min(currentShot.duration, cursor) } });
      const file = new File([output.blob], `${frame.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-drawing-${output.index + 1}.png`, { type: "image/png" });
      const result = await importFrameVersion(target, file, "drawing", false, {
        animaticGroupId: options.groupId,
        frameIndex: output.index,
        note: output.note,
      });
      if (result) saved.push({
        target,
        sourceSketchUrl: String(result.asset.previewUrl || ""),
        sourceSketchVersionId: String(result.version?.id || ""),
        note: output.note,
        index: output.index,
      });
      cursor += output.duration;
    }
    if (options.generateImages) {
      let generated = 0;
      for (const item of saved) {
        const prompt = [
          item.target.prompt || item.target.description,
          item.note ? `ANIMATOR NOTE: ${item.note}` : "",
          "Use the linked hand-drawn sketch as the composition, pose, camera, staging, and action guide. Replace sketch marks with the project-locked character and environment while preserving the silhouette and screen direction.",
        ].filter(Boolean).join("\n\n");
        const response = await fetch("/api/ai/images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: data.activeProject.id,
            shotId: currentShot.id,
            keyframeId: item.target.id,
            prompt,
            ratio: data.activeProject.ratio,
            model: imageModel,
            start: item.target.time,
            duration: Math.max(.25, item.target.duration),
            sourceSketchUrl: item.sourceSketchUrl,
            sourceSketchVersionId: item.sourceSketchVersionId,
            animaticGroupId: options.groupId,
          }),
        });
        if (!response.ok) {
          const body = await response.json();
          setNotice(`${generated}/${saved.length} sketch frames generated. ${body.error || "Image generation stopped."}`);
          break;
        }
        const body = await response.json();
        await createVersion("keyframe", item.target.id, {
          kind: "image",
          provider: String(body.provider || "pixazo"),
          model: String(body.model || imageModel),
          source: String(body.asset?.previewUrl || ""),
          duration: item.target.duration,
          annotations: JSON.stringify({
            animaticGroupId: options.groupId,
            frameIndex: item.index,
            note: item.note,
            sourceSketchUrl: item.sourceSketchUrl,
            sourceSketchVersionId: item.sourceSketchVersionId,
          }),
        }, false);
        generated += 1;
      }
      setNotice(`${generated} of ${saved.length} linked sketch frames generated with project continuity.`);
    } else {
      setNotice(`${outputs.length} hand-drawn frame${outputs.length === 1 ? "" : "s"} saved as a linked timed animatic.`);
    }
    setGeneratingImage(false);
    await onRefresh();
    setDrawingFrame(null);
    onDrawingClosed?.();
  }
  async function createBlankVersion(frame: ShotKeyframe) {
    await ensureOriginalVersion(frame);
    await createVersion("keyframe", frame.id, { kind: "blank", duration: frame.duration });
  }
  async function setSelectedFrameAsProjectThumbnail() {
    if (!selectedFrameThumbnail) return;
    const response = await fetch("/api/thumbnails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, mediaAssetId: selectedFrameThumbnail.mediaAssetId, keyframeId: selectedFrameThumbnail.keyframeId, mode: "manual" }),
    });
    setNotice(response.ok ? `${selectedFrameThumbnail.title} is now the project thumbnail.` : "Unable to set the project thumbnail.");
    if (response.ok) await onRefresh();
  }
  async function generateAllKeyframeImages() {
    const generatedFrameIds = new Set(shotLayers.filter((layer) => layer.type === "ai_image").map((layer) => {
      try { return String((JSON.parse(layer.payload || "{}") as { keyframeId?: string }).keyframeId || ""); }
      catch { return ""; }
    }));
    const pending = shotFrames.filter((frame) => !generatedFrameIds.has(frame.id));
    if (!pending.length) {
      setNotice("Every keyframe already has an image. Use the individual button to regenerate a selected frame.");
      return;
    }
    setGeneratingImage(true);
    setNotice(`Generating ${pending.length} continuity-locked images…`);
    let completed = 0;
    let firstSource = "";
    for (const frame of pending) {
      await ensureOriginalVersion(frame);
      const response = await fetch("/api/ai/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: data.activeProject.id, shotId: currentShot.id, keyframeId: frame.id, prompt: frame.prompt || frame.description, ratio: data.activeProject.ratio, model: imageModel, start: frame.time, duration: Math.max(.25, frame.duration) }),
      });
      if (!response.ok) {
        const body = await response.json();
        setGeneratingImage(false);
        setNotice(`${completed}/${pending.length} images created. ${body.error || `Generation stopped at ${frame.title}.`}`);
        if (completed) await onRefresh();
        return;
      }
      const body = await response.json();
      const source = String(body.asset?.previewUrl || "");
      firstSource ||= source;
      await createVersion("keyframe", frame.id, { kind: "image", provider: String(body.provider || "pixazo"), model: String(body.model || imageModel), source, duration: frame.duration }, false);
      completed += 1;
    }
    await createVersion("shot", currentShot.id, { kind: "animatic", provider: "pixazo", model: imageModel, source: firstSource, duration: currentShot.duration }, false);
    setGeneratingImage(false);
    setNotice(`${completed} keyframe images created as one timed media group with project continuity locked.`);
    await onRefresh();
  }
  async function patchLayer(layer: Layer, values: Record<string, unknown>) {
    await mutate("PATCH", { kind: "layer", id: layer.id, values });
    await onRefresh();
  }
  async function moveLayer(layer: Layer, direction: -1 | 1) {
    const current = shotLayers.findIndex((item) => item.id === layer.id);
    const neighbor = shotLayers[current + direction];
    if (!neighbor) return;
    await Promise.all([
      mutate("PATCH", {
        kind: "layer",
        id: layer.id,
        values: { orderIndex: neighbor.orderIndex },
      }),
      mutate("PATCH", {
        kind: "layer",
        id: neighbor.id,
        values: { orderIndex: layer.orderIndex },
      }),
    ]);
    await onRefresh();
  }
  async function addLayer() {
    const label = newLayerType
      .split("_")
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(" ");
    await mutate("POST", {
      kind: "layer",
      parentId: currentShot.id,
      values: {
        name: label,
        type: newLayerType,
        start: 0,
        duration: currentShot.duration,
      },
    });
    await onRefresh();
  }
  async function removeLayer(layer: Layer) {
    if (!confirmDelete(`layer “${layer.name}”`)) return;
    await mutate("DELETE", { kind: "layer", id: layer.id });
    setSelectedLayerId("");
    await onRefresh();
  }
  async function duplicateLayer(layer: Layer) {
    await mutate("POST", {
      kind: "layer",
      parentId: currentShot.id,
      values: {
        name: `${layer.name} copy`,
        type: supportedLayerTypes.includes(
          layer.type as (typeof supportedLayerTypes)[number],
        )
          ? layer.type
          : "text",
        start: layer.start,
        duration: layer.duration,
      },
    });
    await onRefresh();
  }
  async function patchFrame(frame: ShotKeyframe, values: { start: number; duration: number }) {
    await mutate("PATCH", { kind: "keyframe", id: frame.id, values: { time: values.start, duration: values.duration } });
    await onRefresh();
  }
  async function addLayerFromMedia(media: TimelineMedia, start: number) {
    const items = media.type === "group" && media.groupItems?.length
      ? media.groupItems.map((item) => ({ name: item.name, type: "ai_image", start: Math.min(currentShot.duration - .25, start + item.start), duration: Math.max(.25, Math.min(item.duration, currentShot.duration - start - item.start)), payload: { source: item.previewUrl, mediaId: item.mediaAssetId, mediaGroupId: media.id, keyframeId: item.keyframeId } }))
      : [{ name: media.name, type: media.type, start, duration: Math.max(.25, Math.min(media.duration, currentShot.duration - start || currentShot.duration)), payload: { source: media.source, mediaId: media.id } }];
    await Promise.all(items.map((values) => mutate("POST", { kind: "layer", parentId: currentShot.id, values })));
    setNotice(`${media.name} added to the timeline at ${start.toFixed(1)}s.`);
    await onRefresh();
  }
  function dropMedia(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    const media = readTimelineMedia(event);
    if (!media) return;
    const track = event.currentTarget.querySelector("[data-media-drop-track]") || event.currentTarget;
    const rect = track.getBoundingClientRect();
    const start = Number((Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width))) * currentShot.duration).toFixed(2));
    void addLayerFromMedia(media, Math.min(start, Math.max(0, currentShot.duration - .25)));
  }
  return (
    <main className="hierarchy-page shot-editor-page">
      <header className="hierarchy-heading">
        <div>
          <button
            className="back-button"
            onClick={() => {
              selectScene(scene.id);
              setScreen("scene");
            }}
          >
            <ArrowLeft size={15} /> Scene
          </button>
          <p className="hierarchy-crumb">
            Projects / {data.activeProject.title} / {scene.title} / {shot.title}
          </p>
          <h1>
            {shot.title} <em>Shot</em>
          </h1>
          <span>
            {shot.duration.toFixed(1)} sec · {shot.camera} · {shot.movement} ·{" "}
            {shot.lens}
          </span>
        </div>
        <div className="heading-actions">
          <ProductionActions
            onViewScript={() => setViewingScript({ title: `${shot.title} script`, text: String(settings(shot.settings).scriptExcerpt || shot.description) })}
            prompt={String(settings(shot.settings).visualPrompt || shot.description)}
            downloadHref={`/api/export/shot/${shot.id}`}
            onCopied={() => setNotice("Shot prompt copied.")}
          />
          <button className="button secondary" onClick={() => void createVersion("shot", shot.id)}><Copy size={14} /> New version</button>
          <button
            className="button secondary"
            onClick={() => setDialog({ kind: "shot" })}
          >
            <Pencil size={15} /> Edit
          </button>
          <button className="button ghost-danger" onClick={removeShot}>
            <Trash2 size={15} /> Delete
          </button>
          <button
            className="button secondary"
            onClick={() => setDialog({ kind: "keyframe" })}
          >
            <Plus size={15} /> New keyframe
          </button>
          <button
            className="button primary"
            onClick={generateKeyframes}
            disabled={generating}
          >
            {generating ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <WandSparkles size={16} />
            )}{" "}
            {generating
              ? "Creating keyframes…"
              : shotFrames.length
                ? "Regenerate keyframes"
                : "Create keyframes"}
          </button>
        </div>
      </header>
      {notice && <p className="ai-feedback">{notice}</p>}
      <div className="shot-editor-layout">
      <div className="shot-editor-grid">
        <section>
          <TextPreviewPlayer
            items={previewItems}
            label="Shot"
            ratio={data.activeProject.ratio}
            fps={data.activeProject.fps}
            onActiveChange={setSelectedKeyframeId}
            seekTime={playhead}
            onTimeChange={setPlayhead}
          />
          <section className="shot-timeline-card">
            <div className="timeline-header">
              <div>
                <h2>Shot timeline</h2>
                <p>Keyframes and synchronized layers share one time ruler.</p>
              </div>
              <div className="timeline-header-actions">
                <button className="small-button" onClick={() => void openSketchAnimatic()}><Pencil size={13} /> Sketch animatic</button>
                <button className="small-button" onClick={generateSound}><Music2 size={13} /> Generate sound</button>
                <button className="small-button" onClick={() => selectedLayer ? void splitLayer(selectedLayer) : undefined} disabled={!selectedLayer}><Scissors size={13} /> Split at {playhead.toFixed(1)}s</button>
                <span>{shot.duration.toFixed(1)} sec</span>
              </div>
            </div>
            <div className="scene-ruler">
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index}>
                  {((shot.duration * index) / 5).toFixed(1)}s
                </span>
              ))}
            </div>
            <div className="hierarchy-playhead"><TimelineScrubber label="Shot timeline playhead" value={Math.min(playhead, shot.duration)} max={shot.duration} marks={shotFrames.map((frame) => frame.time)} onChange={setPlayhead} /></div>
            <div className="shot-layer-row keyframe-row">
              <div className="track-label">
                <Layers3 size={15} /> <span>Keyframes</span>
                <button title="Copy all keyframes as one prompt" onClick={() => void copyAllKeyframes()} disabled={!shotFrames.length}><Clipboard size={13} /></button>
              </div>
              <div className="keyframe-track" data-timeline-track>
                {shotFrames.map((frame) => {
                  const versions = data.entityVersions.filter((version) => version.entityType === "keyframe" && version.entityId === frame.id);
                  const activeVersion = versions.find((version) => version.isActive);
                  const thumbnails = activeVersion
                    ? activeVersion.source ? [{ src: activeVersion.source, title: activeVersion.label }] : []
                    : shotThumbnails.filter((item) => item.keyframeId === frame.id);
                  return <TimelineClip
                    key={frame.id}
                    start={frame.time}
                    duration={frame.duration}
                    total={shot.duration}
                    label={frame.title}
                    detail={`${frame.time.toFixed(1)}s`}
                    selected={selectedFrame?.id === frame.id}
                    onSelect={() => setSelectedKeyframeId(frame.id)}
                    onChange={(values) => patchFrame(frame, values)}
                    thumbnails={thumbnails}
                    actions={<TimelineVersionMenu
                      versions={versions}
                      activeLabel={frame.title}
                      onActivate={(versionId) => void activateVersion(versionId, "keyframe", frame.id)}
                      onRename={(versionId, label) => void changeVersion("rename-version", versionId, "keyframe", frame.id, label)}
                      onDuplicate={(versionId) => void changeVersion("duplicate-version", versionId, "keyframe", frame.id)}
                      onDelete={(versionId) => void changeVersion("delete-version", versionId, "keyframe", frame.id)}
                      onCreate={(kind) => { if (kind === "image") void generateKeyframeImage(frame); else if (kind === "blank") void createBlankVersion(frame); }}
                      onImport={(file) => void importFrameVersion(frame, file)}
                      onDraw={() => setDrawingFrame(frame)}
                      models={["flux-1-schnell", "sdxl-1.0", "stable-diffusion-1.5"]}
                      selectedModel={imageModel}
                      onModelChange={(model) => setImageModel(model as typeof imageModel)}
                    />}
                  />;
                })}
              </div>
            </div>
            {shotLayers.map((layer) => (
              <div
                className={`shot-layer-row ${selectedLayer?.id === layer.id ? "selected" : ""}`}
                key={layer.id}
                onClick={() => setSelectedLayerId(layer.id)}
              >
                <div className="track-label">
                  <span
                    className="layer-color"
                    style={{ background: layer.color }}
                  />{" "}
                  <span>{layer.name}</span>
                  {layerPayload(layer).generationState === "outdated" ? <small className="outdated-badge" title="Project continuity changed after this was generated">Update</small> : null}
                  <button title={layer.hidden ? "Show layer" : "Hide layer"} onClick={(event) => { event.stopPropagation(); void patchLayer(layer, { hidden: layer.hidden ? 0 : 1 }); }}>{layer.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
                </div>
                <div className="layer-track" data-timeline-track onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }} onDrop={dropMedia}>
                  <TimelineClip
                    start={layer.start}
                    duration={layer.duration}
                    total={shot.duration}
                    label={layer.type.replace("_", " ")}
                    detail={layer.name}
                    color={layer.color}
                    selected={selectedLayer?.id === layer.id}
                    className={layer.hidden ? "hidden-layer" : ""}
                    onSelect={() => setSelectedLayerId(layer.id)}
                    onChange={(values) => patchLayer(layer, values)}
                  />
                </div>
              </div>
            ))}
            <div className="shot-layer-row media-drop-row" onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }} onDrop={dropMedia}>
              <div className="track-label"><Plus size={14} /> Drop media</div>
              <div className="layer-track" data-media-drop-track><span>Drag an image, video, or audio item here to create a timed layer</span></div>
            </div>
          </section>
        </section>
        <aside className="shot-inspector">
          <h2>AI keyframe context</h2>
          <p>Choose what every standalone image prompt repeats.</p>
          <label>
            <input
              type="checkbox"
              checked={includeScene}
              onChange={(event) => setIncludeScene(event.target.checked)}
            />{" "}
            Scene and story context
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeCharacters}
              onChange={(event) => setIncludeCharacters(event.target.checked)}
            />{" "}
            Characters involved
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeAppearance}
              onChange={(event) => setIncludeAppearance(event.target.checked)}
            />{" "}
            Character appearance continuity
          </label>
          <button
            className="button primary wide"
            onClick={generateKeyframes}
            disabled={generating}
          >
            <Sparkles size={15} /> Generate progressive keyframes
          </button>
          <div className="version-control">
            <strong>Shot versions</strong>
            <button onClick={() => void createVersion("shot", shot.id)}><Plus size={13} /> Save current</button>
            {shotVersions.length ? (
              <select value={shotVersions.find((version) => version.isActive)?.id || ""} onChange={(event) => void activateVersion(event.target.value, "shot", shot.id)}>
                <option value="" disabled>Choose version</option>
                {shotVersions.map((version) => <option value={version.id} key={version.id}>{version.label}{version.isActive ? " · active" : ""}</option>)}
              </select>
            ) : <label className="default-version-selection"><input type="radio" checked readOnly /> Current version · selected by default</label>}
          </div>
          {selectedFrame && (
            <div className="prompt-card">
              <strong>{selectedFrame.title}</strong>
              <p>{selectedFrame.description}</p>
              <button
                onClick={() =>
                  void navigator.clipboard.writeText(selectedFrame.prompt)
                }
              >
                <Clipboard size={14} /> Copy visual prompt
              </button>
              <div className="keyframe-image-generator">
                <label>
                  Image model
                  <select value={imageModel} disabled={data.continuity.locks.model !== false} onChange={(event) => setImageModel(event.target.value as typeof imageModel)}>
                    <option value="flux-1-schnell">Flux Schnell · free preview</option>
                    <option value="sdxl-1.0">SDXL 1.0 · free preview</option>
                    <option value="stable-diffusion-1.5">Stable Diffusion 1.5 · free preview</option>
                  </select>
                  {data.continuity.locks.model !== false ? <small>Locked project-wide in Settings: {data.continuity.imageModel}</small> : null}
                </label>
                <button className="button primary wide" onClick={() => void generateKeyframeImage(selectedFrame)} disabled={generatingImage}>
                  {generatingImage ? <LoaderCircle className="spin" size={14} /> : <Sparkles size={14} />}
                  {generatingImage ? "Generating image…" : "Generate keyframe image"}
                </button>
                <button className="button secondary wide" onClick={() => void generateAllKeyframeImages()} disabled={generatingImage || !shotFrames.length}>
                  <Sparkles size={14} /> Generate missing keyframe images
                </button>
                <small>Requires a Pixazo API key in Settings. The image is saved locally and appears in parent previews.</small>
              </div>
              <div className="prompt-actions">
                <button onClick={() => setViewingScript({ title: `${selectedFrame.title} script`, text: selectedFrame.description })}><FileText size={13} /> View script</button>
                <a href={`/api/export/keyframe/${selectedFrame.id}`}><Download size={13} /> MP4</a>
                <button
                  onClick={() =>
                    setDialog({ kind: "keyframe", frame: selectedFrame })
                  }
                >
                  <Pencil size={13} /> Edit
                </button>
                <button onClick={() => void duplicateFrame(selectedFrame)}>
                  <Copy size={13} /> Duplicate
                </button>
                <button onClick={() => void createVersion("keyframe", selectedFrame.id)}><Plus size={13} /> Version</button>
                {selectedFrameThumbnail ? <button onClick={() => void setSelectedFrameAsProjectThumbnail()}><Star size={13} /> Project thumbnail</button> : null}
                <button
                  className="danger"
                  onClick={() => void removeFrame(selectedFrame)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
              {frameVersions.length ? (
                <select className="version-select" value={frameVersions.find((version) => version.isActive)?.id || ""} onChange={(event) => void activateVersion(event.target.value, "keyframe", selectedFrame.id)}>
                  <option value="" disabled>Switch keyframe version</option>
                  {frameVersions.map((version) => <option value={version.id} key={version.id}>{version.label}{version.isActive ? " · active" : ""}</option>)}
                </select>
              ) : null}
            </div>
          )}
          <hr />
          <h2>Layers</h2>
          <div className="add-layer">
            <select
              value={newLayerType}
              onChange={(event) =>
                setNewLayerType(event.target.value as typeof newLayerType)
              }
            >
              {supportedLayerTypes.map((type) => (
                <option value={type} key={type}>
                  {type.replace("_", " ")}
                </option>
              ))}
            </select>
            <button onClick={addLayer}>
              <Plus size={15} /> Add
            </button>
          </div>
          {selectedLayer ? (
            <LayerControls
              key={selectedLayer.id}
              layer={selectedLayer}
              shotDuration={shot.duration}
              onPatch={patchLayer}
              onMove={moveLayer}
              onDelete={removeLayer}
              onDuplicate={duplicateLayer}
            />
          ) : (
            <p className="empty-copy">
              Add or select a layer to edit its timing.
            </p>
          )}
        </aside>
      </div>
      </div>
      {dialog && (
        <EntityDialog
          title={
            dialog.kind === "shot"
              ? "Edit shot"
              : dialog.frame
                ? "Edit keyframe"
                : "Create keyframe"
          }
          submitLabel={
            dialog.frame || dialog.kind === "shot"
              ? "Save changes"
              : "Create keyframe"
          }
          duration
          initial={
            dialog.kind === "shot"
              ? {
                  title: shot.title,
                  description: shot.description,
                  duration: shot.duration,
                }
              : dialog.frame
                ? {
                    title: dialog.frame.title,
                    description: dialog.frame.description,
                    duration: dialog.frame.duration,
                  }
                : {
                    title: "New keyframe",
                    description:
                      "Describe the exact pose, action, composition, and change at this moment.",
                    duration: Math.max(0.5, shot.duration / 5),
                  }
          }
          onClose={() => setDialog(null)}
          onSubmit={saveDialog}
        />
      )}
      {drawingFrame ? <DrawingDialog
        title={drawingFrame.title}
        ratio={data.activeProject.ratio}
        initialDuration={drawingFrame.duration}
        background={activeDrawingSetup?.background}
        initialFrames={activeDrawingSetup?.frames}
        initialGroupId={activeDrawingSetup?.groupId}
        onClose={() => { setDrawingFrame(null); onDrawingClosed?.(); }}
        onSave={(frames, options) => saveDrawingVersion(drawingFrame, frames, options)}
      /> : null}
      {viewingScript ? <TextViewer title={viewingScript.title} text={viewingScript.text} onClose={() => setViewingScript(null)} /> : null}
    </main>
  );
}

function LayerControls({
  layer,
  shotDuration,
  onPatch,
  onMove,
  onDelete,
  onDuplicate,
}: {
  layer: Layer;
  shotDuration: number;
  onPatch: (layer: Layer, values: Record<string, unknown>) => Promise<void>;
  onMove: (layer: Layer, direction: -1 | 1) => Promise<void>;
  onDelete: (layer: Layer) => Promise<void>;
  onDuplicate: (layer: Layer) => Promise<void>;
}) {
  const [name, setName] = useState(layer.name);
  const [start, setStart] = useState(layer.start);
  const [duration, setDuration] = useState(layer.duration);
  return (
    <div className="layer-controls">
      <label>
        Name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => onPatch(layer, { name })}
        />
      </label>
      <div>
        <label>
          Start
          <input
            type="number"
            min={0}
            max={shotDuration}
            step="0.1"
            value={start}
            onChange={(event) => setStart(Number(event.target.value))}
            onBlur={() =>
              onPatch(layer, {
                start: Math.max(0, Math.min(start, shotDuration)),
              })
            }
          />
        </label>
        <label>
          Duration
          <input
            type="number"
            min={0.25}
            max={shotDuration}
            step="0.1"
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value))}
            onBlur={() =>
              onPatch(layer, {
                duration: Math.max(0.25, Math.min(duration, shotDuration)),
              })
            }
          />
        </label>
      </div>
      <div className="layer-order">
        <button onClick={() => onPatch(layer, { hidden: layer.hidden ? 0 : 1 })}>{layer.hidden ? <EyeOff size={13} /> : <Eye size={13} />} {layer.hidden ? "Show" : "Hide"}</button>
        {layer.type === "audio" ? <button onClick={() => onPatch(layer, { muted: layer.muted ? 0 : 1 })}><Music2 size={13} /> {layer.muted ? "Unmute" : "Mute"}</button> : null}
      </div>
      <div className="layer-order">
        <button onClick={() => onMove(layer, -1)}>
          <ChevronUp size={14} /> Move up
        </button>
        <button onClick={() => onMove(layer, 1)}>
          <ChevronDown size={14} /> Move down
        </button>
      </div>
      <div className="layer-order">
        <button onClick={() => onDuplicate(layer)}>
          <Copy size={13} /> Duplicate
        </button>
        <button className="danger" onClick={() => onDelete(layer)}>
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </div>
  );
}
