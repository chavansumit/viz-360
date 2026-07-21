"use client";

import type { ReactNode } from "react";
import {
  Activity, Aperture, ChevronDown, CircleHelp, Clapperboard, Folder, Home, Image,
  Library, LogOut, PlaySquare, Redo2, Search, Settings, Undo2, Users, WandSparkles,
} from "lucide-react";
import type { Project, StudioData } from "@/lib/types";
import { MediaLibraryRail } from "./MediaLibraryRail";

export type Screen = "dashboard" | "projects" | "new" | "overview" | "script" | "scene" | "shot" | "storyboards" | "editor" | "assets" | "characters" | "backgrounds" | "styles" | "jobs" | "variants" | "render" | "activity" | "settings";

const mainNav: Array<{ id: Screen; label: string; icon: typeof Home }> = [
  { id: "dashboard", label: "Home", icon: Home },
  { id: "projects", label: "Projects", icon: Folder },
  { id: "assets", label: "Library", icon: Library },
  { id: "activity", label: "Activity", icon: Activity },
];
const projectNav: Array<{ id: Screen; label: string; icon: typeof Home }> = [
  { id: "overview", label: "View", icon: PlaySquare },
  { id: "script", label: "Script", icon: Clapperboard },
  { id: "characters", label: "Characters", icon: Users },
  { id: "backgrounds", label: "Environments", icon: Image },
];

export function AppShell({ children, screen, setScreen, projects, activeProjectId, onSelectProject, projectTitle, userName, saveStatus, history, onHistory, data, onRefresh }: {
  children: ReactNode; screen: Screen; setScreen: (screen: Screen) => void; projects: Project[]; activeProjectId: string; onSelectProject: (id: string) => Promise<void>; projectTitle: string; userName: string; saveStatus: string;
  history: { undoCount: number; redoCount: number; limit: number };
  onHistory: (direction: "undo" | "redo") => Promise<void>;
  data: StudioData;
  onRefresh: () => Promise<void>;
}) {
  const activeJobCount = data.jobs.filter((job) => !["completed", "failed", "cancelled", "paused"].includes(job.status)).length;
  const pausedJobCount = data.jobs.filter((job) => job.status === "paused").length;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" aria-label="Viz360 home" onClick={() => setScreen("dashboard")}><span className="brand-mark"><Aperture size={18} /></span><span>viz360</span></button>
        <nav className="side-nav" aria-label="Main navigation">
          {mainNav.map((item) => <NavItem key={item.id} item={item} active={screen === item.id || (item.id === "projects" && ["overview", "script", "scene", "shot", "characters", "backgrounds"].includes(screen))} onClick={() => setScreen(item.id)} />)}
        </nav>
        <div className="sidebar-rule" />
        <p className="nav-label">Current project</p>
        <label className="project-switcher" title="Switch project">
          <span className="project-dot" />
          <select
            aria-label="Current project"
            value={activeProjectId}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "__all__") setScreen("projects");
              else if (value === "__new__") setScreen("new");
              else {
                void onSelectProject(value);
                setScreen("overview");
              }
            }}
          >
            <optgroup label="Projects">
              {projects.map((project) => <option key={project.id} value={project.id}>{project.title} · {project.status.replace("_", " ")}</option>)}
            </optgroup>
            <optgroup label="Actions">
              <option value="__all__">All projects</option>
              <option value="__new__">Create new project</option>
            </optgroup>
          </select>
          <ChevronDown size={14} />
        </label>
        <nav className="side-nav project-nav" aria-label="Project navigation">
          {projectNav.map((item) => <NavItem key={`${item.id}-${item.label}`} item={item} active={screen === item.id || (item.id === "overview" && ["scene", "shot"].includes(screen))} onClick={() => setScreen(item.id)} />)}
        </nav>
        <details className="sidebar-media-panel" open>
          <summary><Library size={15} /><span>Project media</span><ChevronDown size={13} /></summary>
          <MediaLibraryRail data={data} compact onImported={onRefresh} />
        </details>
        <div className="sidebar-bottom">
          <button className="nav-item"><CircleHelp size={18} /><span>Help & guides</span></button>
          <button className={`nav-item ${screen === "settings" ? "active" : ""}`} onClick={() => setScreen("settings")}><Settings size={18} /><span>Settings</span></button>
          <button className="profile-row">
            <span className="avatar">S</span><span><strong>{userName}</strong><small>Pro Plan</small></span><ChevronDown size={14} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs"><span>Projects</span><span>/</span><strong>{projectTitle}</strong></div>
          <div className="topbar-actions">
            <span className="save-state"><span className="status-dot green" /> {saveStatus}</span>
            <div className="history-controls" aria-label={`Undo history, keeping ${history.limit} changes`}>
              <button className="icon-button" title={`Undo (${history.undoCount} available)`} aria-label="Undo" disabled={!history.undoCount} onClick={() => void onHistory("undo")}><Undo2 size={16} /></button>
              <button className="icon-button" title={`Redo (${history.redoCount} available)`} aria-label="Redo" disabled={!history.redoCount} onClick={() => void onHistory("redo")}><Redo2 size={16} /></button>
            </div>
            <label className="search-box"><Search size={16} /><input aria-label="Search in project" placeholder="Search in project" /><kbd>⌘K</kbd></label>
            <button className={`job-status-button ${activeJobCount ? "running" : ""}`} title="Open generation queue" onClick={() => setScreen("jobs")}><WandSparkles size={17} /><span>{activeJobCount ? `${activeJobCount} running` : pausedJobCount ? `${pausedJobCount} paused` : "AI queue"}</span></button>
            <button className="icon-button" title="Sign out" onClick={async () => { await fetch("/api/auth", { method: "DELETE" }); location.href = "/sign-in"; }}><LogOut size={17} /></button>
          </div>
        </header>
        <div className="app-content">{children}</div>
      </div>
    </div>
  );
}

function NavItem({ item, active, onClick }: { item: { label: string; icon: typeof Home }; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return <button className={`nav-item ${active ? "active" : ""}`} aria-label={item.label} onClick={onClick}><Icon size={18} /><span>{item.label}</span></button>;
}
