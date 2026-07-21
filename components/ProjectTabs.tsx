"use client";

import type { Screen } from "./AppShell";

const tabs: Array<{
  label: string;
  screen: Screen;
  id: "view" | "script" | "characters" | "environments";
}> = [
  { label: "View", screen: "overview", id: "view" },
  { label: "Script", screen: "script", id: "script" },
  { label: "Characters", screen: "characters", id: "characters" },
  { label: "Environments", screen: "backgrounds", id: "environments" },
];

export function ProjectTabs({
  active,
  setScreen,
}: {
  active: (typeof tabs)[number]["id"];
  setScreen: (screen: Screen) => void;
}) {
  return (
    <nav
      className="hierarchy-tabs project-tabs"
      aria-label="Project workspace tabs"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={active === tab.id ? "active" : ""}
          aria-current={active === tab.id ? "page" : undefined}
          onClick={() => setScreen(tab.screen)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
