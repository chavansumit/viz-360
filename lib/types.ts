export type ProjectStatus = "draft" | "in_progress" | "review" | "completed";
export type JobStatus = "queued" | "preparing" | "generating" | "processing" | "paused" | "completed" | "failed" | "cancelled";
export type ShotStatus = "draft" | "needs_review" | "approved" | "locked";
export type VersionKind = "script" | "image" | "animatic" | "import" | "drawing" | "blank";

export interface Project {
  id: string;
  workspaceId: string;
  title: string;
  description: string;
  status: ProjectStatus;
  ratio: string;
  fps: number;
  duration: number;
  thumbnail: string;
  featured: number;
  updatedAt: string;
}

export interface Shot {
  id: string;
  storyboardId: string;
  title: string;
  description: string;
  duration: number;
  orderIndex: number;
  status: ShotStatus;
  camera: string;
  movement: string;
  lens: string;
  locked: number;
  hidden: number;
  settings: string;
}

export interface Scene {
  id: string;
  title: string;
  description: string;
  orderIndex: number;
  hidden: number;
  status: string;
  settings: string;
}

export interface ShotKeyframe {
  id: string;
  shotId: string;
  title: string;
  description: string;
  time: number;
  duration: number;
  orderIndex: number;
  camera: string;
  movement: string;
  lens: string;
  prompt: string;
  settings: string;
}

export interface Layer {
  id: string;
  shotId: string;
  name: string;
  type: "keyframe" | "ai_keyframe" | "image" | "text" | "ai_image" | "ai_video" | "audio" | "visual" | "drawing" | "caption" | "annotation";
  start: number;
  duration: number;
  orderIndex: number;
  color: string;
  locked: number;
  hidden: number;
  muted: number;
  payload: string;
}

export interface Job {
  id: string;
  projectId: string;
  type: "script" | "breakdown" | "animatic" | "image" | "audio" | "render";
  status: JobStatus;
  progress: number;
  provider: string;
  model: string;
  error: string | null;
  inputSnapshot?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioData {
  projects: Project[];
  activeProject: Project;
  script: { id: string; content: string; version: number; approved: number; updatedAt: string };
  scenes: Scene[];
  /** Legacy storage alias retained while the SQLite table is migrated. */
  storyboards: Scene[];
  shots: Shot[];
  shotKeyframes: ShotKeyframe[];
  layers: Layer[];
  characters: CreativeCharacter[];
  backgrounds: CreativeEnvironment[];
  variants: Array<{ id: string; shotId: string; label: string; approval: string; provider: string; model: string; createdAt: string }>;
  jobs: Job[];
  activities: Array<{ id: string; action: string; detail: string; createdAt: string }>;
  referenceClip: { id: string; originalName: string; mimeType: string; previewUrl: string; createdAt: string } | null;
  mediaAssets: Array<{
    id: string;
    originalName: string;
    mimeType: string;
    previewUrl: string;
    duration: number;
    createdAt: string;
  }>;
  mediaGroups: Array<{
    id: string;
    shotId: string;
    name: string;
    duration: number;
    createdAt: string;
    updatedAt: string;
    items: Array<{ mediaAssetId: string; keyframeId: string; start: number; duration: number; orderIndex: number; previewUrl: string; name: string }>;
  }>;
  thumbnailSelection: { mediaAssetId: string; keyframeId: string; source: string; updatedAt: string } | null;
  continuity: {
    style: string;
    palette: string;
    lighting: string;
    negativePrompt: string;
    masterSeed: number;
    imageProvider: string;
    imageModel: string;
    aspectRatio: string;
    locks: Record<string, boolean>;
    promptVersion: number;
    updatedAt: string;
  };
  entityVersions: Array<{
    id: string;
    entityType: "shot" | "keyframe" | "character" | "environment";
    entityId: string;
    label: string;
    isActive: number;
    provider: string;
    model: string;
    createdAt: string;
    kind: VersionKind;
    source: string;
    duration: number;
    annotations: string;
  }>;
  preferences: {
    undoLimit: number;
    defaultProvider: string;
    defaultModel: string;
  };
  history: { undoCount: number; redoCount: number; limit: number };
  ai: { configured: boolean; provider: string; model: string };
}

export type CreativeUsage = {
  sceneIds: string[];
  shotIds: string[];
  keyframeIds: string[];
  scriptMentions: number;
};

export type CreativeCharacter = {
  id: string;
  name: string;
  role: string;
  description: string;
  tags: string;
  color: string;
  asciiVisual: string;
  imagePrompt: string;
  referenceUrl: string;
  referenceUrls: string[];
  aliases: string[];
  identity: string;
  appearance: string;
  relationships: string;
  variants: Array<{ id: string; label: string; description: string; prompt: string; referenceUrl?: string; scopeIds: string[] }>;
  locks: Record<string, boolean>;
  continuityLocked: number;
  status: string;
  version: number;
  source: string;
  updatedAt: string;
  usage: CreativeUsage;
  issues: string[];
};

export type CreativeEnvironment = {
  id: string;
  name: string;
  description: string;
  tags: string;
  asciiVisual: string;
  imagePrompt: string;
  referenceUrl: string;
  referenceUrls: string[];
  aliases: string[];
  geography: string;
  atmosphere: string;
  recurringProps: string;
  variants: Array<{ id: string; label: string; description: string; prompt: string; referenceUrl?: string; scopeIds: string[] }>;
  locks: Record<string, boolean>;
  continuityLocked: number;
  status: string;
  version: number;
  source: string;
  updatedAt: string;
  usage: CreativeUsage;
  issues: string[];
};
