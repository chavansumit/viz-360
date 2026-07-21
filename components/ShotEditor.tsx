"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftToLine, ArrowRightToLine, Brush, Check, ChevronDown, Circle, Copy, Crop, Eraser, Eye,
  EyeOff, FlipHorizontal2, Image as ImageIcon, Layers3, Link, Lock, Maximize, MousePointer2,
  Music2, Pause, Pencil, Play, Redo2, RectangleHorizontal, Scissors, Sparkles,
  Trash2, Undo2, Unlock, Upload, Volume2, VolumeX, WandSparkles, ZoomIn, ZoomOut,
} from "lucide-react";
import type { Layer, Shot, StudioData } from "@/lib/types";
import type { Screen } from "./AppShell";

type DrawTool = "select" | "brush" | "pencil" | "eraser" | "line" | "rect" | "ellipse";
type Point = { x: number; y: number };
type Stroke = { id: string; tool: DrawTool; color: string; size: number; opacity: number; points: Point[] };

export function ShotEditor({ data, selectedShotId, onRefresh, setScreen }: {
  data: StudioData; selectedShotId: string; onRefresh: () => Promise<void>; setScreen: (screen: Screen) => void;
}) {
  const shot = data.shots.find((item) => item.id === selectedShotId) ?? data.shots[0];
  const layers = data.layers.filter((layer) => layer.shotId === shot.id);
  const [tab, setTab] = useState<"preview" | "script" | "characters" | "backgrounds">("preview");
  const [tool, setTool] = useState<DrawTool>("select");
  const [color, setColor] = useState("#7c6cff");
  const [size, setSize] = useState(5);
  const [opacity, setOpacity] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [playhead, setPlayhead] = useState(1.45);
  const [zoom, setZoom] = useState(1);
  const [saveState, setSaveState] = useState("All changes saved");
  const [toast, setToast] = useState("");
  const [inspectorTab, setInspectorTab] = useState<"inspector" | "variants">("inspector");
  const visualLayer = layers.find((layer) => layer.type === "visual");
  const visualSource = readLayerSource(visualLayer?.payload);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setPlayhead((value) => {
      const next = value + 0.04;
      if (next >= shot.duration) { if (loop) return 0; setPlaying(false); return shot.duration; }
      return next;
    }), 40);
    return () => clearInterval(timer);
  }, [playing, loop, shot.duration]);

  const persist = useCallback(async (kind: "shot" | "layer", id: string, values: Record<string, unknown>) => {
    setSaveState("Saving…");
    const response = await fetch("/api/editor", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id, values }) });
    setSaveState(response.ok ? "Saved just now" : "Save failed");
    if (response.ok) await onRefresh();
  }, [onRefresh, setSaveState]);

  async function generateAnimatic() {
    const response = await fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: data.activeProject.id, type: "animatic", inputSnapshot: { shotId: shot.id, selection: { playhead, layers: layers.map((l) => l.id) }, continuity: data.characters.map((c) => c.id), sourceVariant: data.variants[0]?.id } }) });
    if (response.ok) { setToast("Animatic queued with the selected shot context."); setTimeout(() => setToast(""), 3200); }
  }

  async function importKeyframe(file?: File) {
    if (!file) return;
    const form = new FormData(); form.append("keyframe", file);
    const response = await fetch(`/api/shots/${shot.id}/keyframe`, { method: "POST", body: form }); const body = await response.json();
    if (!response.ok) { setToast(body.error || "Unable to import keyframe."); return; }
    setToast("Keyframe added to the visual timeline. Generate an animatic when you are ready."); await onRefresh();
  }

  return <main className="editor-page" tabIndex={0} onPaste={(event) => { const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/")); if (file) { event.preventDefault(); void importKeyframe(file); } }}>
    <section className="editor-center">
      <div className="editor-heading"><div><p>Projects / {data.activeProject.title} / Sequence</p><h1>{shot.title} <span>Shot</span></h1><small>{data.shots.length} shots · 02:15 min · 1920×1080 · {data.activeProject.fps} fps</small></div><div><span className="save-state"><span className="status-dot green" /> {saveState}</span><button className="button primary" onClick={generateAnimatic}><WandSparkles size={16} /> Generate animatic</button></div></div>
      <div className="editor-tabs"><div>{(["preview", "script", "characters", "backgrounds"] as const).map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div><button className="button compact secondary"><Layers3 size={15} /> Canvas layout <ChevronDown size={13} /></button></div>
      {tab === "preview" && <>
        <div className="preview-stage">
          <img src={visualSource || "/media/last-explorer.png"} alt={visualSource ? "Imported storyboard keyframe" : "Storyboard preview"} />
          <DrawingCanvas active={tool !== "select"} tool={tool} color={color} size={size} opacity={opacity} payload={layers.find((l) => l.type === "drawing")?.payload} onSave={(strokes) => { const drawing = layers.find((l) => l.type === "drawing"); if (drawing) void persist("layer", drawing.id, { payload: { strokes } }); }} />
          <div className="stage-controls"><button onClick={() => setPlayhead(0)}><ArrowLeftToLine size={16} /></button><button onClick={() => setPlaying(!playing)}>{playing ? <Pause size={17} /> : <Play size={17} />}</button><button onClick={() => setPlayhead(shot.duration)}><ArrowRightToLine size={16} /></button><span>{formatTime(playhead)} / {formatTime(shot.duration)}</span><input aria-label="Preview playhead" type="range" min="0" max={shot.duration} step="0.01" value={playhead} onChange={(e) => setPlayhead(Number(e.target.value))} /><Volume2 size={16} /><button className={loop ? "selected" : ""} onClick={() => setLoop(!loop)} title="Loop selected range"><FlipHorizontal2 size={16} /></button><button title="Fullscreen"><Maximize size={16} /></button></div>
        </div>
        <div className="draw-toolbar">
          <ToolButton active={tool === "select"} label="Select (V)" onClick={() => setTool("select")}><MousePointer2 size={16} /></ToolButton>
          <ToolButton active={tool === "brush"} label="Brush (B)" onClick={() => setTool("brush")}><Brush size={16} /></ToolButton>
          <ToolButton active={tool === "pencil"} label="Pencil (P)" onClick={() => setTool("pencil")}><Pencil size={16} /></ToolButton>
          <ToolButton active={tool === "eraser"} label="Eraser (E)" onClick={() => setTool("eraser")}><Eraser size={16} /></ToolButton>
          <ToolButton active={tool === "line"} label="Line" onClick={() => setTool("line")}><span className="line-icon" /></ToolButton>
          <ToolButton active={tool === "rect"} label="Rectangle" onClick={() => setTool("rect")}><RectangleHorizontal size={16} /></ToolButton>
          <ToolButton active={tool === "ellipse"} label="Ellipse" onClick={() => setTool("ellipse")}><Circle size={16} /></ToolButton>
          <span className="toolbar-divider" />
          <label className="color-control"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /><span style={{ background: color }} /></label>
          <label className="size-control">Size <input type="range" min="1" max="24" value={size} onChange={(e) => setSize(Number(e.target.value))} /><strong>{size}</strong></label>
          <label className="size-control">Opacity <input type="range" min="0.1" max="1" step="0.1" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /><strong>{Math.round(opacity * 100)}%</strong></label>
          <span className="toolbar-spacer" /><button title="Undo"><Undo2 size={16} /></button><button title="Redo"><Redo2 size={16} /></button>
        </div>
        <Timeline layers={layers} shot={shot} playhead={playhead} setPlayhead={setPlayhead} zoom={zoom} setZoom={setZoom} onPersist={persist} />
      </>}
      {tab === "script" && <EditorScript shot={shot} />}
      {tab === "characters" && <EditorCharacters data={data} />}
      {tab === "backgrounds" && <EditorBackgrounds data={data} />}
    </section>
    <aside className="editor-inspector">
      <div className="inspector-tabs"><button className={inspectorTab === "inspector" ? "active" : ""} onClick={() => setInspectorTab("inspector")}>Inspector</button><button className={inspectorTab === "variants" ? "active" : ""} onClick={() => setInspectorTab("variants")}>Variants ({data.variants.length})</button></div>
      {inspectorTab === "inspector" ? <ShotInspector shot={shot} persist={persist} generate={generateAnimatic} onImport={importKeyframe} /> : <VariantInspector data={data} setScreen={setScreen} />}
    </aside>
    {toast && <div className="toast"><Check size={16} /> {toast}<button onClick={() => setScreen("jobs")}>View queue</button></div>}
  </main>;
}

function ToolButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: React.ReactNode }) { return <button className={active ? "active" : ""} title={label} onClick={onClick}>{children}</button>; }

function DrawingCanvas({ active, tool, color, size, opacity, payload, onSave }: { active: boolean; tool: DrawTool; color: string; size: number; opacity: number; payload?: string; onSave: (strokes: Stroke[]) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>(() => {
    try { return payload ? (JSON.parse(payload).strokes ?? []) : []; } catch { return []; }
  });
  const current = useRef<Stroke | null>(null);
  const strokesRef = useRef(strokes);

  const draw = useCallback((canvas: HTMLCanvasElement, all: Stroke[]) => {
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of all) {
      if (stroke.points.length < 1) continue;
      ctx.save(); ctx.globalAlpha = stroke.opacity; ctx.lineWidth = stroke.size; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = stroke.tool === "eraser" ? "rgba(0,0,0,1)" : stroke.color; ctx.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
      const first = stroke.points[0]; const last = stroke.points[stroke.points.length - 1];
      ctx.beginPath();
      if (stroke.tool === "rect") ctx.rect(first.x, first.y, last.x - first.x, last.y - first.y);
      else if (stroke.tool === "ellipse") ctx.ellipse((first.x + last.x) / 2, (first.y + last.y) / 2, Math.abs(last.x - first.x) / 2, Math.abs(last.y - first.y) / 2, 0, 0, Math.PI * 2);
      else if (stroke.tool === "line") { ctx.moveTo(first.x, first.y); ctx.lineTo(last.x, last.y); }
      else { ctx.moveTo(first.x, first.y); stroke.points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y)); }
      ctx.stroke(); ctx.restore();
    }
  }, []);

  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const resize = () => { const rect = canvas.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; canvas.width = rect.width * dpr; canvas.height = rect.height * dpr; const ctx = canvas.getContext("2d"); ctx?.scale(dpr, dpr); draw(canvas, strokes); };
    resize(); const observer = new ResizeObserver(resize); observer.observe(canvas); return () => observer.disconnect();
  }, [draw, strokes]);

  function point(event: React.PointerEvent<HTMLCanvasElement>) { const rect = event.currentTarget.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; }
  function down(event: React.PointerEvent<HTMLCanvasElement>) { if (!active) return; event.currentTarget.setPointerCapture(event.pointerId); current.current = { id: crypto.randomUUID(), tool, color, size, opacity, points: [point(event)] }; const next = [...strokesRef.current, current.current]; strokesRef.current = next; setStrokes(next); }
  function move(event: React.PointerEvent<HTMLCanvasElement>) { if (!current.current) return; const nextStroke = { ...current.current, points: [...current.current.points, point(event)] }; current.current = nextStroke; const next = [...strokesRef.current.slice(0, -1), nextStroke]; strokesRef.current = next; setStrokes(next); }
  function up() { if (!current.current) return; current.current = null; onSave(strokesRef.current); }
  return <canvas ref={ref} className={`drawing-canvas ${active ? "active" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drawing layer canvas" />;
}

function Timeline({ layers, shot, playhead, setPlayhead, zoom, setZoom, onPersist }: { layers: Layer[]; shot: Shot; playhead: number; setPlayhead: (value: number) => void; zoom: number; setZoom: (value: number) => void; onPersist: (kind: "shot" | "layer", id: string, values: Record<string, unknown>) => Promise<void> }) {
  const [selectedLayer, setSelectedLayer] = useState(layers[0]?.id);
  const width = 720 * zoom;
  const px = width / shot.duration;
  return <section className="timeline-panel"><div className="timeline-toolbar"><div><button title="Split at playhead" onClick={() => { const layer = layers.find((l) => l.id === selectedLayer); if (layer && playhead > layer.start && playhead < layer.start + layer.duration) void onPersist("layer", layer.id, { duration: Number((playhead - layer.start).toFixed(2)) }); }}><Scissors size={15} /></button><button title="Duplicate"><Copy size={15} /></button><button title="Link"><Link size={15} /></button><button title="Delete"><Trash2 size={15} /></button></div><div><span>{Math.round(playhead * 24)}f</span><button onClick={() => setZoom(Math.max(.65, zoom - .15))}><ZoomOut size={15} /></button><input type="range" min="0.65" max="2" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Timeline zoom" /><button onClick={() => setZoom(Math.min(2, zoom + .15))}><ZoomIn size={15} /></button></div></div><div className="timeline-scroll"><div className="timeline-inner" style={{ width: width + 166 }}><div className="time-ruler" style={{ marginLeft: 166, width }}>{Array.from({ length: Math.ceil(shot.duration) + 1 }).map((_, index) => <span key={index} style={{ left: `${index * px}px` }}>00:{String(index).padStart(2, "0")}</span>)}</div><div className="playhead" style={{ left: 166 + playhead * px }}><span>{playhead.toFixed(2)}s</span></div><input className="timeline-scrubber" type="range" min="0" max={shot.duration} step="0.01" value={playhead} onChange={(e) => setPlayhead(Number(e.target.value))} style={{ marginLeft: 166, width }} aria-label="Timeline playhead" />{layers.map((layer) => <div className={`layer-row ${selectedLayer === layer.id ? "selected" : ""}`} key={layer.id} onClick={() => setSelectedLayer(layer.id)}><div className="layer-label"><button onClick={(e) => { e.stopPropagation(); void onPersist("layer", layer.id, { hidden: layer.hidden ? 0 : 1 }); }}>{layer.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button><button onClick={(e) => { e.stopPropagation(); void onPersist("layer", layer.id, { locked: layer.locked ? 0 : 1 }); }}>{layer.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>{layer.type === "audio" ? <Music2 size={14} /> : layer.type === "visual" ? <ImageIcon size={14} /> : <Layers3 size={14} />}<span>{layer.name}</span>{layer.type === "audio" && <button onClick={(e) => { e.stopPropagation(); void onPersist("layer", layer.id, { muted: layer.muted ? 0 : 1 }); }}>{layer.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}</button>}</div><div className="track" style={{ width }}><button className="clip" style={{ left: layer.start * px, width: Math.max(40, layer.duration * px), background: layer.color, opacity: layer.hidden ? .25 : 1 }}><span>{layer.name}</span>{layer.type === "audio" && <i className="waveform" />}</button></div></div>)}</div></div></section>;
}

function ShotInspector({ shot, persist, generate, onImport }: { shot: Shot; persist: (kind: "shot" | "layer", id: string, values: Record<string, unknown>) => Promise<void>; generate: () => Promise<void>; onImport: (file?: File) => Promise<void> }) {
  return <div className="inspector-content"><p className="inspector-label">Shot</p><input className="field" defaultValue={shot.title} onBlur={(e) => void persist("shot", shot.id, { title: e.target.value })} /><p className="inspector-label">Duration</p><div className="input-with-suffix"><input className="field" type="number" step="0.1" defaultValue={shot.duration} onBlur={(e) => void persist("shot", shot.id, { duration: Number(e.target.value) })} /><span>sec</span></div><p className="inspector-label">Shot type</p><select className="field" defaultValue={shot.camera} onChange={(e) => void persist("shot", shot.id, { camera: e.target.value })}><option>Wide establishing</option><option>Medium</option><option>Close-up</option><option>Insert</option></select><p className="inspector-label">Camera</p><div className="inspector-grid"><label>Movement<select className="field" defaultValue={shot.movement} onChange={(e) => void persist("shot", shot.id, { movement: e.target.value })}><option>Static</option><option>Slow push</option><option>Dolly in</option><option>Handheld</option><option>Pan right</option></select></label><label>Lens<select className="field" defaultValue={shot.lens} onChange={(e) => void persist("shot", shot.id, { lens: e.target.value })}><option>24mm</option><option>35mm</option><option>50mm</option><option>85mm</option></select></label></div><p className="inspector-label">Keyframe</p><label className="reference-upload"><Upload size={15} /><span>Upload image or paste anywhere</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void onImport(event.target.files?.[0])} /></label><p className="inspector-label">Status</p><select className="field" defaultValue={shot.status} onChange={(e) => void persist("shot", shot.id, { status: e.target.value })}><option value="draft">Draft</option><option value="needs_review">Needs review</option><option value="approved">Approved</option><option value="locked">Locked</option></select><p className="inspector-label">AI tools</p><button className="inspector-action primary-action" onClick={generate}><Sparkles size={16} /> Generate animatic</button><button className="inspector-action"><Crop size={16} /> Extend shot</button><button className="inspector-action"><RefreshIcon /> Replace with preview</button><button className="inspector-action"><Pencil size={16} /> Annotate selection</button><div className="inspector-bottom"><button className={`button wide ${shot.locked ? "secondary" : "primary"}`} onClick={() => void persist("shot", shot.id, { locked: shot.locked ? 0 : 1, status: shot.locked ? "approved" : "locked" })}>{shot.locked ? <Unlock size={15} /> : <Lock size={15} />} {shot.locked ? "Unlock shot" : "Lock approved shot"}</button></div></div>;
}

function RefreshIcon() { return <Sparkles size={16} />; }
function readLayerSource(payload?: string) { try { return payload ? (JSON.parse(payload).source as string | undefined) : undefined; } catch { return undefined; } }

function VariantInspector({ data, setScreen }: { data: StudioData; setScreen: (screen: Screen) => void }) { return <div className="inspector-content"><p className="inspector-label">Version history</p>{data.variants.map((variant) => <button className="mini-variant" key={variant.id}><span className={`status-dot ${variant.approval === "approved" ? "green" : "amber"}`} /><span><strong>{variant.label}</strong><small>{variant.model}</small></span><span>{variant.approval}</span></button>)}<button className="button secondary wide" onClick={() => setScreen("variants")}>Open side-by-side comparison</button></div>; }

function EditorScript({ shot }: { shot: Shot }) { return <section className="editor-tab-panel screenplay"><div className="screenplay-toolbar"><button className="active">Scene heading</button><button>Action</button><button>Character</button><button>Dialogue</button><span>Shot override</span></div><div className="screenplay-page"><p><strong>[SHOT 02] EXT. MOUNTAIN PASS — DUSK</strong></p><p>The wind moves through the black pines. Aria follows the signal toward a cabin lit against the dying sky.</p><p className="character-name">ARIA</p><p className="dialogue">The coordinates never lie.</p><p>{shot.description}</p></div></section>; }
function EditorCharacters({ data }: { data: StudioData }) { return <section className="editor-tab-panel"><div className="character-strip">{data.characters.map((character, index) => <article key={character.id} className={index === 0 ? "selected" : ""}><div className="character-portrait" style={{ backgroundImage: "url(/media/last-explorer.png)" }} /><span>{String(index + 1).padStart(2, "0")}</span><h3>{character.name}</h3><p>{character.role}</p></article>)}</div><div className="character-detail"><div><h2>Aria Vale <span>Lead</span></h2><p>{data.characters[0]?.description}</p><dl><dt>Role</dt><dd>Protagonist</dd><dt>Age</dt><dd>28</dd><dt>Goal</dt><dd>Find her father’s observatory and learn why he vanished.</dd></dl></div><img src="/media/last-explorer.png" alt="Aria visual reference" /></div></section>; }
function EditorBackgrounds({ data }: { data: StudioData }) { return <section className="editor-tab-panel"><div className="background-grid">{data.backgrounds.map((background) => <article key={background.id}><img src="/media/last-explorer.png" alt={background.name} /><div><h3>{background.name}</h3><p>{background.description}</p><span className="tag">{background.tags.split(",")[0]}</span></div></article>)}</div></section>; }

function formatTime(seconds: number) { const s = Math.max(0, seconds); return `00:00:${String(Math.floor(s)).padStart(2, "0")}:${String(Math.floor((s % 1) * 24)).padStart(2, "0")}`; }
