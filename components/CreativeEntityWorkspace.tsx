"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  FileText,
  GitMerge,
  History,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type React from "react";
import type { CreativeCharacter, CreativeEnvironment, StudioData } from "@/lib/types";
import type { Screen } from "./AppShell";
import { ProjectTabs } from "./ProjectTabs";

type CreativeEntity = CreativeCharacter | CreativeEnvironment;
type Mode = "characters" | "backgrounds";
type Kind = "character" | "environment";
type DetailTab = "overview" | "design" | "references" | "continuity" | "usage" | "versions";
type Provider = { id: string; label: string; configured: boolean; defaultModel: string; supportsText?: boolean };

function isCharacter(entity: CreativeEntity): entity is CreativeCharacter {
  return "role" in entity;
}

function formFor(entity: CreativeEntity) {
  return {
    name: entity.name,
    role: isCharacter(entity) ? entity.role : "",
    description: entity.description,
    tags: entity.tags,
    aliases: entity.aliases.join(", "),
    identity: isCharacter(entity) ? entity.identity : "",
    appearance: isCharacter(entity) ? entity.appearance : "",
    relationships: isCharacter(entity) ? entity.relationships : "",
    geography: isCharacter(entity) ? "" : entity.geography,
    atmosphere: isCharacter(entity) ? "" : entity.atmosphere,
    recurringProps: isCharacter(entity) ? "" : entity.recurringProps,
    imagePrompt: entity.imagePrompt,
  };
}

export function CreativeEntityWorkspace({
  data,
  mode,
  setScreen,
  onRefresh,
  onSelectScene,
  onSelectShot,
}: {
  data: StudioData;
  mode: Mode;
  setScreen?: (screen: Screen) => void;
  onRefresh?: () => Promise<void>;
  onSelectScene?: (id: string) => void;
  onSelectShot?: (id: string) => void;
}) {
  const kind: Kind = mode === "characters" ? "character" : "environment";
  const entities: CreativeEntity[] = mode === "characters" ? data.characters : data.backgrounds;
  const [selectedId, setSelectedId] = useState(entities[0]?.id || "");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tab, setTab] = useState<DetailTab>("overview");
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [providers, setProviders] = useState<Provider[]>([]);
  const [providerId, setProviderId] = useState("");
  const [variantLabel, setVariantLabel] = useState("");
  const [variantDescription, setVariantDescription] = useState("");
  const [mergeId, setMergeId] = useState("");
  const selected = entities.find((entity) => entity.id === selectedId) || entities[0];
  const [form, setForm] = useState(() => selected ? formFor(selected) : null);
  const runningJob = data.jobs.find((job) => {
    if (["completed", "failed", "cancelled", "paused"].includes(job.status)) return false;
    try { return JSON.parse(job.inputSnapshot || "{}").source === "script"; }
    catch { return false; }
  });

  useEffect(() => {
    fetch("/api/ai/providers", { cache: "no-store" }).then((response) => response.json()).then((body) => {
      const available = (body.providers as Provider[]).filter((item) => item.configured && item.supportsText !== false);
      setProviders(available);
      setProviderId(body.preferences?.defaultProvider && available.some((item) => item.id === body.preferences.defaultProvider)
        ? body.preferences.defaultProvider
        : available.find((item) => item.id === "ollama")?.id || available[0]?.id || "");
    }).catch(() => setError("Unable to load an AI provider."));
  }, []);

  const filtered = useMemo(() => entities.filter((entity) => {
    const matchesQuery = [entity.name, entity.description, entity.tags, ...entity.aliases].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase());
    const matchesStatus = statusFilter === "all" || (statusFilter === "issues" ? entity.issues.length > 0 : statusFilter === "locked" ? Boolean(entity.continuityLocked) : entity.status === statusFilter);
    return matchesQuery && matchesStatus;
  }), [entities, query, statusFilter]);

  const versions = selected ? data.entityVersions.filter((version) => version.entityType === kind && version.entityId === selected.id).toReversed() : [];

  async function mutate(payload: Record<string, unknown>, success: string) {
    setBusy(String(payload.action || "update"));
    setError("");
    setNotice("");
    const response = await fetch("/api/creative-entities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: data.activeProject.id, kind, ...payload }) });
    const body = await response.json();
    setBusy("");
    if (!response.ok) {
      setError(body.error || "Unable to update this production entity.");
      return null;
    }
    setNotice(success);
    await onRefresh?.();
    return body as { id?: string };
  }

  async function autoCreate() {
    const provider = providers.find((item) => item.id === providerId);
    if (!provider || !data.script.content.trim()) return;
    setBusy("extract"); setError(""); setNotice("");
    const response = await fetch("/api/ai/creative-setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: data.activeProject.id, script: data.script.content, provider: provider.id, model: provider.defaultModel }) });
    const body = await response.json();
    setBusy("");
    if (!response.ok) setError(body.error || "Unable to extract the production design.");
    else setNotice(`Synchronized ${body.charactersSaved} characters and ${body.backgroundsSaved} environments from the current script.`);
    await onRefresh?.();
  }

  async function createManual() {
    if (!newName.trim()) return;
    const created = await mutate({ action: "create", name: newName.trim() }, `${kind === "character" ? "Character" : "Environment"} created.`);
    if (created?.id) {
      setSelectedId(created.id);
      setForm(null);
    }
    setNewName(""); setCreating(false);
  }

  async function uploadReference(file?: File) {
    if (!file) return;
    setBusy("upload"); setError("");
    const formData = new FormData();
    formData.append("projectId", data.activeProject.id);
    formData.append("media", file);
    const mediaResponse = await fetch("/api/media", { method: "POST", body: formData });
    const media = await mediaResponse.json();
    if (!mediaResponse.ok) { setBusy(""); setError(media.error || "Unable to upload this reference."); return; }
    if (!selected) {
      const created = await mutate({ action: "create", name: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "), referenceUrl: media.previewUrl }, "Reference imported.");
      if (created?.id) {
        setSelectedId(created.id);
        setForm(null);
      }
      return;
    }
    const references = [...new Set([...selected.referenceUrls, media.previewUrl])];
    await mutate({ action: "update", id: selected.id, values: { referenceUrl: selected.referenceUrl || media.previewUrl, referenceUrls: references } }, "Reference added. Dependent generations are marked for update.");
  }

  async function save(valuesForm = form) {
    if (!selected || !valuesForm) return;
    const values = { ...valuesForm, aliases: valuesForm.aliases.split(",").map((value) => value.trim()).filter(Boolean), status: "ready" };
    await mutate({ action: "update", id: selected.id, values }, `${selected.name} updated. Affected generations are marked for update.`);
    setEditing(false);
  }

  async function toggleLock(key?: string) {
    if (!selected) return;
    if (!key) {
      await mutate({ action: "update", id: selected.id, values: { continuityLocked: selected.continuityLocked ? 0 : 1 } }, selected.continuityLocked ? "Entity unlocked for script synchronization." : "Entity locked against automatic overwrites.");
      return;
    }
    await mutate({ action: "update", id: selected.id, values: { locks: { ...selected.locks, [key]: selected.locks[key] === false } } }, `${key} continuity ${selected.locks[key] === false ? "locked" : "unlocked"}.`);
  }

  async function remove() {
    if (!selected || !window.confirm(`Delete ${selected.name}? ${selected.usage.sceneIds.length} scenes and ${selected.usage.shotIds.length} shots may reference it.`)) return;
    await mutate({ action: "delete", id: selected.id }, `${selected.name} deleted.`);
    setSelectedId(entities.find((entity) => entity.id !== selected.id)?.id || "");
    setForm(null);
    setEditing(false);
  }

  async function addVariant() {
    if (!selected || !variantLabel.trim() || !variantDescription.trim()) return;
    await mutate({ action: "variant", id: selected.id, label: variantLabel, description: variantDescription }, `${variantLabel} added as a non-destructive variant.`);
    setVariantLabel(""); setVariantDescription("");
  }

  function openScene(id: string) { onSelectScene?.(id); setScreen?.("scene"); }
  function openShot(id: string) { const shot = data.shots.find((item) => item.id === id); if (shot) onSelectScene?.(shot.storyboardId); onSelectShot?.(id); setScreen?.("shot"); }
  function selectEntity(entity: CreativeEntity) {
    setSelectedId(entity.id);
    setForm(formFor(entity));
    setEditing(false);
    setTab("overview");
  }

  const activeForm = selected ? (editing && form ? form : formFor(selected)) : null;

  const icon = kind === "character" ? UserRound : ImageIcon;
  const Icon = icon;

  return (
    <main className="page-pad creative-workspace-page">
      <div className="page-heading creative-page-heading">
        <div><p className="eyeline">Project continuity</p><h1>{kind === "character" ? "Characters" : "Environments"}</h1><p>{kind === "character" ? "Canonical identities, appearances, relationships, references, and project usage." : "Canonical geography, atmosphere, recurring props, references, and project usage."}</p></div>
        <div className="creative-heading-actions">
          {providers.length ? <select aria-label="AI provider" value={providerId} onChange={(event) => setProviderId(event.target.value)}>{providers.map((provider) => <option value={provider.id} key={provider.id}>{provider.label}</option>)}</select> : null}
          <button className="button secondary" disabled={!data.script.content.trim() || !providerId || Boolean(busy)} onClick={() => void autoCreate()}>{busy === "extract" ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />} Sync from script</button>
          <label className="button secondary upload-button"><Upload size={15} /> Upload reference<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadReference(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
          <button className="button primary" onClick={() => setCreating(true)}><Plus size={15} /> Add {kind}</button>
        </div>
      </div>
      {setScreen ? <ProjectTabs active={mode === "characters" ? "characters" : "environments"} setScreen={setScreen} /> : null}
      {error ? <div className="ai-feedback error" role="alert">{error}</div> : null}
      {notice ? <div className="ai-feedback" role="status">{notice}</div> : null}
      {(runningJob || busy === "extract") ? <section className="creative-generation-state"><LoaderCircle className="spin" size={23} /><div><strong>Synchronizing continuity from the script…</strong><p>Existing locked entities remain unchanged. New names and aliases are linked without interrupting other work.</p></div><span>{runningJob?.progress || 10}%</span></section> : null}

      {!entities.length ? <section className="creative-empty-state continuity-empty-state">
        <Icon size={32} /><h2>{data.script.content.trim() ? (kind === "character" ? "Your script is ready to cast" : "Your script is ready for production design") : (kind === "character" ? "Create your cast" : "Create your world")}</h2>
        <p>{data.script.content.trim() ? `Viz360 will extract stable ${kind === "character" ? "identities, roles, wardrobe, relationships, and aliases" : "locations, geography, lighting, props, atmosphere, and aliases"} and wire them into downstream generation.` : `Create a script first for automatic extraction, or start by adding and uploading ${kind === "character" ? "character" : "environment"} references manually.`}</p>
        <div>{data.script.content.trim() ? <button className="button primary" disabled={!providerId || Boolean(busy)} onClick={() => void autoCreate()}><Sparkles size={15} /> Extract from script</button> : setScreen ? <button className="button primary" onClick={() => setScreen("script")}><FileText size={15} /> Create script with AI</button> : null}<button className="button secondary" onClick={() => setCreating(true)}><Plus size={15} /> Add manually</button><label className="button secondary upload-button"><Upload size={15} /> Upload reference<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadReference(event.target.files?.[0])} /></label></div>
      </section> : <>
        <div className="creative-toolbar"><label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${mode}, aliases, or tags`} /></label><select aria-label="Continuity filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All entities</option><option value="issues">Continuity issues</option><option value="locked">Entity locked</option><option value="ready">Ready</option><option value="draft">Draft</option><option value="outdated">Update available</option></select><span>{filtered.length} of {entities.length}</span></div>
        <div className="creative-master-detail">
          <aside className="creative-entity-rail" aria-label={`${mode} list`}>
            {filtered.map((entity) => <button key={entity.id} className={entity.id === selected?.id ? "selected" : ""} onClick={() => selectEntity(entity)}>
              <span className="creative-rail-thumb" style={entity.referenceUrl ? { backgroundImage: `url(${entity.referenceUrl})` } : undefined}>{entity.referenceUrl ? "" : entity.name.slice(0, 2).toUpperCase()}</span>
              <span><strong>{entity.name}</strong><small>{isCharacter(entity) ? entity.role : entity.tags.split(",")[0] || "Environment"}</small><em>{entity.usage.sceneIds.length} scenes · {entity.usage.shotIds.length} shots</em></span>
              <i className={entity.issues.length ? "issue" : "ready"} title={entity.issues.join(", ") || "Continuity ready"}>{entity.issues.length ? entity.issues.length : <Check size={10} />}</i>
            </button>)}
            {!filtered.length ? <p>No entities match these filters.</p> : null}
          </aside>
          {selected && activeForm ? <section className="creative-entity-detail">
            <header>
              <div className="creative-detail-identity"><span className="creative-detail-avatar" style={selected.referenceUrl ? { backgroundImage: `url(${selected.referenceUrl})` } : undefined}>{selected.referenceUrl ? "" : selected.name.slice(0, 2).toUpperCase()}</span><div><span className="creative-status-line">{selected.status} · v{selected.version} · {selected.source.replace("_", " ")}</span><h2>{selected.name}</h2><p>{isCharacter(selected) ? selected.role : selected.tags.split(",").filter(Boolean).join(" · ") || "Environment"}</p></div></div>
              <div><button className="button secondary" onClick={() => void toggleLock()}>{selected.continuityLocked ? <Lock size={14} /> : <Unlock size={14} />} {selected.continuityLocked ? "Entity locked" : "Lock entity"}</button><button className="button secondary" onClick={() => { if (editing) { setEditing(false); } else { setForm(formFor(selected)); setEditing(true); } }}><Pencil size={14} /> {editing ? "Cancel" : "Edit"}</button><button className="icon-button" title="Duplicate" onClick={() => void mutate({ action: "duplicate", id: selected.id }, `${selected.name} duplicated.`)}><Copy size={14} /></button><button className="icon-button danger" title="Delete" onClick={() => void remove()}><Trash2 size={14} /></button></div>
            </header>
            {selected.issues.length ? <div className="creative-issue-strip"><AlertTriangle size={15} /><span><strong>{selected.issues.length} continuity issue{selected.issues.length === 1 ? "" : "s"}</strong>{selected.issues.join(" · ")}</span></div> : null}
            <nav className="creative-detail-tabs">{(["overview", "design", "references", "continuity", "usage", "versions"] as DetailTab[]).map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item === "design" ? (kind === "character" ? "Identity & appearance" : "World design") : item}</button>)}</nav>

            {tab === "overview" ? <div className="creative-tab-panel creative-overview-panel">
              {editing ? <CreativeForm form={activeForm} setForm={setForm} kind={kind} basic onSave={() => void save(activeForm)} /> : <><section><h3>Production definition</h3><p>{selected.description}</p></section><dl><dt>Aliases</dt><dd>{selected.aliases.join(", ") || "None"}</dd><dt>Tags</dt><dd>{selected.tags || "None"}</dd><dt>Script mentions</dt><dd>{selected.usage.scriptMentions}</dd><dt>Primary reference</dt><dd>{selected.referenceUrl ? "Connected" : "Text-only fallback"}</dd></dl></>}
              <section className="creative-merge"><h3><GitMerge size={14} /> Merge a duplicate</h3><div><select value={mergeId} onChange={(event) => setMergeId(event.target.value)}><option value="">Select duplicate…</option>{entities.filter((entity) => entity.id !== selected.id).map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}</select><button disabled={!mergeId} onClick={() => void mutate({ action: "merge", targetId: selected.id, sourceId: mergeId }, "Duplicate merged; names and references are preserved as aliases.")}>Merge</button></div></section>
            </div> : null}

            {tab === "design" ? <div className="creative-tab-panel"><CreativeForm form={activeForm} setForm={setForm} kind={kind} onSave={() => void save(activeForm)} /><section className="creative-variants"><h3>{kind === "character" ? "Appearance variants" : "Environment state variants"}</h3><p>Variants change wardrobe, time, weather, damage, or lighting without replacing the canonical identity.</p>{selected.variants.map((variant) => <article key={variant.id}><strong>{variant.label}</strong><p>{variant.description}</p><small>{variant.scopeIds.length ? `${variant.scopeIds.length} scoped uses` : "Available project-wide"}</small></article>)}<div className="creative-variant-form"><input placeholder={kind === "character" ? "Red expedition jacket" : "Night storm"} value={variantLabel} onChange={(event) => setVariantLabel(event.target.value)} /><textarea placeholder="Describe only what changes from the canonical design." value={variantDescription} onChange={(event) => setVariantDescription(event.target.value)} /><button className="button secondary" onClick={() => void addVariant()} disabled={!variantLabel.trim() || !variantDescription.trim()}><Plus size={14} /> Add variant</button></div></section></div> : null}

            {tab === "references" ? <div className="creative-tab-panel"><div className="creative-reference-grid">{selected.referenceUrls.map((reference, index) => <article key={reference}><img src={reference} alt={`${selected.name} reference ${index + 1}`} /><span>{index === 0 ? "Primary reference" : `Reference ${index + 1}`}</span></article>)}<label className="creative-reference-add"><Upload size={22} /><strong>Add reference</strong><span>Face, full body, profile, wardrobe, expression, pose, or environment angle.</span><input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadReference(event.target.files?.[0])} /></label></div>{selected.asciiVisual ? <details className="text-visual-fallback"><summary>ASCII visual fallback</summary><pre>{selected.asciiVisual}</pre></details> : null}<div className="library-image-prompt"><span>Canonical image prompt</span><p>{selected.imagePrompt}</p><button onClick={() => void navigator.clipboard.writeText(selected.imagePrompt)}><Copy size={13} /> Copy prompt</button></div></div> : null}

            {tab === "continuity" ? <div className="creative-tab-panel"><section className="creative-lock-summary"><span>{selected.continuityLocked ? <Lock size={20} /> : <Unlock size={20} />}</span><div><h3>{selected.continuityLocked ? "Protected from automatic script overwrite" : "Available for script synchronization"}</h3><p>Granular locks are compiled into every matched scene, shot, keyframe, image, and video prompt.</p></div></section><div className="creative-lock-grid">{Object.entries(selected.locks).map(([key, locked]) => <label key={key}><input type="checkbox" checked={locked !== false} onChange={() => void toggleLock(key)} /><span><strong>{key.replace(/([A-Z])/g, " $1")}</strong><small>{locked !== false ? "Preserved during generation" : "May vary by shot or keyframe"}</small></span></label>)}</div></div> : null}

            {tab === "usage" ? <div className="creative-tab-panel"><section className="creative-usage-summary"><article><strong>{selected.usage.scriptMentions}</strong><span>Script mentions</span></article><article><strong>{selected.usage.sceneIds.length}</strong><span>Scenes</span></article><article><strong>{selected.usage.shotIds.length}</strong><span>Shots</span></article><article><strong>{selected.usage.keyframeIds.length}</strong><span>Keyframes</span></article></section><UsageList title="Scenes" ids={selected.usage.sceneIds} names={new Map(data.scenes.map((scene) => [scene.id, scene.title]))} onOpen={openScene} /><UsageList title="Shots" ids={selected.usage.shotIds} names={new Map(data.shots.map((shot) => [shot.id, shot.title]))} onOpen={openShot} /></div> : null}

            {tab === "versions" ? <div className="creative-tab-panel"><section className="creative-version-intro"><History size={18} /><div><h3>Non-destructive history</h3><p>Every manual edit creates a snapshot. Restoring one marks dependent outputs for selective regeneration.</p></div></section><div className="creative-version-list"><article className="active"><span><strong>v{selected.version} Current</strong><small>{selected.updatedAt || "Current project state"}</small></span><em>Active</em></article>{versions.map((version) => <article key={version.id}><span><strong>{version.label}</strong><small>{new Date(version.createdAt).toLocaleString()}</small></span><button onClick={() => void mutate({ action: "restore-version", id: selected.id, versionId: version.id }, `${version.label} restored.`)}>Restore</button></article>)}</div></div> : null}
          </section> : null}
        </div>
      </>}

      {creating ? <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Add ${kind}`}><div className="modal creative-create-modal"><Icon size={22} /><h2>Add {kind}</h2><p>Create the canonical production entity now. You can add references, aliases, variants, and locks next.</p><label className="field-label">Name<input autoFocus className="field" value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void createManual(); }} /></label><div className="modal-actions"><button className="button secondary" onClick={() => setCreating(false)}>Cancel</button><button className="button primary" disabled={!newName.trim() || Boolean(busy)} onClick={() => void createManual()}><Plus size={14} /> Create</button></div></div></div> : null}
    </main>
  );
}

function CreativeForm({ form, setForm, kind, basic = false, onSave }: { form: ReturnType<typeof formFor>; setForm: React.Dispatch<React.SetStateAction<ReturnType<typeof formFor> | null>>; kind: Kind; basic?: boolean; onSave: () => void }) {
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => current ? { ...current, [key]: event.target.value } : current) });
  return <div className="creative-edit-form"><div className="creative-form-grid"><label>Name<input {...field("name")} /></label>{kind === "character" ? <label>Role<input {...field("role")} /></label> : null}<label className="wide">Description<textarea {...field("description")} /></label><label>Aliases<input {...field("aliases")} placeholder="Aria, Captain Aria" /></label><label>Tags<input {...field("tags")} placeholder="lead, explorer" /></label>{!basic && kind === "character" ? <><label className="wide">Permanent identity<textarea {...field("identity")} /></label><label className="wide">Base appearance and wardrobe<textarea {...field("appearance")} /></label><label className="wide">Relationships and performance<textarea {...field("relationships")} /></label></> : null}{!basic && kind === "environment" ? <><label className="wide">Stable geography and architecture<textarea {...field("geography")} /></label><label className="wide">Atmosphere, lighting and weather<textarea {...field("atmosphere")} /></label><label className="wide">Recurring props and spatial anchors<textarea {...field("recurringProps")} /></label></> : null}{!basic ? <label className="wide">Canonical generation prompt<textarea {...field("imagePrompt")} /></label> : null}</div><button className="button primary" onClick={onSave}><Check size={14} /> Save and update continuity</button></div>;
}

function UsageList({ title, ids, names, onOpen }: { title: string; ids: string[]; names: Map<string, string>; onOpen: (id: string) => void }) {
  return <section className="creative-usage-list"><h3>{title}</h3>{ids.length ? ids.map((id) => <button key={id} onClick={() => onOpen(id)}><Link2 size={13} /><span>{names.get(id) || id}</span><ArrowRight size={13} /></button>) : <p>No linked {title.toLocaleLowerCase()} yet.</p>}</section>;
}
