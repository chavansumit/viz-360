"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project, StudioData } from "@/lib/types";
import { AppShell, type Screen } from "./AppShell";
import { Dashboard, ProjectsScreen } from "./Dashboard";
import {
  ActivitySettingsScreen,
  JobsScreen,
  LibraryScreen,
  NewProject,
  RenderScreen,
  ScriptWorkspace,
  VariantsScreen,
} from "./ProjectScreens";
import {
  ProjectWorkspace,
  SceneEditor,
  ShotEditorWorkspace,
} from "./HierarchyWorkspaces";

export function StudioApp({
  initialData,
  userName,
}: {
  initialData: StudioData;
  userName: string;
}) {
  const [data, setData] = useState(initialData);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [selectedShotId, setSelectedShotId] = useState(
    initialData.shots[1]?.id ?? initialData.shots[0]?.id ?? "",
  );
  const [selectedSceneId, setSelectedSceneId] = useState(
    initialData.scenes[0]?.id ?? "",
  );
  const [drawingRequest, setDrawingRequest] = useState<{ shotId: string; frameId: string } | null>(null);
  const [saveStatus, setSaveStatus] = useState("All changes saved");
  const routeReady = useRef(false);
  const applyingBrowserHistory = useRef(false);
  const activeProjectIdRef = useRef(initialData.activeProject.id);
  const refreshRef = useRef<(projectId?: string) => Promise<void>>(async () => undefined);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [screen, data.activeProject.id]);

  const refresh = useCallback(
    async (projectId = data.activeProject.id) => {
      setSaveStatus("Syncing…");
      const response = await fetch(`/api/projects?projectId=${projectId}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        setSaveStatus("Sync failed");
        return;
      }
      const nextData = (await response.json()) as StudioData;
      setData(nextData);
      setSelectedSceneId((current) => nextData.scenes.some((scene) => scene.id === current) ? current : (nextData.scenes[0]?.id ?? ""));
      setSelectedShotId((current) => nextData.shots.some((shot) => shot.id === current) ? current : (nextData.shots[0]?.id ?? ""));
      setSaveStatus("All changes saved");
    },
    [data.activeProject.id],
  );

  useEffect(() => { activeProjectIdRef.current = data.activeProject.id; }, [data.activeProject.id]);
  useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  useEffect(() => {
    const restoreRoute = async () => {
      const params = new URLSearchParams(window.location.search);
      const validScreens = new Set<Screen>([
        "dashboard", "projects", "new", "overview", "script", "scene", "shot",
        "storyboards", "editor", "assets", "characters", "backgrounds", "styles",
        "jobs", "variants", "render", "activity", "settings",
      ]);
      const nextScreen = params.get("screen") as Screen | null;
      const projectId = params.get("project");
      applyingBrowserHistory.current = true;
      if (projectId && projectId !== activeProjectIdRef.current) await refreshRef.current(projectId);
      const sceneId = params.get("scene");
      const shotId = params.get("shot");
      if (sceneId) setSelectedSceneId(sceneId);
      if (shotId) setSelectedShotId(shotId);
      if (nextScreen && validScreens.has(nextScreen)) setScreen(nextScreen);
      window.setTimeout(() => {
        applyingBrowserHistory.current = false;
        routeReady.current = true;
      }, 0);
    };
    void restoreRoute();
    const onPopState = () => void restoreRoute();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!routeReady.current || applyingBrowserHistory.current) return;
    const url = new URL(window.location.href);
    url.searchParams.set("screen", screen);
    url.searchParams.set("project", data.activeProject.id);
    if (["scene", "shot", "editor"].includes(screen) && selectedSceneId)
      url.searchParams.set("scene", selectedSceneId);
    else url.searchParams.delete("scene");
    if (["shot", "editor"].includes(screen) && selectedShotId)
      url.searchParams.set("shot", selectedShotId);
    else url.searchParams.delete("shot");
    const next = `${url.pathname}${url.search}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) window.history.pushState(null, "", next);
  }, [data.activeProject.id, screen, selectedSceneId, selectedShotId]);

  useEffect(() => {
    const hasActiveJobs = data.jobs.some((job) =>
      !["completed", "failed", "cancelled", "paused"].includes(job.status),
    );
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => void refresh(), 1800);
    return () => window.clearInterval(timer);
  }, [data.jobs, refresh]);

  const applyHistory = useCallback(async (direction: "undo" | "redo") => {
    setSaveStatus(direction === "undo" ? "Undoing…" : "Redoing…");
    const response = await fetch("/api/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: data.activeProject.id, direction }),
    });
    if (!response.ok) {
      setSaveStatus(`${direction === "undo" ? "Undo" : "Redo"} failed`);
      return;
    }
    await refresh(data.activeProject.id);
  }, [data.activeProject.id, refresh]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable='true']")) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      void applyHistory(event.shiftKey ? "redo" : "undo");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyHistory]);

  async function selectProject(projectId: string) {
    if (projectId === data.activeProject.id) return;
    await refresh(projectId);
  }
  async function created(project: Project) {
    await refresh(project.id);
    setScreen("script");
  }
  async function projectDeleted(nextProjectId: string | null) {
    if (nextProjectId) {
      await refresh(nextProjectId);
      setScreen("dashboard");
      return;
    }
    window.location.reload();
  }

  if (screen === "new")
    return (
      <NewProject onCreated={created} onCancel={() => setScreen("dashboard")} />
    );
  return (
    <AppShell
      screen={screen}
      setScreen={setScreen}
      projects={data.projects}
      activeProjectId={data.activeProject.id}
      onSelectProject={selectProject}
      projectTitle={data.activeProject.title}
      userName={userName}
      saveStatus={saveStatus}
      history={data.history}
      onHistory={applyHistory}
      data={data}
      onRefresh={() => refresh()}
    >
      {screen === "dashboard" && (
        <Dashboard
          data={data}
          setScreen={setScreen}
          onSelectProject={selectProject}
          onRefresh={() => refresh()}
        />
      )}
      {screen === "projects" && (
        <ProjectsScreen
          data={data}
          setScreen={setScreen}
          onSelectProject={selectProject}
          onRefresh={() => refresh()}
        />
      )}
      {screen === "overview" && (
        <ProjectWorkspace
          data={data}
          setScreen={setScreen}
          selectScene={setSelectedSceneId}
          onRefresh={refresh}
          onProjectDeleted={projectDeleted}
        />
      )}
      {screen === "script" && (
        <ScriptWorkspace
          key={data.script.id}
          data={data}
          onRefresh={refresh}
          setScreen={setScreen}
        />
      )}
      {screen === "scene" && (
        <SceneEditor
          data={data}
          sceneId={selectedSceneId}
          setScreen={setScreen}
          selectShot={setSelectedShotId}
          openShotDrawing={(shotId, frameId) => {
            setSelectedShotId(shotId);
            setDrawingRequest({ shotId, frameId });
            setScreen("shot");
          }}
          onRefresh={refresh}
        />
      )}
      {screen === "shot" && (
        <ShotEditorWorkspace
          key={`${selectedShotId}-${drawingRequest?.frameId || "default"}`}
          data={data}
          shotId={selectedShotId}
          setScreen={setScreen}
          selectScene={setSelectedSceneId}
          initialDrawingFrameId={drawingRequest?.shotId === selectedShotId ? drawingRequest.frameId : undefined}
          onDrawingClosed={() => setDrawingRequest(null)}
          onRefresh={refresh}
        />
      )}
      {screen === "storyboards" && (
        <ProjectWorkspace
          data={data}
          setScreen={setScreen}
          selectScene={setSelectedSceneId}
          onRefresh={refresh}
          onProjectDeleted={projectDeleted}
        />
      )}
      {screen === "editor" && (
        <ShotEditorWorkspace
          data={data}
          shotId={selectedShotId}
          setScreen={setScreen}
          selectScene={setSelectedSceneId}
          onDrawingClosed={() => setDrawingRequest(null)}
          onRefresh={refresh}
        />
      )}
      {screen === "assets" && (
        <LibraryScreen data={data} mode="assets" setScreen={setScreen} />
      )}
      {screen === "characters" && (
        <LibraryScreen data={data} mode="characters" setScreen={setScreen} onRefresh={refresh} onSelectScene={setSelectedSceneId} onSelectShot={setSelectedShotId} />
      )}
      {screen === "backgrounds" && (
        <LibraryScreen data={data} mode="backgrounds" setScreen={setScreen} onRefresh={refresh} onSelectScene={setSelectedSceneId} onSelectShot={setSelectedShotId} />
      )}
      {screen === "styles" && (
        <LibraryScreen data={data} mode="styles" setScreen={setScreen} />
      )}
      {screen === "jobs" && (
        <JobsScreen data={data} onRefresh={refresh} setScreen={setScreen} />
      )}
      {screen === "variants" && <VariantsScreen data={data} />}
      {screen === "render" && (
        <RenderScreen data={data} onRefresh={refresh} setScreen={setScreen} />
      )}
      {screen === "activity" && (
        <ActivitySettingsScreen data={data} mode="activity" onRefresh={refresh} />
      )}
      {screen === "settings" && (
        <ActivitySettingsScreen data={data} mode="settings" onRefresh={refresh} />
      )}
    </AppShell>
  );
}
