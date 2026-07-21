"use client";

import { Copy, ImagePlus, MoreHorizontal, PencilLine, Sparkles, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { StudioData, VersionKind } from "@/lib/types";

type EntityVersion = StudioData["entityVersions"][number];

export function TimelineVersionMenu({
  versions,
  activeLabel,
  onActivate,
  onRename,
  onDuplicate,
  onDelete,
  onCreate,
  onImport,
  onDraw,
  models = [],
  selectedModel = "",
  onModelChange,
}: {
  versions: EntityVersion[];
  activeLabel: string;
  onActivate: (versionId: string) => void;
  onRename: (versionId: string, label: string) => void;
  onDuplicate: (versionId: string) => void;
  onDelete: (versionId: string) => void;
  onCreate: (kind: VersionKind) => void;
  onImport: (file: File) => void;
  onDraw: () => void;
  models?: string[];
  selectedModel?: string;
  onModelChange?: (model: string) => void;
}) {
  const [editingId, setEditingId] = useState("");
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const popoverRef = useRef<HTMLDivElement>(null);
  const maxDuration = Math.max(1, ...versions.map((version) => version.duration));

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!popoverRef.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", escape); };
  }, [open]);

  function finishRename(version: EntityVersion) {
    const value = label.trim();
    setEditingId("");
    if (value && value !== version.label) onRename(version.id, value);
  }

  const popover = open ? (
      <div ref={popoverRef} className="timeline-version-popover" role="dialog" aria-label={`Versions for ${activeLabel}`} style={position} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <header><strong>Versions</strong><small>One active iteration</small></header>
        <div className="timeline-version-list">
          {versions.length ? versions.map((version) => (
            <div className={`timeline-version-row ${version.isActive ? "active" : ""}`} key={version.id}>
              <label title={`Use ${version.label}`}>
                <input type="radio" name={`version-${version.entityType}-${version.entityId}`} checked={Boolean(version.isActive)} onChange={() => onActivate(version.id)} />
                <span className="version-length" style={{ width: `${Math.max(34, (version.duration / maxDuration) * 100)}%` }}>
                  {editingId === version.id ? (
                    <input autoFocus value={label} aria-label="Version name" onChange={(event) => setLabel(event.target.value)} onBlur={() => finishRename(version)} onKeyDown={(event) => { if (event.key === "Enter") finishRename(version); if (event.key === "Escape") setEditingId(""); }} />
                  ) : (
                    <span onDoubleClick={(event) => { event.preventDefault(); setEditingId(version.id); setLabel(version.label); }}><strong>{version.label}</strong><small>{version.kind.replace("_", " ")}{version.model ? ` · ${version.model}` : ""}</small></span>
                  )}
                </span>
              </label>
              <span className="version-row-actions">
                <button title="Rename" aria-label={`Rename ${version.label}`} onClick={() => { setEditingId(version.id); setLabel(version.label); }}><PencilLine size={11} /></button>
                <button title="Duplicate" aria-label={`Duplicate ${version.label}`} onClick={() => onDuplicate(version.id)}><Copy size={11} /></button>
                <button title="Delete" aria-label={`Delete ${version.label}`} onClick={() => onDelete(version.id)}><Trash2 size={11} /></button>
              </span>
            </div>
          )) : <div className="timeline-version-row active default-version-row">
            <label title="Current shot content is the active default">
              <input type="radio" checked readOnly />
              <span className="version-length" style={{ width: "100%" }}><span><strong>Current version</strong><small>script snippet · selected by default</small></span></span>
            </label>
          </div>}
        </div>
        <div className="version-creation-divider"><span>Create a new iteration</span></div>
        {models.length ? <label className="version-model-picker">AI model<select value={selectedModel} onChange={(event) => onModelChange?.(event.target.value)}>{models.map((model) => <option key={model} value={model}>{model}</option>)}</select></label> : null}
        <div className="version-creation-actions">
          <button onClick={() => onCreate("image")}><Sparkles size={15} /><span>AI</span></button>
          <label><Upload size={15} /><span>Import</span><input hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImport(file); event.currentTarget.value = ""; }} /></label>
          <button onClick={() => { setOpen(false); onDraw(); }}><PencilLine size={15} /><span>Draw</span></button>
          <button onClick={() => onCreate("blank")}><ImagePlus size={15} /><span>Blank</span></button>
        </div>
      </div>
  ) : null;

  return (
    <span className="timeline-version-menu">
      <button
        className="timeline-version-trigger"
        title="Versions and creation actions"
        aria-label={`Versions for ${activeLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setPosition({ left: Math.max(12, Math.min(window.innerWidth - 362, rect.left - 315)), top: Math.max(12, Math.min(window.innerHeight - 470, rect.bottom + 6)) });
          setOpen((value) => !value);
        }}
      ><MoreHorizontal size={14} /></button>
      {popover && typeof document !== "undefined" ? createPortal(popover, document.body) : null}
    </span>
  );
}
