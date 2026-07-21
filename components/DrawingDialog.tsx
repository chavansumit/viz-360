"use client";

import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Images,
  Layers3,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Redo2,
  Save,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const COLORS = ["#2563eb", "#ec4899", "#111827", "#ef4444", "#f59e0b", "#22c55e"];
const MIN_DURATION = 0.25;
type Tool = "pen" | "eraser" | "text";

export type DrawingFrameSeed = {
  keyframeId?: string;
  dataUrl?: string;
  duration: number;
  note?: string;
};

type DrawingFrame = DrawingFrameSeed & { id: string; dataUrl: string; note: string };

export type DrawingFrameOutput = {
  blob: Blob;
  duration: number;
  index: number;
  note: string;
  keyframeId?: string;
};

export type DrawingSaveOptions = { groupId: string; generateImages: boolean; backgroundBlob?: Blob };

function blankFrame(duration: number, seed: Partial<DrawingFrameSeed> = {}): DrawingFrame {
  return {
    id: crypto.randomUUID(),
    dataUrl: seed.dataUrl || "",
    duration: Math.max(MIN_DURATION, seed.duration || duration),
    note: seed.note || "",
    keyframeId: seed.keyframeId,
  };
}

export function DrawingDialog({
  title,
  background,
  ratio = "16:9",
  initialDuration = 1,
  initialFrames,
  initialGroupId,
  onClose,
  onSave,
}: {
  title: string;
  background?: string;
  ratio?: string;
  initialDuration?: number;
  initialFrames?: DrawingFrameSeed[];
  initialGroupId?: string;
  onClose: () => void;
  onSave: (frames: DrawingFrameOutput[], options: DrawingSaveOptions) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const drawing = useRef(false);
  const undoStacks = useRef<Record<string, string[]>>({});
  const redoStacks = useRef<Record<string, string[]>>({});
  const [frames, setFrames] = useState<DrawingFrame[]>(() =>
    initialFrames?.length
      ? initialFrames.map((frame) => blankFrame(initialDuration, frame))
      : [blankFrame(initialDuration)],
  );
  const [groupId] = useState(() => initialGroupId || `animatic_${crypto.randomUUID()}`);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeLayer, setActiveLayer] = useState<"background" | "frame">("frame");
  const [backgroundDataUrl, setBackgroundDataUrl] = useState(background || "");
  const [backgroundVisible, setBackgroundVisible] = useState(true);
  const [color, setColor] = useState("#2563eb");
  const [size, setSize] = useState(7);
  const [tool, setTool] = useState<Tool>("pen");
  const [textValue, setTextValue] = useState("Action note");
  const [saving, setSaving] = useState(false);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [closePrompt, setClosePrompt] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [onionBefore, setOnionBefore] = useState(2);
  const [onionAfter, setOnionAfter] = useState(2);
  const [onionOpacity, setOnionOpacity] = useState(24);
  const [wide, tall] = ratio.split(":").map(Number);
  const width = 960;
  const height = Math.round(width * ((tall > 0 ? tall : 9) / (wide > 0 ? wide : 16)));
  const activeFrame = frames[activeIndex];
  const frameLabel = useMemo(() => `Frame ${activeIndex + 1} of ${frames.length}`, [activeIndex, frames.length]);
  const totalDuration = useMemo(() => frames.reduce((sum, frame) => sum + frame.duration, 0), [frames]);
  const onionFrames = useMemo(() => frames
    .map((frame, index) => ({ frame, index, distance: Math.abs(index - activeIndex), direction: index < activeIndex ? "before" : "after" }))
    .filter(({ frame, index, direction, distance }) => frame.dataUrl && index !== activeIndex && distance <= (direction === "before" ? onionBefore : onionAfter)),
  [activeIndex, frames, onionAfter, onionBefore]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !activeFrame) return;
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, canvas.width, canvas.height);
    const source = activeLayer === "background" ? backgroundDataUrl : activeFrame.dataUrl;
    if (!source) return;
    const image = new Image();
    image.onload = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;
      context.drawImage(image, (canvas.width - drawWidth) / 2, (canvas.height - drawHeight) / 2, drawWidth, drawHeight);
    };
    image.src = source;
  }, [activeFrame, activeLayer, backgroundDataUrl, height, canvasRevision]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (closePrompt) setClosePrompt(false);
      else setClosePrompt(true);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [closePrompt, dirty, onClose]);

  function snapshot() {
    return canvasRef.current?.toDataURL("image/png") || "";
  }

  function persistCurrent(nextFrames = frames) {
    const dataUrl = snapshot();
    if (activeLayer === "background") {
      setBackgroundDataUrl(dataUrl);
      return nextFrames;
    }
    return nextFrames.map((frame, index) => index === activeIndex ? { ...frame, dataUrl } : frame);
  }

  function activeLayerId() {
    return activeLayer === "background" ? "background" : activeFrame?.id || "frame";
  }

  function pushUndo() {
    const layerId = activeLayerId();
    undoStacks.current[layerId] = [...(undoStacks.current[layerId] || []).slice(-19), snapshot()];
    redoStacks.current[layerId] = [];
  }

  function restore(dataUrl: string) {
    if (activeLayer === "background") {
      setBackgroundDataUrl(dataUrl);
      setCanvasRevision((value) => value + 1);
      setDirty(true);
      return;
    }
    setFrames((current) => current.map((frame, index) => index === activeIndex ? { ...frame, dataUrl } : frame));
    setCanvasRevision((value) => value + 1);
    setDirty(true);
  }

  function undo() {
    const layerId = activeLayerId();
    const stack = undoStacks.current[layerId] || [];
    const previous = stack.at(-1);
    if (!previous) return;
    undoStacks.current[layerId] = stack.slice(0, -1);
    redoStacks.current[layerId] = [...(redoStacks.current[layerId] || []), snapshot()];
    restore(previous);
  }

  function redo() {
    const layerId = activeLayerId();
    const stack = redoStacks.current[layerId] || [];
    const next = stack.at(-1);
    if (!next) return;
    redoStacks.current[layerId] = stack.slice(0, -1);
    undoStacks.current[layerId] = [...(undoStacks.current[layerId] || []), snapshot()];
    restore(next);
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * event.currentTarget.width,
      y: ((event.clientY - rect.top) / rect.height) * event.currentTarget.height,
    };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    pushUndo();
    const current = point(event);
    if (tool === "text") {
      context.globalCompositeOperation = "source-over";
      context.fillStyle = color;
      context.font = `600 ${Math.max(18, size * 4)}px Inter, sans-serif`;
      context.textBaseline = "top";
      context.fillText(textValue.trim() || "Text", current.x, current.y);
      setFrames(persistCurrent());
      setDirty(true);
      return;
    }
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(current.x, current.y);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const current = point(event);
    context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    context.strokeStyle = tool === "eraser" ? "rgba(0,0,0,1)" : color;
    context.lineWidth = tool === "eraser" ? size * 2 : size;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineTo(current.x, current.y);
    context.stroke();
  }

  function finish() {
    if (!drawing.current) return;
    drawing.current = false;
    setFrames(persistCurrent());
    setDirty(true);
  }

  function switchFrame(index: number) {
    setFrames(persistCurrent());
    setActiveIndex(Math.max(0, Math.min(frames.length - 1, index)));
    setActiveLayer("frame");
  }

  function switchLayer(layer: "background" | "frame") {
    setFrames(persistCurrent());
    setActiveLayer(layer);
    setCanvasRevision((value) => value + 1);
  }

  function addFrame(duplicate = false) {
    const saved = persistCurrent();
    const source = duplicate ? saved[activeIndex]?.dataUrl || "" : "";
    const next = [...saved];
    next.splice(activeIndex + 1, 0, blankFrame(saved[activeIndex]?.duration || 1, { dataUrl: source }));
    setFrames(next);
    setActiveIndex(activeIndex + 1);
    setActiveLayer("frame");
    setDirty(true);
  }

  function deleteFrame() {
    if (frames.length === 1) {
      pushUndo();
      restore("");
      return;
    }
    const next = frames.filter((_, index) => index !== activeIndex);
    setFrames(next);
    setActiveIndex(Math.min(activeIndex, next.length - 1));
    setDirty(true);
  }

  function resizeFrame(event: React.PointerEvent, index: number) {
    event.preventDefault();
    event.stopPropagation();
    const trackWidth = timelineRef.current?.getBoundingClientRect().width || 1;
    const originX = event.clientX;
    const originDuration = frames[index].duration;
    const scaleDuration = Math.max(totalDuration, originDuration);
    const update = (pointer: PointerEvent) => {
      const delta = ((pointer.clientX - originX) / trackWidth) * scaleDuration;
      setFrames((current) => current.map((frame, frameIndex) => frameIndex === index
        ? { ...frame, duration: Math.max(MIN_DURATION, Number((originDuration + delta).toFixed(2))) }
        : frame));
      setDirty(true);
    };
    const end = () => {
      window.removeEventListener("pointermove", update);
      window.removeEventListener("pointerup", end);
    };
    window.addEventListener("pointermove", update);
    window.addEventListener("pointerup", end, { once: true });
  }

  function clear() {
    pushUndo();
    restore("");
  }

  async function outputFrames() {
    const current = snapshot();
    const savedBackground = activeLayer === "background" ? current : backgroundDataUrl;
    const saved = activeLayer === "frame"
      ? frames.map((frame, index) => index === activeIndex ? { ...frame, dataUrl: current } : frame)
      : frames;
    setBackgroundDataUrl(savedBackground);
    setFrames(saved);
    const transparentFrame = (() => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas.toDataURL("image/png");
    })();
    const outputs = await Promise.all(saved.map(async (frame, index) => {
      const dataUrl = frame.dataUrl || transparentFrame;
      return {
        blob: await fetch(dataUrl).then((response) => response.blob()),
        duration: frame.duration,
        index,
        note: frame.note,
        keyframeId: frame.keyframeId,
      };
    }));
    return {
      outputs,
      backgroundBlob: savedBackground
        ? await fetch(savedBackground).then((response) => response.blob())
        : undefined,
    };
  }

  async function save(generateImages: boolean) {
    setSaving(true);
    try {
      const result = await outputFrames();
      await onSave(result.outputs, { groupId, generateImages, backgroundBlob: result.backgroundBlob });
      setDirty(false);
      setClosePrompt(false);
    } finally {
      setSaving(false);
    }
  }

  function requestClose() {
    setClosePrompt(true);
  }

  if (minimized) return (
    <div className="drawing-minimized" role="status">
      <span><Pencil size={15} /><strong>{title}</strong><small>{frames.length} frames · {totalDuration.toFixed(1)}s{dirty ? " · Unsaved" : ""}</small></span>
      <button onClick={() => setMinimized(false)}><Maximize2 size={14} /> Restore sketch</button>
    </div>
  );

  return (
    <div className="modal-backdrop drawing-backdrop" role="dialog" aria-modal="true" aria-label={`Draw ${title}`} onPointerDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}>
      <div className={`drawing-dialog ${expanded ? "expanded" : ""}`}>
        <header>
          <div><p className="eyeline">Sketch animatic</p><h2>{title}</h2><small>{frameLabel} · {totalDuration.toFixed(1)} sec · {dirty ? "Unsaved changes" : "Saved"}</small></div>
          <div className="drawing-window-actions">
            <button aria-label="Minimize drawing editor" title="Minimize" onClick={() => setMinimized(true)}><Minimize2 size={17} /></button>
            <button aria-label={expanded ? "Restore drawing editor size" : "Expand drawing editor"} title={expanded ? "Restore size" : "Expand"} onClick={() => setExpanded((value) => !value)}><Maximize2 size={17} /></button>
            <button aria-label="Close drawing editor" title="Close" onClick={requestClose}><X size={18} /></button>
          </div>
        </header>
        <div className="drawing-toolbar">
          <button className={tool === "pen" ? "active" : ""} onClick={() => setTool("pen")}><Pencil size={14} /> Draw</button>
          <button className={tool === "eraser" ? "active" : ""} onClick={() => setTool("eraser")}><Eraser size={14} /> Erase</button>
          <button className={tool === "text" ? "active" : ""} onClick={() => setTool("text")}><Type size={14} /> Text</button>
          {tool === "text" ? <input className="drawing-text-input" aria-label="Text to place" value={textValue} onChange={(event) => setTextValue(event.target.value)} /> : null}
          <span className="drawing-colors">{COLORS.map((value) => <button key={value} aria-label={`Use ${value}`} className={color === value ? "active" : ""} style={{ background: value }} onClick={() => { setColor(value); setTool("pen"); }} />)}<label className="custom-color" title="Custom color"><input type="color" aria-label="Choose custom color" value={color} onChange={(event) => { setColor(event.target.value); setTool("pen"); }} /></label></span>
          <label>Stroke <input type="range" min="2" max="28" value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>
          <button onClick={undo}><Undo2 size={14} /> Undo</button><button onClick={redo}><Redo2 size={14} /> Redo</button>
          <button onClick={clear}><Trash2 size={14} /> Clear</button>
        </div>
        <div className="drawing-layer-switcher" aria-label="Drawing layers">
          <span><Layers3 size={15} /><strong>Layers</strong></span>
          <button className={activeLayer === "background" ? "active" : ""} onClick={() => switchLayer("background")}>
            <span className="drawing-layer-swatch background" />
            <span><strong>Background</strong><small>Shared across every frame</small></span>
          </button>
          <button
            className="drawing-layer-visibility"
            aria-label={backgroundVisible ? "Hide shared background" : "Show shared background"}
            title={backgroundVisible ? "Hide shared background" : "Show shared background"}
            onClick={() => setBackgroundVisible((value) => !value)}
          >
            {backgroundVisible ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          <button className={activeLayer === "frame" ? "active" : ""} onClick={() => switchLayer("frame")}>
            <span className="drawing-layer-swatch frame" />
            <span><strong>Frame {activeIndex + 1}</strong><small>Foreground drawing</small></span>
          </button>
        </div>
        <div className="onion-skin-controls">
          <strong>Onion skin</strong>
          <label>Previous <input type="range" min="0" max="8" value={onionBefore} onChange={(event) => setOnionBefore(Number(event.target.value))} /><span>{onionBefore}</span></label>
          <label>Next <input type="range" min="0" max="8" value={onionAfter} onChange={(event) => setOnionAfter(Number(event.target.value))} /><span>{onionAfter}</span></label>
          <label>Opacity <input type="range" min="5" max="60" value={onionOpacity} onChange={(event) => setOnionOpacity(Number(event.target.value))} /><span>{onionOpacity}%</span></label>
        </div>
        <div className="drawing-canvas-shell">
          <div className="drawing-canvas-stack" style={{ aspectRatio: `${wide || 16} / ${tall || 9}`, width: `min(100%, ${Math.round((expanded ? 52 : 42) * ((wide || 16) / (tall || 9)))}vh, 960px)` }}>
            {backgroundVisible && activeLayer === "frame" && backgroundDataUrl ? <img className="drawing-shared-background" src={backgroundDataUrl} alt="Shared sketch background" /> : null}
            {onionFrames.map(({ frame, index, distance, direction }) => <img
              key={frame.id}
              className={`onion-frame ${direction}`}
              src={frame.dataUrl}
              alt=""
              style={{ opacity: (onionOpacity / 100) / Math.max(1, distance) }}
              data-frame={index + 1}
            />)}
            <canvas ref={canvasRef} width={width} height={height} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} />
          </div>
        </div>
        <div className="drawing-frame-detail">
          <label>Frame note <textarea value={activeFrame?.note || ""} placeholder="Describe the pose, action, expression, camera change, or generation intent for this frame…" onChange={(event) => { const note = event.target.value; setFrames((current) => current.map((frame, index) => index === activeIndex ? { ...frame, note } : frame)); setDirty(true); }} /></label>
        </div>
        <section className="drawing-timeline-section">
          <div className="drawing-timeline-heading">
            <div><strong>Frames</strong><small>Drag a frame’s right edge to change its duration.</small></div>
            <div>
              <button onClick={() => switchFrame(activeIndex - 1)} disabled={!activeIndex}><ChevronLeft size={14} /> Previous</button>
              <button onClick={() => switchFrame(activeIndex + 1)} disabled={activeIndex === frames.length - 1}>Next <ChevronRight size={14} /></button>
              <button onClick={() => addFrame(false)}><Plus size={14} /> Blank</button>
              <button onClick={() => addFrame(true)}><Copy size={14} /> Duplicate</button>
              <button onClick={deleteFrame}><Trash2 size={14} /> Remove</button>
            </div>
          </div>
          <div className="drawing-time-ruler"><span>0s</span><span>{(totalDuration / 2).toFixed(1)}s</span><span>{totalDuration.toFixed(1)}s</span></div>
          <div className="drawing-frame-timeline" ref={timelineRef}>
            {frames.map((frame, index) => <button
              key={frame.id}
              className={`drawing-frame-clip ${index === activeIndex ? "active" : ""}`}
              style={{ width: `${Math.max(6, (frame.duration / Math.max(totalDuration, MIN_DURATION)) * 100)}%` }}
              onClick={() => switchFrame(index)}
            >
              <span
                className="drawing-frame-thumbnail"
                style={(frame.dataUrl || backgroundDataUrl) ? {
                  backgroundImage: [frame.dataUrl, backgroundDataUrl].filter(Boolean).map((source) => `url(${source})`).join(", "),
                } : undefined}
              >{frame.dataUrl || backgroundDataUrl ? "" : index + 1}</span>
              <span><strong>Frame {index + 1}</strong><small>{frame.duration.toFixed(2)}s{frame.note ? " · Note" : ""}</small></span>
              <i className="drawing-duration-handle" title="Drag to adjust duration" onPointerDown={(event) => resizeFrame(event, index)} />
            </button>)}
          </div>
        </section>
        <footer>
          <small>The shared background stays beneath every frame. Sketch frames remain linked to generated versions for safe regeneration.</small>
          <div>
            <button className="button" onClick={() => void save(false)} disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save sketch"}</button>
            <button className="button primary" onClick={() => void save(true)} disabled={saving}><Images size={14} /> {saving ? "Working…" : `Generate ${frames.length} image${frames.length === 1 ? "" : "s"}`}</button>
          </div>
        </footer>
        {closePrompt ? <div className="drawing-close-prompt" role="alertdialog" aria-modal="true" aria-label="Unsaved sketch">
          <div><h3>{dirty ? "Save this sketch before closing?" : "Close the sketch editor?"}</h3><p>{dirty ? "Your animatic has unsaved frame, timing, or note changes." : "Your saved sketch will remain linked to this shot."}</p><div><button onClick={() => setClosePrompt(false)}>Keep editing</button><button onClick={onClose}>{dirty ? "Discard changes" : "Close"}</button><button className="primary" onClick={() => void save(false)} disabled={saving}><Save size={14} /> Save and close</button></div></div>
        </div> : null}
      </div>
    </div>
  );
}
