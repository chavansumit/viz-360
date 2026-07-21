"use client";

import {
  ArrowRight,
  Bell,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  MoreHorizontal,
  Play,
  Plus,
  Sparkles,
  Star,
  WandSparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Project, StudioData } from "@/lib/types";
import type { Screen } from "./AppShell";

type StoryType = "All" | "AI Image" | "Text" | "Hand-Drawn" | "Reference";
const storyTypes: StoryType[] = ["All", "AI Image", "Text", "Hand-Drawn", "Reference"];
const storyTypeByIndex: Exclude<StoryType, "All">[] = ["AI Image", "Reference", "AI Image", "Hand-Drawn", "Text"];

function durationLabel(seconds: number) {
  const safe = Math.max(0, Number(seconds) || 0);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(Math.round(safe % 60)).padStart(2, "0")}`;
}

export function Dashboard({
  data,
  setScreen,
  onSelectProject,
  onRefresh,
}: {
  data: StudioData;
  setScreen: (screen: Screen) => void;
  onSelectProject: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [recentOpen, setRecentOpen] = useState(false);
  const [storyFilter, setStoryFilter] = useState<StoryType>("All");
  const [notice, setNotice] = useState("");
  const featured = data.projects.find((project) => Boolean(project.featured)) || data.projects[0] || data.activeProject;
  const storyProjects = useMemo(() => data.projects.slice(0, 6).map((project, index) => ({
    project,
    type: storyTypeByIndex[index % storyTypeByIndex.length],
  })).filter((item) => storyFilter === "All" || item.type === storyFilter), [data.projects, storyFilter]);

  function openProject(project: Project) {
    void onSelectProject(project.id);
    setScreen("overview");
  }

  async function featureProject(projectId: string) {
    const response = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "project", values: { featured: 1 } }),
    });
    if (!response.ok) {
      setNotice("Unable to update the featured film.");
      return;
    }
    await onRefresh();
    setNotice("Featured film updated on Home.");
  }

  return (
    <main className="home-story-page page-pad">
      <div className="home-utility-row">
        <span className="home-featured-project" title={`${featured.title} is featured on Home`}>
          <i style={{ backgroundImage: `url(${featured.thumbnail})` }} />
          <span><small>Featured film</small><strong>{featured.title}</strong></span>
        </span>
        <button className="home-bell" aria-label="Notifications"><Bell size={18} /></button>
      </div>

      {notice ? <p className="ai-feedback home-notice" role="status">{notice}</p> : null}

      <section className="home-hero">
        <div className="home-hero-copy">
          <h1>Think in stories.<br /><span>Not prompts.</span></h1>
          <p>Turn your screenplay into a complete, visual film. Plan, preview and create—all in one place.</p>
          <div>
            <button className="button primary" onClick={() => setScreen("new")}><Plus size={17} /> Start Your Story <ArrowRight size={16} /></button>
            <button className="button secondary" onClick={() => openProject(featured)}><Play size={16} /> Watch Project Preview</button>
          </div>
        </div>
        <button className="home-featured-film" style={{ backgroundImage: `url(${featured.thumbnail})` }} onClick={() => openProject(featured)} aria-label={`Play featured film ${featured.title}`}>
          <span className="home-featured-play"><Play size={26} fill="currentColor" /></span>
          <span className="home-featured-title"><small>Featured film</small><strong>{featured.title}</strong><em>{featured.ratio} · {durationLabel(featured.duration)}</em></span>
          <span className="home-featured-strip" aria-hidden="true">
            {data.projects.slice(0, 5).map((project) => <i key={project.id} className={project.id === featured.id ? "active" : ""} style={{ backgroundImage: `url(${project.thumbnail})` }} />)}
          </span>
        </button>
      </section>

      <section className="home-workflow" aria-label="Viz360 workflow">
        <WorkflowStep active icon={FileText} number="1" title="Write" detail="Add your script or create with a prompt" />
        <WorkflowStep icon={ImageIcon} number="2" title="Visualize" detail="Autogenerate characters, environments and scenes" />
        <WorkflowStep icon={Play} number="3" title="Preview" detail="See a playable production draft before spending credits" />
        <WorkflowStep icon={Sparkles} number="4" title="Generate" detail="Create the final high-quality video" comingSoon />
      </section>

      <section className="home-story-preview">
        <header>
          <div><h2>Your Story Preview</h2><p>A playable draft built from AI images, text and sketches.</p></div>
          <div className="home-preview-filters" role="group" aria-label="Story preview filter">
            {storyTypes.map((filter) => <button key={filter} className={storyFilter === filter ? "active" : ""} onClick={() => setStoryFilter(filter)}>{filter}</button>)}
          </div>
        </header>
        <div className="home-story-cards">
          {storyProjects.map(({ project, type }, index) => <button key={project.id} onClick={() => openProject(project)}>
            <span style={{ backgroundImage: `url(${project.thumbnail})` }} />
            <strong><em>{String(index + 1).padStart(2, "0")}</em> {project.title}</strong>
            <small>{type}</small>
          </button>)}
          {!storyProjects.length ? <p>No preview beats match this filter yet.</p> : null}
        </div>
        <button className="home-preview-track" onClick={() => openProject(featured)} aria-label={`Open ${featured.title} preview timeline`}>
          <Play size={17} fill="currentColor" />
          <span>{data.projects.slice(0, 6).map((project) => <i key={project.id} style={{ backgroundImage: `url(${project.thumbnail})` }} />)}</span>
          <strong>00:24 / {durationLabel(featured.duration)}</strong>
        </button>
      </section>

      <section className="home-value-row">
        <article className="old-way"><h3>The old way</h3><p>Generate, tweak, repeat. Endless retries of random prompts, wasting time and credits across disconnected tools.</p></article>
        <article className="viz-way"><h3>The viz360 way</h3><p>Plan, preview, perfect—then create.</p><div><FileText /><ArrowRight /><ImageIcon /><ArrowRight /><Play /><ArrowRight /><Sparkles /></div></article>
        <article className="home-saving"><WandSparkles /><div><strong>80%+</strong><p>Fewer wasted AI generations.</p></div></article>
      </section>

      <section className="home-projects-section">
        <div className="section-heading"><h2>Projects</h2><button className="text-button" onClick={() => setScreen("projects")}>View all</button></div>
        <div className="project-grid home-project-grid">
          {data.projects.slice(0, 3).map((project, index) => <ProjectCard key={project.id} project={project} index={index} onOpen={() => openProject(project)} onFeature={featureProject} />)}
        </div>
      </section>

      <section>
        <button className="section-heading recent-accordion-toggle" aria-expanded={recentOpen} onClick={() => setRecentOpen((open) => !open)}><span><h2>Recent projects</h2><small>{data.projects.length} projects</small></span><ChevronDown className={recentOpen ? "open" : ""} size={18} /></button>
        {recentOpen ? <div className="recent-grid">{data.projects.map((project, index) => (
          <article className="recent-project" key={project.id}>
            <button className="recent-project-main" onClick={() => openProject(project)}>
              <span className={`recent-thumb tint-${index}`} style={{ backgroundImage: `url(${project.thumbnail})` }} />
              <span><strong>{project.title}</strong><small>{project.ratio} · {project.fps} fps · {project.status.replace("_", " ")}</small></span>
              <span className="recent-time">Edited recently</span>
            </button>
            <ProjectMenu project={project} onFeature={featureProject} />
          </article>
        ))}</div> : null}
      </section>
    </main>
  );
}

export function ProjectsScreen({ data, setScreen, onSelectProject, onRefresh }: { data: StudioData; setScreen: (screen: Screen) => void; onSelectProject: (id: string) => void; onRefresh: () => Promise<void> }) {
  async function featureProject(projectId: string) {
    const response = await fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "project", values: { featured: 1 } }) });
    if (response.ok) await onRefresh();
  }
  return (
    <main className="dashboard projects-list-page page-pad">
      <div className="page-heading dashboard-heading">
        <div><p className="eyeline">All projects</p><h1>Projects</h1><p>Select a project to open its workspace.</p></div>
        <button className="button primary" onClick={() => setScreen("new")}><Plus size={17} /> Create project</button>
      </div>
      <div className="project-grid all-project-grid">
        {data.projects.map((project, index) => <ProjectCard key={project.id} project={project} index={index} onOpen={() => { void onSelectProject(project.id); setScreen("overview"); }} onFeature={featureProject} />)}
      </div>
    </main>
  );
}

function ProjectCard({ project, index, onOpen, onFeature }: { project: Project; index: number; onOpen: () => void; onFeature: (id: string) => Promise<void> }) {
  return (
    <article className={`project-card size-${index} ${project.featured ? "featured" : ""}`}>
      <button className="project-media" style={{ backgroundImage: `url(${project.thumbnail})` }} onClick={onOpen} aria-label={`Open ${project.title}`}>
        <span className={`status-badge ${project.status}`}>{project.status.replace("_", " ")}</span>
        {project.featured ? <span className="featured-project-mark"><Star size={12} fill="currentColor" /> Featured film</span> : null}
      </button>
      <ProjectMenu project={project} onFeature={onFeature} />
      <div className="project-card-body">
        <h3>{project.title}</h3><p>{project.ratio} · {project.fps} fps · {durationLabel(project.duration)} total</p>
        <div className="project-card-footer"><span><span className={`status-dot ${project.status === "review" ? "amber" : "green"}`} /> {project.status.replace("_", " ")}</span><button className="small-button" onClick={onOpen}>Continue <ArrowRight size={13} /></button></div>
      </div>
    </article>
  );
}

function ProjectMenu({ project, onFeature }: { project: Project; onFeature: (id: string) => Promise<void> }) {
  return <details className="project-card-menu"><summary aria-label={`Project options for ${project.title}`}><MoreHorizontal size={17} /></summary><div role="menu"><button role="menuitem" disabled={Boolean(project.featured)} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); void onFeature(project.id); }}><Star size={14} /> {project.featured ? "Featured on Home" : "Show as featured film"}</button></div></details>;
}

function WorkflowStep({ icon: Icon, number, title, detail, active = false, comingSoon = false }: { icon: typeof Sparkles; number: string; title: string; detail: string; active?: boolean; comingSoon?: boolean }) {
  return <article className={active ? "active" : ""}><span><Icon size={18} /></span><div><strong>{number}. {title}</strong><small>{detail}</small></div>{comingSoon ? <em>coming soon</em> : null}</article>;
}
