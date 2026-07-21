"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  KeyRound,
  Layers3,
  LoaderCircle,
  Lock,
  MoreHorizontal,
  Music2,
  Pause,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Upload,
  UserRound,
  WandSparkles,
  X,
} from "lucide-react";
import type { Job, Project, StudioData } from "@/lib/types";
import type { Screen } from "./AppShell";
import { ProjectTabs } from "./ProjectTabs";
import { CreativeEntityWorkspace } from "./CreativeEntityWorkspace";

type AiProviderOption = {
  id: "openai" | "gemini" | "openrouter" | "groq" | "ollama" | "pixazo";
  label: string;
  configured: boolean;
  models: string[];
  defaultModel: string;
  supportsVision: boolean;
  supportsText?: boolean;
  supportsImage?: boolean;
  supportsVideo?: boolean;
  supportsAudio?: boolean;
  detail: string;
  baseUrl?: string;
  local?: boolean;
  cost?: string;
};

export function NewProject({
  onCreated,
  onCancel,
}: {
  onCreated: (project: Project) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("The Last Explorer");
  const [description, setDescription] = useState(
    "A lone explorer discovers a forgotten observatory hidden deep in the mountains.",
  );
  const [ratio, setRatio] = useState("16:9");
  const [fps, setFps] = useState(24);
  const [start, setStart] = useState("idea");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setLoading(true);
    setError("");
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, ratio, fps }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? "Unable to create project");
      setLoading(false);
      return;
    }
    onCreated(body);
  }

  return (
    <main className="new-project-page">
      <section className="new-project-form">
        <button className="back-button" onClick={onCancel}>
          <ArrowLeft size={16} /> Back to home
        </button>
        <div className="page-heading">
          <div>
            <h1>Create a new project</h1>
            <p>Turn an idea into a production-ready visual story.</p>
          </div>
        </div>
        <label className="field-label">
          Project title
          <input
            className="field"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
          />
          <small>{title.length}/120</small>
        </label>
        <p className="field-title">Start with</p>
        <div className="option-grid">
          {[
            {
              id: "idea",
              icon: Sparkles,
              name: "An idea",
              detail: "Describe your story",
            },
            {
              id: "script",
              icon: FileText,
              name: "A script",
              detail: "Paste or upload",
            },
            {
              id: "media",
              icon: Upload,
              name: "Existing media",
              detail: "Use your footage",
            },
          ].map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                className={`option-card ${start === option.id ? "selected" : ""}`}
                onClick={() => setStart(option.id)}
              >
                <Icon size={20} />
                <strong>{option.name}</strong>
                <span>{option.detail}</span>
              </button>
            );
          })}
        </div>
        <label className="field-label">
          Tell us what you want to create
          <textarea
            className="field textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <small>{description.length}/1000</small>
        </label>
        <p className="field-title">Video format</p>
        <div className="format-grid">
          {["16:9", "9:16", "1:1", "4:5"].map((format) => (
            <button
              key={format}
              className={`format-option ${ratio === format ? "selected" : ""}`}
              onClick={() => setRatio(format)}
            >
              <span
                className={`ratio-icon ratio-${format.replace(":", "-")}`}
              />{" "}
              <strong>{format}</strong>
              <small>
                {format === "16:9"
                  ? "Widescreen"
                  : format === "9:16"
                    ? "Portrait"
                    : format === "1:1"
                      ? "Square"
                      : "Social"}
              </small>
            </button>
          ))}
        </div>
        <div className="form-row">
          <label className="field-label compact">
            Frame rate
            <select
              className="field"
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
            >
              <option>24</option>
              <option>25</option>
              <option>30</option>
              <option>60</option>
            </select>
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button primary wide create-button"
          onClick={submit}
          disabled={
            loading || title.trim().length < 2 || description.trim().length < 10
          }
        >
          {loading ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <Sparkles size={18} />
          )}{" "}
          {loading ? "Creating project…" : "Create project"}
          <ArrowRight size={17} />
        </button>
      </section>
      <aside className="new-project-preview">
        <div className="preview-card">
          <span className="preview-label">Project preview</span>
          <img
            src="/media/last-explorer.png"
            alt="Explorer approaching a cabin in an alpine valley"
          />
          <div className="preview-title">
            <h2>{title || "Untitled project"}</h2>
            <p>Adventure · Mystery · Cinematic</p>
          </div>
        </div>
        <div className="preview-tip">
          <WandSparkles size={22} />
          <div>
            <strong>Human directs, AI assists</strong>
            <p>
              Every generated result becomes a reviewable variant. Approved work
              is never overwritten.
            </p>
          </div>
        </div>
      </aside>
    </main>
  );
}

export function ProjectOverview({
  data,
  setScreen,
}: {
  data: StudioData;
  setScreen: (screen: Screen) => void;
}) {
  const p = data.activeProject;
  return (
    <main className="page-pad overview-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Project overview</p>
          <h1>{p.title}</h1>
          <p>{p.description}</p>
        </div>
        <div className="heading-actions">
          <button
            className="button secondary"
            onClick={() => setScreen("settings")}
          >
            Project settings
          </button>
          <button
            className="button primary"
            onClick={() => setScreen("editor")}
          >
            <Film size={16} /> Open editor
          </button>
        </div>
      </div>
      <div className="overview-hero">
        <img src={p.thumbnail} alt="The Last Explorer project artwork" />
        <div className="overview-hero-copy">
          <span className="status-badge in_progress">In progress</span>
          <h2>Animatic review in progress</h2>
          <p>
            2 shots need creative review before this project is ready for final
            render.
          </p>
          <button
            className="button primary"
            onClick={() => setScreen("storyboards")}
          >
            Review storyboards <ArrowRight size={16} />
          </button>
        </div>
      </div>
      <div className="metric-strip">
        <Metric label="Storyboards" value={String(data.storyboards.length)} />
        <Metric label="Shots" value={String(data.shots.length)} />
        <Metric label="Runtime" value="02:15" />
        <Metric label="Format" value={`${p.ratio} · ${p.fps} fps`} />
      </div>
      <div className="overview-columns">
        <section>
          <div className="section-heading">
            <h2>Production status</h2>
          </div>
          <div className="status-list">
            <StatusRow
              icon={FileText}
              title="Script"
              detail={`Version ${data.script.version} approved`}
              state="Complete"
            />
            <StatusRow
              icon={Film}
              title="Storyboard"
              detail={`${data.shots.length} shots across ${data.storyboards.length} sequences`}
              state="In review"
            />
            <StatusRow
              icon={Layers3}
              title="Animatic"
              detail="1 shot needs review"
              state="68%"
            />
            <StatusRow
              icon={Upload}
              title="Final render"
              detail="Locks required before render"
              state="Blocked"
            />
          </div>
        </section>
        <section>
          <div className="section-heading">
            <h2>Recent activity</h2>
          </div>
          <div className="activity-list">
            {data.activities.map((a) => (
              <div key={a.id}>
                <span className="activity-icon">
                  <Check size={14} />
                </span>
                <div>
                  <strong>{a.action}</strong>
                  <p>{a.detail}</p>
                </div>
                <small>Recently</small>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}
function StatusRow({
  icon: Icon,
  title,
  detail,
  state,
}: {
  icon: typeof Film;
  title: string;
  detail: string;
  state: string;
}) {
  return (
    <button>
      <span className="status-row-icon">
        <Icon size={18} />
      </span>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <span className="status-row-state">{state}</span>
      <ArrowRight size={15} />
    </button>
  );
}

export function ScriptWorkspace({
  data,
  onRefresh,
  setScreen,
}: {
  data: StudioData;
  onRefresh: () => Promise<void>;
  setScreen: (screen: Screen) => void;
}) {
  const [content, setContent] = useState(data.script.content);
  const [saveState, setSaveState] = useState("All changes saved");
  const [showGenerator, setShowGenerator] = useState(false);
  const [prompt, setPrompt] = useState(data.activeProject.description || "");
  const [reference, setReference] = useState(data.referenceClip);
  const [aiState, setAiState] = useState<
    "idle" | "script" | "upload" | "setup"
  >("idle");
  const [aiError, setAiError] = useState("");
  const [aiNotice, setAiNotice] = useState("");
  const [providers, setProviders] = useState<AiProviderOption[]>([]);
  const [provider, setProvider] = useState<AiProviderOption["id"]>("ollama");
  const [model, setModel] = useState("");

  useEffect(() => {
    fetch("/api/ai/providers")
      .then(async (response) =>
        response.ok ? response.json() : { providers: [] },
      )
      .then((body) => {
        const list = (body.providers as AiProviderOption[]).filter((item) => item.supportsText !== false);
        setProviders(list);
        const initial =
          list.find((item) => item.id === body.preferences?.defaultProvider && item.configured) ||
          list.find((item) => item.id === "ollama" && item.configured) ||
          list.find((item) => item.configured) ||
          list[0];
        if (initial) {
          setProvider(initial.id);
          setModel(initial.defaultModel);
        }
      })
      .catch(() => setAiError("Unable to load AI providers."));
  }, []);
  const selectedProvider = providers.find((item) => item.id === provider);

  useEffect(() => {
    if (content === data.script.content) return;
    const timer = setTimeout(async () => {
      const response = await fetch(`/api/projects/${data.activeProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "script", content }),
      });
      setSaveState(response.ok ? "Saved just now" : "Save failed — retrying");
      if (response.ok) await onRefresh();
    }, 700);
    return () => clearTimeout(timer);
  }, [content, data.activeProject.id, data.script.content, onRefresh]);

  async function generate() {
    setAiState("script");
    setAiError("");
    setAiNotice("");
    const response = await fetch("/api/ai/script", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        prompt,
        title: data.activeProject.title,
        ratio: data.activeProject.ratio,
        duration: data.activeProject.duration || 60,
        provider,
        model,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setAiState("idle");
      setAiError(body.error || "Unable to generate the script.");
      return;
    }
    setContent(body.script);
    setSaveState("AI script saved");
    setShowGenerator(false);
    setAiNotice(`Script generated with ${body.model}. Extracting characters and environments…`);
    await createCreativeSetup(body.script, true);
  }

  async function uploadReference(file?: File) {
    if (!file) return;
    setAiState("upload");
    setAiError("");
    setAiNotice("");
    const form = new FormData();
    form.append("projectId", data.activeProject.id);
    form.append("reference", file);
    const response = await fetch("/api/ai/reference", {
      method: "POST",
      body: form,
    });
    const body = await response.json();
    setAiState("idle");
    if (!response.ok) {
      setAiError(body.error || "Unable to upload the reference.");
      return;
    }
    setReference(body);
    setAiNotice(
      file.type.startsWith("video/")
        ? "Reference clip uploaded; Viz 360 extracted a still for visual analysis."
        : "Reference image uploaded.",
    );
    await onRefresh();
  }

  async function createCreativeSetup(scriptOverride = content, automatic = false) {
    setAiState("setup");
    setAiError("");
    setAiNotice("");
    // Creative extraction is a background task. Move to the result surface
    // immediately so users see progress and can continue navigating.
    setScreen("characters");
    const response = await fetch("/api/ai/creative-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        script: scriptOverride,
        provider,
        model,
      }),
    });
    const body = await response.json();
    setAiState("idle");
    if (!response.ok) {
      setAiError(`${automatic ? "The script was saved, but automatic production design failed. " : ""}${body.error || "Unable to create characters and environments."}`);
      return;
    }
    setAiNotice(
      `${automatic ? "Script ready. " : ""}Synchronized ${body.charactersSaved ?? body.characters.length} characters and ${body.backgroundsSaved ?? body.backgrounds.length} environments with ${body.model}${body.usedReference ? " using the visual reference" : " from the screenplay"}.`,
    );
    await onRefresh();
  }
  async function breakIntoScenes() {
    setAiState("setup");
    setAiError("");
    const response = await fetch("/api/ai/scenes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        script: content,
        title: data.activeProject.title,
        ratio: data.activeProject.ratio,
        provider,
        model,
      }),
    });
    const body = await response.json();
    setAiState("idle");
    if (!response.ok) {
      setAiError(body.error || "Unable to create scenes.");
      return;
    }
    await onRefresh();
    setScreen("overview");
  }

  return (
    <main className="project-workspace script-workspace">
      <div className="workspace-title">
        <div>
          <p>Script workspace</p>
          <h1>{data.activeProject.title}</h1>
          <span>
            {saveState} · Version {data.script.version}
          </span>
        </div>
        <div>
          <button className="button secondary">
            <Clock3 size={15} /> Version history
          </button>
          <button
            className="button primary"
            onClick={() => setShowGenerator(true)}
          >
            <WandSparkles size={16} />{" "}
            {content.trim() ? "AI co-writer" : "Create script with AI"}
          </button>
        </div>
      </div>
      <ProjectTabs active="script" setScreen={setScreen} />
      {selectedProvider && !selectedProvider.configured && (
        <div className="ai-config-banner">
          <CircleAlert size={17} />
          <span>
            <strong>{selectedProvider.label} is not connected.</strong>{" "}
            {selectedProvider.detail}. Add its configuration in{" "}
            <code>.env.local</code>, then restart Viz 360.
          </span>
        </div>
      )}
      {(aiError || aiNotice) && (
        <div
          className={aiError ? "ai-feedback error" : "ai-feedback"}
          role="status"
        >
          {aiError || aiNotice}
        </div>
      )}
      <div className="script-layout">
        <section className="script-editor-panel">
          <div className="script-toolbar">
            <div>
              <button className="tool-tab active">Screenplay</button>
              <button className="tool-tab">Outline</button>
            </div>
            <div>
              <button title="Scene heading">Scene</button>
              <button title="Action">Action</button>
              <button title="Character">Character</button>
              <button title="Dialogue">Dialogue</button>
            </div>
            <span>Page 1 of 1</span>
          </div>
          {!content.trim() ? (
            <div className="empty-script">
              <WandSparkles size={28} />
              <h2>Start with a story prompt</h2>
              <p>
                Describe your video idea and Viz 360 will write an editable
                screenplay. Viz 360 will automatically extract characters and
                environments; a reference clip can strengthen visual continuity.
              </p>
              <button
                className="button primary"
                onClick={() => setShowGenerator(true)}
              >
                <Sparkles size={16} /> Create script with AI
              </button>
            </div>
          ) : (
            <textarea
              className="script-editor"
              aria-label="Script editor"
              value={content}
              onChange={(e) => {
                setSaveState("Saving…");
                setContent(e.target.value);
              }}
            />
          )}
        </section>
        <aside className="script-inspector">
          <div className="inspector-tabs">
            <button className="active">AI setup</button>
            <button>Context</button>
          </div>
          <InspectorGroup title="AI provider">
            <label className="field-label compact">
              Provider
              <select
                className="field"
                value={provider}
                onChange={(event) => {
                  const next = providers.find(
                    (item) => item.id === event.target.value,
                  );
                  if (next) {
                    setProvider(next.id);
                    setModel(next.defaultModel);
                  }
                }}
              >
                {providers.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    disabled={!item.configured}
                  >
                    {item.label} — {item.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label compact">
              Model
              <select
                className="field"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              >
                {(selectedProvider?.models ?? []).map((item) => (
                  <option key={item} value={item}>{item}{item === "gemini-3.1-pro-preview" ? " · paid API quota required" : ""}</option>
                ))}
              </select>
            </label>
            <p>{selectedProvider?.detail || "Loading available providers…"}</p>
          </InspectorGroup>
          <InspectorGroup title="Visual continuity reference">
            <p>
              Optional: add one image or clip to anchor character appearance and
              environment continuity. Script-only extraction works without it.
            </p>
            <label className="reference-upload">
              {aiState === "upload" ? <LoaderCircle className="spin" size={15} /> : <Upload size={15} />}
              <span>{aiState === "upload" ? "Analyzing reference…" : "Upload reference image or clip"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                disabled={aiState !== "idle"}
                onChange={(event) => void uploadReference(event.target.files?.[0])}
              />
            </label>
            {reference && (
              <div className="reference-ready">
                <img src={reference.previewUrl} alt="Continuity reference preview" />
                <span>
                  <strong>{reference.originalName}</strong>
                  <small>{reference.mimeType}</small>
                </span>
              </div>
            )}
            <button
              className="inspector-action primary-action"
              onClick={() => void createCreativeSetup()}
              disabled={!content.trim() || aiState !== "idle" || !selectedProvider?.configured}
            >
              <Sparkles size={16} />
              <span>{aiState === "setup" ? "Building continuity…" : "Create characters & environments"}</span>
              <ArrowRight size={14} />
            </button>
          </InspectorGroup>
          <InspectorGroup title="Scenes">
            <p>
              Turn the current script into ordered scenes. Each scene will later
              own its shots.
            </p>
            <button
              className="inspector-action primary-action"
              onClick={breakIntoScenes}
              disabled={!content.trim() || aiState !== "idle"}
            >
              <Film size={16} />
              <span>
                {aiState === "setup"
                  ? "Creating scenes…"
                  : "Break project into scenes"}
              </span>
              <ArrowRight size={14} />
            </button>
          </InspectorGroup>
          <InspectorGroup title="AI production tools">
            <ActionButton icon={Music2} label="Draft audio direction" />
          </InspectorGroup>
        </aside>
      </div>
      {showGenerator && (
        <div className="modal-backdrop">
          <div className="modal">
            <button
              className="modal-close"
              onClick={() => setShowGenerator(false)}
            >
              <X size={17} />
            </button>
            <span className="modal-icon">
              <WandSparkles size={20} />
            </span>
            <h2>
              {content.trim()
                ? "Generate a script variant"
                : "Create your first script"}
            </h2>
            <p>
              Describe the story, genre, characters, and key moment you want to
              see. The result stays fully editable.
            </p>
            <label className="field-label">
              Creative direction
              <textarea
                className="field textarea"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </label>
            {aiError && <p className="form-error">{aiError}</p>}
            <div className="modal-actions">
              <button
                className="button secondary"
                onClick={() => setShowGenerator(false)}
              >
                Cancel
              </button>
              <button
                className="button primary"
                onClick={generate}
                disabled={
                  aiState === "script" ||
                  prompt.trim().length < 12 ||
                  !selectedProvider?.configured
                }
              >
                {aiState === "script" ? (
                  <LoaderCircle className="spin" size={16} />
                ) : (
                  <Sparkles size={16} />
                )}{" "}
                {aiState === "script" ? "Writing…" : "Generate script"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function InspectorGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="inspector-group">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
function ActionButton({
  icon: Icon,
  label,
}: {
  icon: typeof Film;
  label: string;
}) {
  return (
    <button className="inspector-action">
      <Icon size={16} />
      <span>{label}</span>
      <ArrowRight size={14} />
    </button>
  );
}

export function StoryboardBoard({
  data,
  setScreen,
  selectedSequenceId,
  onSelectSequence,
  onRefresh,
}: {
  data: StudioData;
  setScreen: (screen: Screen) => void;
  selectedSequenceId: string;
  onSelectSequence: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState("");
  const visible = data.storyboards.filter(
    (sequence) =>
      sequence.title.toLowerCase().includes(query.toLowerCase()) &&
      !hiddenIds.includes(sequence.id),
  );
  async function generateAll() {
    setGenerating(true);
    setNotice("");
    const response = await fetch("/api/ai/storyboards", {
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
      setNotice(body.error || "Unable to create sequences.");
      return;
    }
    setNotice(
      `${body.sequenceCount} sequences created with ${body.provider}/${body.model}.`,
    );
    await onRefresh();
  }
  if (!data.storyboards.length)
    return (
      <main className="page-pad storyboard-page">
        <div className="empty-sequences">
          <WandSparkles size={30} />
          <h1>Create your story structure</h1>
          <p>
            Generate an editable script first, then Viz 360 will break it into
            ordered sequences.
          </p>
          <button
            className="button primary"
            onClick={() => setScreen("script")}
          >
            <Sparkles size={16} /> Create a script using AI
          </button>
        </div>
      </main>
    );
  return (
    <main className="page-pad storyboard-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Project view</p>
          <h1>{data.activeProject.title}</h1>
          <p>
            {data.storyboards.length} sequences · {data.activeProject.ratio} ·{" "}
            {data.activeProject.fps} fps
          </p>
        </div>
        <button className="button primary">
          <Plus size={16} /> New sequence
        </button>
      </div>
      {notice && <p className="ai-feedback">{notice}</p>}
      <div className="board-toolbar">
        <label className="search-box">
          <Search size={16} />
          <input
            placeholder="Find a sequence"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="segmented">
          <button
            className={view === "grid" ? "active" : ""}
            onClick={() => setView("grid")}
          >
            Grid
          </button>
          <button
            className={view === "list" ? "active" : ""}
            onClick={() => setView("list")}
          >
            List
          </button>
        </div>
        <button
          className="button secondary"
          onClick={generateAll}
          disabled={generating || data.script.content.trim().length < 40}
        >
          {generating ? (
            <LoaderCircle className="spin" size={15} />
          ) : (
            <Sparkles size={15} />
          )}{" "}
          {generating ? "Creating sequences…" : "Create sequences"}
        </button>
      </div>
      <div className={`shot-board ${view}`}>
        {visible.map((sequence, index) => {
          const settings = readShotSettings(sequence.settings);
          return (
            <article
              key={sequence.id}
              className={`shot-card ${selectedSequenceId === sequence.id ? "selected" : ""}`}
              onClick={() => onSelectSequence(sequence.id)}
              onDoubleClick={() => {
                onSelectSequence(sequence.id);
                setScreen("editor");
              }}
            >
              <div className="shot-image text-frame">
                <div className="script-frame">
                  <strong>Sequence script</strong>
                  <p>
                    {String(settings.scriptExcerpt || sequence.description)}
                  </p>
                </div>
                <span className="shot-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="shot-hover">
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectSequence(sequence.id);
                      setScreen("editor");
                    }}
                  >
                    <Film size={15} /> Open
                  </button>
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      void navigator.clipboard.writeText(
                        String(settings.visualPrompt || sequence.description),
                      );
                      setNotice("Sequence visual prompt copied.");
                    }}
                  >
                    <Copy size={15} /> Copy prompt
                  </button>
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      setHiddenIds([...hiddenIds, sequence.id]);
                    }}
                  >
                    <EyeOff size={15} /> Hide
                  </button>
                </div>
              </div>
              <div className="shot-card-body">
                <div>
                  <h3>{sequence.title}</h3>
                  <p>{sequence.description}</p>
                  <button
                    className="copy-prompt"
                    onClick={(event) => {
                      event.stopPropagation();
                      void navigator.clipboard.writeText(
                        String(settings.visualPrompt || sequence.description),
                      );
                      setNotice("Sequence visual prompt copied.");
                    }}
                  >
                    Copy visual prompt
                  </button>
                </div>
                <div className="shot-meta">
                  <span>{Number(settings.duration || 0).toFixed(0)} sec</span>
                  <span className="shot-status draft">Ready</span>
                  <span>Double-click to open</span>
                </div>
              </div>
            </article>
          );
        })}
        <button className="new-shot-card">
          <Plus size={24} />
          <strong>New sequence</strong>
          <span>Create a new sequence</span>
        </button>
      </div>
      {hiddenIds.length > 0 && (
        <button className="restore-hidden" onClick={() => setHiddenIds([])}>
          <Eye size={15} /> Restore {hiddenIds.length} hidden sequence
          {hiddenIds.length > 1 ? "s" : ""}
        </button>
      )}
    </main>
  );
}

function readShotSettings(value: string) {
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function SequenceWorkspace({
  data,
  sequenceId,
  onRefresh,
  setScreen,
}: {
  data: StudioData;
  sequenceId: string;
  onRefresh: () => Promise<void>;
  setScreen: (screen: Screen) => void;
}) {
  const sequence =
    data.storyboards.find((item) => item.id === sequenceId) ??
    data.storyboards[0];
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  if (!sequence)
    return (
      <main className="page-pad">
        <div className="empty-sequences">
          <h1>No sequence selected</h1>
          <button
            className="button primary"
            onClick={() => setScreen("overview")}
          >
            Back to project
          </button>
        </div>
      </main>
    );
  const settings = readShotSettings(sequence.settings);
  const keyframes = data.shots.filter(
    (shot) => shot.storyboardId === sequence.id,
  );
  async function createAnimatic() {
    setCreating(true);
    setNotice("");
    const response = await fetch("/api/ai/animatic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        storyboardId: sequence.id,
        title: sequence.title,
        script: String(settings.scriptExcerpt || sequence.description),
      }),
    });
    const body = await response.json();
    setCreating(false);
    if (!response.ok) {
      setNotice(body.error || "Unable to create text animatic.");
      return;
    }
    setNotice(
      `${body.keyframeCount} textual keyframes created with ${body.provider}/${body.model}.`,
    );
    await onRefresh();
  }
  return (
    <main className="sequence-workspace">
      <div className="sequence-heading">
        <div>
          <button className="back-button" onClick={() => setScreen("overview")}>
            <ArrowLeft size={15} /> Back to project
          </button>
          <p>Projects / {data.activeProject.title} / Sequences</p>
          <h1>
            {sequence.title} <span>Sequence</span>
          </h1>
          <small>
            {Number(settings.duration || 0).toFixed(0)} sec ·{" "}
            {data.activeProject.ratio} · {data.activeProject.fps} fps
          </small>
        </div>
        <button
          className="button primary"
          onClick={createAnimatic}
          disabled={creating}
        >
          {creating ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <WandSparkles size={16} />
          )}{" "}
          {creating ? "Creating animatic…" : "Create text animatic"}
        </button>
      </div>
      {notice && <p className="ai-feedback">{notice}</p>}
      <div className="sequence-layout">
        <section className="sequence-script">
          <div className="sequence-tabs">
            <button className="active">Sequence script</button>
            <button>Keyframes ({keyframes.length})</button>
          </div>
          <article>
            <p className="script-label">Covered script</p>
            <pre>{String(settings.scriptExcerpt || sequence.description)}</pre>
            <p className="script-label">Visual prompt</p>
            <textarea
              readOnly
              value={String(settings.visualPrompt || sequence.description)}
            />
            <button
              className="copy-prompt"
              onClick={() =>
                void navigator.clipboard.writeText(
                  String(settings.visualPrompt || sequence.description),
                )
              }
            >
              Copy full visual prompt
            </button>
          </article>
        </section>
        <aside className="sequence-inspector">
          <h3>Sequence details</h3>
          <p>{sequence.description}</p>
          <dl>
            <dt>Keyframes</dt>
            <dd>{keyframes.length}</dd>
            <dt>State</dt>
            <dd>{keyframes.length ? "Text animatic ready" : "Script ready"}</dd>
          </dl>
          <button
            className="inspector-action primary-action"
            onClick={createAnimatic}
            disabled={creating}
          >
            <Sparkles size={16} /> Auto-create animatic
          </button>
        </aside>
      </div>
      <section className="text-timeline">
        <div className="timeline-title">
          <h2>Animatic timeline</h2>
          <span>
            {keyframes.length
              ? "Textual keyframes"
              : "Create an animatic to add keyframes"}
          </span>
        </div>
        {keyframes.length ? (
          <div className="text-keyframes">
            {keyframes.map((frame, index) => (
              <article key={frame.id}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{frame.title}</strong>
                  <p>{frame.description}</p>
                  <small>
                    {frame.camera} · {frame.movement} · {frame.lens} ·{" "}
                    {frame.duration.toFixed(1)} sec
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="timeline-empty">
            <WandSparkles size={24} />
            <p>
              Generate a text animatic to break this sequence into detailed
              keyframes.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

export function LibraryScreen({
  data,
  mode,
  setScreen,
  onRefresh,
  onSelectScene,
  onSelectShot,
}: {
  data: StudioData;
  mode: "assets" | "characters" | "backgrounds" | "styles";
  setScreen?: (screen: Screen) => void;
  onRefresh?: () => Promise<void>;
  onSelectScene?: (id: string) => void;
  onSelectShot?: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState<AiProviderOption | null>(null);
  const configs = {
    assets: {
      title: "Asset library",
      detail:
        "Images, video, audio, and generated media used across this project.",
      icon: ImageIcon,
    },
    characters: {
      title: "Character library",
      detail: "Continuity-ready people, roles, references, and locked traits.",
      icon: UserRound,
    },
    backgrounds: {
      title: "Background library",
      detail:
        "Reusable environments, lighting, palette, props, and atmosphere.",
      icon: ImageIcon,
    },
    styles: {
      title: "Visual styles",
      detail:
        "Project-wide rendering, camera, texture, color, and motion language.",
      icon: Palette,
    },
  } as const;
  const config = configs[mode];
  const items: Array<{ id: string; title: string; detail: string; description: string; tags: string; asciiVisual: string; imagePrompt: string; referenceUrl: string }> =
    mode === "characters"
      ? data.characters.map((c) => ({
          id: c.id,
          title: c.name,
          detail: c.role,
          description: c.description,
          tags: c.tags,
          asciiVisual: c.asciiVisual,
          imagePrompt: c.imagePrompt,
          referenceUrl: c.referenceUrl,
        }))
      : mode === "backgrounds"
        ? data.backgrounds.map((b) => ({
            id: b.id,
            title: b.name,
            detail: "Continuity locked",
            description: b.description,
            tags: b.tags,
            asciiVisual: b.asciiVisual,
            imagePrompt: b.imagePrompt,
            referenceUrl: b.referenceUrl,
          }))
        : mode === "styles"
          ? [
              {
                id: "style_1",
                title: "Cinematic expedition",
                detail: "Project default",
                description:
                  "Painterly realism, cool alpine shadows, restrained ember highlights, slow deliberate camera language.",
                tags: "cinematic,painterly,24mm",
                asciiVisual: "",
                imagePrompt: "",
                referenceUrl: "",
              },
            ]
          : [
              {
                id: "asset_1",
                title: "Last Explorer keyframe",
                detail: "Image · 2048×1152",
                description: "Approved keyframe used by 02 The Arrival.",
                tags: "approved,keyframe",
                asciiVisual: "", imagePrompt: "", referenceUrl: "",
              },
              {
                id: "asset_2",
                title: "Ambient Score.mp3",
                detail: "Audio · 02:15",
                description:
                  "Project-wide music bed with a restrained alpine motif.",
                tags: "music,approved",
                asciiVisual: "", imagePrompt: "", referenceUrl: "",
              },
              {
                id: "asset_3",
                title: "Wind Through Pines.wav",
                detail: "Audio · 00:44",
                description: "Loopable valley ambience used by 3 shots.",
                tags: "sfx,ambience",
                asciiVisual: "", imagePrompt: "", referenceUrl: "",
              },
            ];
  const selectedItem = items.find((item) => item.id === selectedId);
  const creativeMode = mode === "characters" || mode === "backgrounds";
  const runningCreativeJob = data.jobs.find((job) => {
    if (["completed", "failed", "cancelled", "paused"].includes(job.status)) return false;
    try { return JSON.parse(job.inputSnapshot || "{}").source === "script"; }
    catch { return false; }
  });
  const busy = generating || Boolean(runningCreativeJob);

  useEffect(() => {
    if (!creativeMode) return;
    fetch("/api/ai/providers", { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => {
        const providers = (body.providers as AiProviderOption[]).filter((item) => item.supportsText !== false && item.configured);
        setProvider(providers.find((item) => item.id === body.preferences?.defaultProvider) || providers.find((item) => item.id === "ollama") || providers[0] || null);
      })
      .catch(() => setError("Unable to load an AI provider."));
  }, [creativeMode]);

  async function autoCreate() {
    if (!provider || !data.script.content.trim()) return;
    setGenerating(true);
    setError("");
    const response = await fetch("/api/ai/creative-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, script: data.script.content, provider: provider.id, model: provider.defaultModel }),
    });
    const body = await response.json();
    setGenerating(false);
    if (!response.ok) setError(body.error || "Unable to create the production design.");
    await onRefresh?.();
  }

  async function uploadEntity(file?: File) {
    if (!file || !creativeMode) return;
    setUploading(true);
    setError("");
    const form = new FormData();
    form.append("projectId", data.activeProject.id);
    form.append("media", file);
    const mediaResponse = await fetch("/api/media", { method: "POST", body: form });
    const media = await mediaResponse.json();
    if (!mediaResponse.ok) {
      setUploading(false);
      setError(media.error || "Unable to upload this reference.");
      return;
    }
    const response = await fetch("/api/creative-entities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        projectId: data.activeProject.id,
        kind: mode === "characters" ? "character" : "environment",
        name: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        referenceUrl: media.previewUrl,
      }),
    });
    const body = await response.json();
    setUploading(false);
    if (!response.ok) setError(body.error || "Unable to create this reference card.");
    else setSelectedId(body.id);
    await onRefresh?.();
  }
  if (creativeMode) return <CreativeEntityWorkspace data={data} mode={mode} setScreen={setScreen} onRefresh={onRefresh} onSelectScene={onSelectScene} onSelectShot={onSelectShot} />;
  const legacyMode = mode as "assets" | "characters" | "backgrounds" | "styles";
  return (
    <main className="page-pad library-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Creative setup</p>
          <h1>{config.title}</h1>
          <p>{config.detail}</p>
        </div>
        {creativeMode ? <label className="button primary upload-button">
          <Upload size={16} /> {uploading ? "Importing…" : `Upload ${mode === "characters" ? "character" : "environment"}`}
          <input hidden type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { void uploadEntity(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </label> : <button className="button primary"><Plus size={16} /> Add new</button>}
      </div>
      {setScreen && (legacyMode === "characters" || legacyMode === "backgrounds") && (
        <ProjectTabs
          active={legacyMode === "characters" ? "characters" : "environments"}
          setScreen={setScreen}
        />
      )}
      {error ? <div className="ai-feedback error" role="alert">{error}</div> : null}
      {creativeMode && busy ? <section className="creative-generation-state" aria-live="polite">
        <LoaderCircle className="spin" size={24} />
        <div><strong>Creating continuity-ready {mode === "characters" ? "characters" : "environments"}…</strong><p>You can keep working elsewhere. This background job will remain in the generation queue.</p></div>
        {runningCreativeJob ? <span>{runningCreativeJob.progress}%</span> : null}
      </section> : null}
      <div className="library-toolbar">
        <label className="search-box">
          <Search size={16} />
          <input placeholder={`Search ${mode}`} />
        </label>
        <button className="button secondary">
          All tags <ChevronDown size={14} />
        </button>
        <button className="button secondary">
          Recently updated <ChevronDown size={14} />
        </button>
      </div>
      {creativeMode && !items.length && !busy ? <section className="creative-empty-state">
        <config.icon size={30} />
        <h2>{mode === "characters" ? "Create the cast" : "Create the world"}</h2>
        <p>{data.script.content.trim()
          ? `Extract ${mode === "characters" ? "characters, appearance, wardrobe, and roles" : "locations, geography, lighting, props, and atmosphere"} from the current script.`
          : "Create a script first so Viz 360 has the context needed for consistent production design."}</p>
        <div>
          <button className="button primary" disabled={!data.script.content.trim() || !provider} onClick={() => void autoCreate()}><Sparkles size={15} /> Auto-create from script</button>
          <label className="button secondary upload-button"><Upload size={15} /> Upload reference<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadEntity(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
          {!data.script.content.trim() && setScreen ? <button className="button secondary" onClick={() => setScreen("script")}><FileText size={15} /> Create script</button> : null}
        </div>
      </section> : <div className="library-grid">
        {items.map((item, index) => (
          <article className="library-card" key={item.id} tabIndex={0} role="button" onClick={() => setSelectedId(item.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSelectedId(item.id); }}>
            <div
              className={`library-media media-${mode}`}
              style={
                item.referenceUrl
                  ? { backgroundImage: `url(${item.referenceUrl})` }
                  : mode !== "assets" || index === 0
                    ? { backgroundImage: "url(/media/last-explorer.png)" }
                  : undefined
              }
            >
              <config.icon size={26} />
            </div>
            <div>
              <div className="library-card-title">
                <h3>{item.title}</h3>
                <MoreHorizontal size={16} />
              </div>
              <p className="library-detail">{item.detail}</p>
              <p>{item.description}</p>
              {item.asciiVisual ? <details className="text-visual-fallback"><summary>ASCII concept</summary><pre>{item.asciiVisual}</pre></details> : null}
              {item.imagePrompt ? <div className="library-image-prompt"><span>Image-generation prompt</span><p>{item.imagePrompt}</p><button onClick={() => void navigator.clipboard.writeText(item.imagePrompt)}><Copy size={13} /> Copy prompt</button></div> : null}
              <div className="tag-row">
                {item.tags.split(",").map((tag) => (
                  <span className="tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>}
      {selectedItem ? <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`${selectedItem.title} details`} onClick={() => setSelectedId("")}>
        <article className="modal creative-detail-modal" onClick={(event) => event.stopPropagation()}>
          <button className="modal-close" aria-label="Close details" onClick={() => setSelectedId("")}><X size={17} /></button>
          {selectedItem.referenceUrl ? <img src={selectedItem.referenceUrl} alt={`${selectedItem.title} reference`} /> : null}
          <p className="eyeline">{legacyMode === "characters" ? "Character details" : "Environment details"}</p>
          <h2>{selectedItem.title}</h2>
          <p className="library-detail">{selectedItem.detail}</p>
          <p>{selectedItem.description}</p>
          <div className="tag-row">{selectedItem.tags.split(",").filter(Boolean).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>
          {selectedItem.asciiVisual ? <details className="text-visual-fallback" open><summary>ASCII visual</summary><pre>{selectedItem.asciiVisual}</pre></details> : null}
          {selectedItem.imagePrompt ? <div className="library-image-prompt"><span>Reusable image prompt</span><p>{selectedItem.imagePrompt}</p><button onClick={() => void navigator.clipboard.writeText(selectedItem.imagePrompt)}><Copy size={13} /> Copy prompt</button></div> : null}
        </article>
      </div> : null}
    </main>
  );
}

export function JobsScreen({
  data,
  onRefresh,
  setScreen,
}: {
  data: StudioData;
  onRefresh: () => Promise<void>;
  setScreen: (screen: Screen) => void;
}) {
  useEffect(() => {
    const id = setInterval(onRefresh, 1800);
    return () => clearInterval(id);
  }, [onRefresh]);
  async function mutate(job: Job, action: "cancel" | "retry" | "pause" | "resume") {
    await fetch(`/api/jobs/${job.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await onRefresh();
  }
  return (
    <main className="page-pad jobs-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Asynchronous production</p>
          <h1>Generation queue</h1>
          <p>
            Every AI and render task is persisted, recoverable, and traceable to
            its input snapshot.
          </p>
        </div>
        <button className="button secondary" onClick={onRefresh}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <div className="queue-summary">
        <Metric
          label="Active"
          value={String(
            data.jobs.filter(
              (j) => !["completed", "failed", "cancelled", "paused"].includes(j.status),
            ).length,
          )}
        />
        <Metric
          label="Completed"
          value={String(
            data.jobs.filter((j) => j.status === "completed").length,
          )}
        />
        <Metric
          label="Needs attention"
          value={String(data.jobs.filter((j) => j.status === "failed").length)}
        />
        <Metric label="Mock provider" value="Online" />
      </div>
      <div className="job-list">
        {data.jobs.map((job) => (
          <article key={job.id} className="job-row">
            <div className={`job-icon ${job.status}`}>
              {job.status === "failed" ? (
                <CircleAlert size={18} />
              ) : job.status === "completed" ? (
                <Check size={18} />
              ) : (
                <LoaderCircle className="spin" size={18} />
              )}
            </div>
            <div className="job-main">
              <div>
                <strong>
                  {job.type[0].toUpperCase() + job.type.slice(1)} job
                </strong>
                <span className={`job-state ${job.status}`}>{job.status}</span>
              </div>
              <p>
                {job.provider} · {job.model} · Input snapshot preserved
              </p>
              {job.error && <p className="job-error">{job.error}</p>}
              <div className="progress">
                <span style={{ width: `${job.progress}%` }} />
              </div>
            </div>
            <strong className="job-progress">{job.progress}%</strong>
            <div className="job-actions">
              {job.status === "failed" || job.status === "cancelled" ? (
                <button
                  className="button secondary"
                  onClick={() => mutate(job, "retry")}
                >
                  <RefreshCw size={14} /> Retry
                </button>
              ) : job.status === "paused" ? (
                <><button className="button secondary" onClick={() => mutate(job, "resume")}><Play size={14} /> Resume</button><button className="button ghost-danger" onClick={() => mutate(job, "cancel")}>Stop</button></>
              ) : !["completed"].includes(job.status) ? (
                <><button className="button secondary" onClick={() => mutate(job, "pause")}><Pause size={14} /> Pause</button><button className="button ghost-danger" onClick={() => mutate(job, "cancel")}>Stop</button></>
              ) : (
                <button
                  className="button secondary"
                  onClick={() => setScreen("variants")}
                >
                  View output
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

export function VariantsScreen({ data }: { data: StudioData }) {
  const [selected, setSelected] = useState(data.variants[0]?.id);
  return (
    <main className="page-pad variants-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Non-destructive generation</p>
          <h1>Variant comparison</h1>
          <p>Compare generated results before changing the approved shot.</p>
        </div>
        <button className="button primary">
          <Sparkles size={16} /> Generate another
        </button>
      </div>
      <div className="compare-grid">
        <section className="compare-view">
          <div className="compare-label">Approved source</div>
          <img src="/media/last-explorer.png" alt="Approved source" />
          <div className="compare-footer">
            <span>
              <Check size={14} /> Protected original
            </span>
            <span>AI Animatic v2</span>
          </div>
        </section>
        <section className="compare-view selected">
          <div className="compare-label">Candidate variant</div>
          <img src="/media/last-explorer.png" alt="Candidate variant" />
          <div className="compare-footer">
            <span>
              <Sparkles size={14} /> Draft 2
            </span>
            <span>Mock provider</span>
          </div>
        </section>
      </div>
      <div className="variant-bottom">
        <section>
          <h2>Version history</h2>
          {data.variants.map((variant) => (
            <button
              key={variant.id}
              className={`variant-row ${selected === variant.id ? "selected" : ""}`}
              onClick={() => setSelected(variant.id)}
            >
              <span
                className={`status-dot ${variant.approval === "approved" ? "green" : "amber"}`}
              />
              <span>
                <strong>{variant.label}</strong>
                <small>
                  {variant.provider} · {variant.model}
                </small>
              </span>
              <span>{variant.approval}</span>
            </button>
          ))}
        </section>
        <aside className="variant-inspector">
          <h2>Generation provenance</h2>
          <dl>
            <dt>Parent asset</dt>
            <dd>AI Animatic v2</dd>
            <dt>Input snapshot</dt>
            <dd>Shot 02 · Script v3</dd>
            <dt>Provider</dt>
            <dd>Mock creative adapter</dd>
            <dt>Continuity</dt>
            <dd>Aria + Alpine Valley locked</dd>
          </dl>
          <div className="inspector-note">
            <Lock size={15} /> Approval creates a new active variant. It never
            deletes the source.
          </div>
          <button className="button primary wide">
            <Check size={16} /> Approve selected variant
          </button>
        </aside>
      </div>
    </main>
  );
}

export function RenderScreen({
  data,
  onRefresh,
  setScreen,
}: {
  data: StudioData;
  onRefresh: () => Promise<void>;
  setScreen: (screen: Screen) => void;
}) {
  const [started, setStarted] = useState(false);
  const visibleShots = data.shots.filter((s) => !s.hidden);
  const locked = visibleShots.filter((s) => s.locked).length;
  const renderJob = data.jobs.find((j) => j.type === "render");
  async function render() {
    await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: data.activeProject.id,
        type: "render",
        inputSnapshot: {
          shots: visibleShots.map((s) => s.id),
          ratio: data.activeProject.ratio,
          fps: data.activeProject.fps,
          captions: true,
        },
      }),
    });
    setStarted(true);
    await onRefresh();
  }
  return (
    <main className="page-pad render-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Final review & export</p>
          <h1>Deliver {data.activeProject.title}</h1>
          <p>
            Validate the locked cut, then render from the approved input
            snapshot.
          </p>
        </div>
      </div>
      <div className="render-layout">
        <section>
          <div className="render-preview">
            <img src="/media/last-explorer.png" alt="Final render preview" />
            <button className="play-large">
              <Film size={22} />
            </button>
            <div className="render-preview-meta">
              <strong>Project cut · 02:15</strong>
              <span>
                {data.activeProject.ratio} · 1920×1080 ·{" "}
                {data.activeProject.fps} fps
              </span>
            </div>
          </div>
          <h2>Shot readiness</h2>
          <div className="readiness-list">
            {visibleShots.map((shot) => (
              <div key={shot.id}>
                <span
                  className="readiness-thumb"
                  style={{ backgroundImage: "url(/media/last-explorer.png)" }}
                />
                <span>
                  <strong>{shot.title}</strong>
                  <small>
                    {shot.duration}s · {shot.status.replace("_", " ")}
                  </small>
                </span>
                <span className={shot.locked ? "ready" : "warning"}>
                  {shot.locked ? (
                    <>
                      <Lock size={13} /> Locked
                    </>
                  ) : (
                    "Needs lock"
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
        <aside className="render-settings">
          <h2>Export settings</h2>
          <label className="field-label compact">
            Format
            <select className="field">
              <option>MP4 · H.264</option>
              <option>ProRes 422</option>
              <option>Image sequence</option>
            </select>
          </label>
          <div className="form-split">
            <label className="field-label compact">
              Resolution
              <select className="field">
                <option>1920 × 1080</option>
                <option>3840 × 2160</option>
              </select>
            </label>
            <label className="field-label compact">
              Frame rate
              <select className="field">
                <option>{data.activeProject.fps} fps</option>
                <option>30 fps</option>
              </select>
            </label>
          </div>
          <label className="check-row">
            <input type="checkbox" defaultChecked /> Include mixed audio
          </label>
          <label className="check-row">
            <input type="checkbox" defaultChecked /> Burn in captions
          </label>
          <label className="check-row">
            <input type="checkbox" /> Export individual shots
          </label>
          <div className="validation-panel">
            <strong>
              {locked}/{visibleShots.length} shots locked
            </strong>
            <div className="progress">
              <span
                style={{ width: `${(locked / visibleShots.length) * 100}%` }}
              />
            </div>
            <p>
              {locked === visibleShots.length
                ? "Ready for final render."
                : "For this seeded demo, mock rendering can begin while draft shots remain visible."}
            </p>
          </div>
          {(started || renderJob) && (
            <div className="render-job">
              <LoaderCircle
                className={renderJob?.status === "completed" ? "" : "spin"}
                size={17}
              />
              <div>
                <strong>
                  {renderJob?.status === "completed"
                    ? "Render completed"
                    : "Final render in progress"}
                </strong>
                <small>
                  {renderJob?.progress ?? 0}% · Safe to leave this screen
                </small>
              </div>
            </div>
          )}
          <button className="button primary wide" onClick={render}>
            <Sparkles size={16} /> Start mock final render
          </button>
          <button
            className="button secondary wide"
            onClick={() => setScreen("jobs")}
          >
            View render queue
          </button>
        </aside>
      </div>
    </main>
  );
}

export function ActivitySettingsScreen({
  data,
  mode,
  onRefresh,
}: {
  data: StudioData;
  mode: "activity" | "settings";
  onRefresh: () => Promise<void>;
}) {
  if (mode === "activity")
    return (
      <main className="page-pad">
        <div className="page-heading">
          <div>
            <p className="eyeline">Workspace history</p>
            <h1>Activity</h1>
            <p>
              Trace creative decisions, approvals, saves, and generation events.
            </p>
          </div>
        </div>
        <div className="timeline-activity">
          {[
            ...data.activities,
            ...data.jobs.map((j) => ({
              id: j.id,
              action: `${j.type} ${j.status}`,
              detail: `${j.provider} · ${j.progress}% · input snapshot preserved`,
              createdAt: j.updatedAt,
            })),
          ].map((item) => (
            <div key={item.id}>
              <span />
              <section>
                <strong>{item.action}</strong>
                <p>{item.detail}</p>
                <small>{new Date(item.createdAt).toLocaleString()}</small>
              </section>
            </div>
          ))}
        </div>
      </main>
    );
  return <SettingsPanel data={data} onRefresh={onRefresh} />;
}

function SettingsPanel({ data, onRefresh }: { data: StudioData; onRefresh: () => Promise<void> }) {
  const [providers, setProviders] = useState<AiProviderOption[]>([]);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [models, setModels] = useState<Record<string, string>>({});
  const [baseUrls, setBaseUrls] = useState<Record<string, string>>({});
  const [undoLimit, setUndoLimit] = useState(data.preferences.undoLimit || 2);
  const [defaultProvider, setDefaultProvider] = useState(data.preferences.defaultProvider || "ollama");
  const [ratio, setRatio] = useState(data.activeProject.ratio);
  const [fps, setFps] = useState(data.activeProject.fps);
  const [continuity, setContinuity] = useState(data.continuity);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  async function loadProviders() {
    const response = await fetch("/api/ai/providers", { cache: "no-store" });
    if (!response.ok) return;
    const body = await response.json();
    const list = body.providers as AiProviderOption[];
    setProviders(list);
    setModels(Object.fromEntries(list.map((provider) => [provider.id, provider.defaultModel])));
    setBaseUrls(Object.fromEntries(list.map((provider) => [provider.id, provider.baseUrl || ""])));
    setUndoLimit(body.preferences?.undoLimit || 2);
    setDefaultProvider(body.preferences?.defaultProvider || "ollama");
  }
  useEffect(() => {
    let active = true;
    void fetch("/api/ai/providers", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((body) => {
        if (!active || !body) return;
        const list = body.providers as AiProviderOption[];
        setProviders(list);
        setModels(Object.fromEntries(list.map((provider) => [provider.id, provider.defaultModel])));
        setBaseUrls(Object.fromEntries(list.map((provider) => [provider.id, provider.baseUrl || ""])));
        setUndoLimit(body.preferences?.undoLimit || 2);
        setDefaultProvider(body.preferences?.defaultProvider || "ollama");
      });
    return () => { active = false; };
  }, []);

  async function saveProvider(provider: AiProviderOption, disconnect = false) {
    setBusy(provider.id);
    setNotice("");
    const response = await fetch("/api/ai/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: provider.id,
        apiKey: keys[provider.id] || undefined,
        baseUrl: baseUrls[provider.id] || undefined,
        defaultModel: models[provider.id] || provider.defaultModel,
        enabled: true,
        disconnect,
        test: !disconnect,
      }),
    });
    const body = await response.json();
    setBusy("");
    setNotice(response.ok ? provider.supportsText === false ? `${provider.label} key saved securely. It will be validated on the first generation.` : `${provider.label} connected and tested.` : body.error || "Connection failed.");
    if (response.ok) setKeys((current) => ({ ...current, [provider.id]: "" }));
    await loadProviders();
  }

  async function saveSettings() {
    setBusy("settings");
    setNotice("");
    const defaultModel = models[defaultProvider] || providers.find((provider) => provider.id === defaultProvider)?.defaultModel || "";
    const [workspaceResponse, projectResponse, continuityResponse] = await Promise.all([
      fetch("/api/ai/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ undoLimit, defaultProvider, defaultModel }),
      }),
      fetch("/api/hierarchy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "project", id: data.activeProject.id, values: { ratio, fps } }),
      }),
      fetch("/api/continuity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: data.activeProject.id, ...continuity, aspectRatio: ratio }),
      }),
    ]);
    setBusy("");
    const saved = workspaceResponse.ok && projectResponse.ok && continuityResponse.ok;
    setNotice(saved ? "Settings saved. Project continuity, format, and history are active everywhere." : "Some settings could not be saved.");
    if (saved) await onRefresh();
  }

  return (
    <main className="page-pad settings-page">
      <div className="page-heading">
        <div>
          <p className="eyeline">Workspace and project</p>
          <h1>Settings</h1>
          <p>Connect your own models, tune editor history, and preserve the project frame.</p>
        </div>
        <button className="button primary" onClick={saveSettings} disabled={busy === "settings"}>
          {busy === "settings" ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} Save settings
        </button>
      </div>
      {notice ? <p className="ai-feedback" role="status">{notice}</p> : null}
      <div className="settings-layout settings-layout-wide">
        <section>
          <h2>Project format</h2>
          <label className="field-label compact">Aspect ratio
            <select className="field" value={ratio} onChange={(event) => setRatio(event.target.value)}>
              {['16:9', '9:16', '1:1', '4:5'].map((value) => <option key={value}>{value}</option>)}
            </select>
            <small>Preview frames fit safely and never stretch media.</small>
          </label>
          <label className="field-label compact">Frame rate
            <select className="field" value={fps} onChange={(event) => setFps(Number(event.target.value))}>
              {[24, 25, 30, 60].map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="field-label compact">Undo and redo depth
            <input className="field" type="number" min={2} max={50} value={undoLimit} onChange={(event) => setUndoLimit(Math.max(2, Math.min(50, Number(event.target.value))))} />
            <small>Default is 2 for low memory use. Applies throughout the project.</small>
          </label>
          <label className="field-label compact">Default AI provider
            <select className="field" value={defaultProvider} onChange={(event) => setDefaultProvider(event.target.value)}>
              {providers.filter((provider) => provider.supportsText !== false).map((provider) => <option key={provider.id} value={provider.id} disabled={!provider.configured}>{provider.label}</option>)}
            </select>
          </label>
          <div className="continuity-settings">
            <h2>Project continuity lock</h2>
            <p className="muted-copy">This is the project Continuity Bible inherited by every scene, shot, and keyframe.</p>
            <label className="field-label compact">Visual style<input className="field" value={continuity.style} onChange={(event) => setContinuity((current) => ({ ...current, style: event.target.value }))} /></label>
            <label className="field-label compact">Palette<input className="field" value={continuity.palette} placeholder="Cool slate, amber highlights" onChange={(event) => setContinuity((current) => ({ ...current, palette: event.target.value }))} /></label>
            <label className="field-label compact">Lighting<input className="field" value={continuity.lighting} placeholder="Overcast soft light" onChange={(event) => setContinuity((current) => ({ ...current, lighting: event.target.value }))} /></label>
            <label className="field-label compact">Negative prompt<textarea className="field" rows={3} value={continuity.negativePrompt} placeholder="Visual drift, extra limbs, captions…" onChange={(event) => setContinuity((current) => ({ ...current, negativePrompt: event.target.value }))} /></label>
            <label className="field-label compact">Master seed<input className="field" type="number" value={continuity.masterSeed} onChange={(event) => setContinuity((current) => ({ ...current, masterSeed: Number(event.target.value) || 1 }))} /></label>
            <label className="field-label compact">Image model<select className="field" value={continuity.imageModel} onChange={(event) => setContinuity((current) => ({ ...current, imageModel: event.target.value }))}><option value="flux-1-schnell">Flux Schnell</option><option value="sdxl-1.0">SDXL 1.0</option><option value="stable-diffusion-1.5">Stable Diffusion 1.5</option></select></label>
            <div className="continuity-lock-grid">
              {(["characters", "environments", "style", "aspectRatio", "model", "seed"] as const).map((lock) => <label key={lock}><input type="checkbox" checked={continuity.locks[lock] !== false} onChange={(event) => setContinuity((current) => ({ ...current, locks: { ...current.locks, [lock]: event.target.checked } }))} /> {lock.replace(/([A-Z])/g, " $1")}</label>)}
            </div>
          </div>
        </section>
        <section className="provider-settings-section">
          <h2>AI providers</h2>
          <p className="muted-copy">Keys are encrypted server-side and are never returned to the browser.</p>
          <div className="provider-settings-list">
            {providers.map((provider) => (
              <article className="provider-settings-card" key={provider.id}>
                <header><span><KeyRound size={15} /><strong>{provider.label}</strong></span><small className={provider.configured ? "connected" : ""}>{provider.configured ? "Connected" : "Not connected"} · {provider.cost}</small></header>
                {provider.supportsText === false ? <p className="muted-copy">Image generation only. Pixazo free-preview quotas and account terms apply.</p> : null}
                <label>Model<select value={models[provider.id] || provider.defaultModel} onChange={(event) => setModels((current) => ({ ...current, [provider.id]: event.target.value }))}>{provider.models.map((model) => <option value={model} key={model}>{model}{model === "gemini-3.1-pro-preview" ? " · paid API quota required" : ""}</option>)}</select></label>
                <label>Endpoint<input value={baseUrls[provider.id] || ""} onChange={(event) => setBaseUrls((current) => ({ ...current, [provider.id]: event.target.value }))} /></label>
                {!provider.local ? <label>API key<input type="password" autoComplete="off" value={keys[provider.id] || ""} placeholder={provider.configured ? "Stored securely — paste to replace" : "Paste your API key"} onChange={(event) => setKeys((current) => ({ ...current, [provider.id]: event.target.value }))} /></label> : null}
                <div><button className="small-button" onClick={() => void saveProvider(provider)} disabled={busy === provider.id}>{busy === provider.id ? <LoaderCircle className="spin" size={13} /> : <RefreshCw size={13} />} {provider.supportsText === false ? "Save securely" : "Save & test"}</button>{provider.configured && !provider.local ? <button className="text-button" onClick={() => void saveProvider(provider, true)}>Disconnect</button> : null}</div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
