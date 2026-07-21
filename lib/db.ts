import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { Job, StudioData, VersionKind } from "./types";
import { composeShotTimeline } from "./timeline-compositor";

const globalForDb = globalThis as unknown as { viz360Db?: Database.Database };

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, avatar TEXT, createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, ownerId TEXT NOT NULL REFERENCES users(id), createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaceMembers (
  workspaceId TEXT NOT NULL REFERENCES workspaces(id), userId TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL,
  PRIMARY KEY (workspaceId, userId)
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, workspaceId TEXT NOT NULL REFERENCES workspaces(id), title TEXT NOT NULL, description TEXT NOT NULL,
  status TEXT NOT NULL, ratio TEXT NOT NULL, fps INTEGER NOT NULL, duration REAL NOT NULL, thumbnail TEXT NOT NULL,
  visualStyle TEXT NOT NULL DEFAULT 'Cinematic', featured INTEGER NOT NULL DEFAULT 0, deletedAt TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scripts (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), content TEXT NOT NULL, version INTEGER NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS storyboards (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), title TEXT NOT NULL, description TEXT NOT NULL,
  orderIndex INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS shots (
  id TEXT PRIMARY KEY, storyboardId TEXT NOT NULL REFERENCES storyboards(id), title TEXT NOT NULL, description TEXT NOT NULL,
  duration REAL NOT NULL, orderIndex INTEGER NOT NULL, status TEXT NOT NULL, camera TEXT NOT NULL, movement TEXT NOT NULL,
  lens TEXT NOT NULL, locked INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS layers (
  id TEXT PRIMARY KEY, shotId TEXT NOT NULL REFERENCES shots(id), name TEXT NOT NULL, type TEXT NOT NULL,
  start REAL NOT NULL, duration REAL NOT NULL, orderIndex INTEGER NOT NULL, color TEXT NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, muted INTEGER NOT NULL DEFAULT 0, payload TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), name TEXT NOT NULL, role TEXT NOT NULL,
  description TEXT NOT NULL, tags TEXT NOT NULL, color TEXT NOT NULL, continuityLocked INTEGER NOT NULL DEFAULT 0,
  asciiVisual TEXT NOT NULL DEFAULT '', imagePrompt TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS backgrounds (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), name TEXT NOT NULL, description TEXT NOT NULL,
  tags TEXT NOT NULL, continuityLocked INTEGER NOT NULL DEFAULT 0,
  asciiVisual TEXT NOT NULL DEFAULT '', imagePrompt TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY, shotId TEXT NOT NULL REFERENCES shots(id), label TEXT NOT NULL, approval TEXT NOT NULL,
  provider TEXT NOT NULL, model TEXT NOT NULL, prompt TEXT NOT NULL, inputSnapshot TEXT NOT NULL, parentVariantId TEXT,
  createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), type TEXT NOT NULL, status TEXT NOT NULL,
  progress INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, error TEXT, retryCount INTEGER NOT NULL DEFAULT 0,
  inputSnapshot TEXT NOT NULL, outputAsset TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS referenceClips (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), originalName TEXT NOT NULL,
  mimeType TEXT NOT NULL, filePath TEXT NOT NULL, previewPath TEXT NOT NULL, previewMimeType TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS keyframes (
  id TEXT PRIMARY KEY, shotId TEXT NOT NULL REFERENCES shots(id), originalName TEXT NOT NULL, mimeType TEXT NOT NULL,
  filePath TEXT NOT NULL, createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shotKeyframes (
  id TEXT PRIMARY KEY, shotId TEXT NOT NULL REFERENCES shots(id) ON DELETE CASCADE, title TEXT NOT NULL,
  description TEXT NOT NULL, time REAL NOT NULL, duration REAL NOT NULL, orderIndex INTEGER NOT NULL,
  camera TEXT NOT NULL, movement TEXT NOT NULL, lens TEXT NOT NULL, prompt TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), action TEXT NOT NULL, detail TEXT NOT NULL, createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaceSettings (
  workspaceId TEXT PRIMARY KEY REFERENCES workspaces(id), undoLimit INTEGER NOT NULL DEFAULT 2,
  defaultProvider TEXT NOT NULL DEFAULT 'ollama', defaultModel TEXT NOT NULL DEFAULT '', updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS aiProviderCredentials (
  workspaceId TEXT NOT NULL REFERENCES workspaces(id), provider TEXT NOT NULL, apiKeyCipher TEXT NOT NULL DEFAULT '',
  baseUrl TEXT NOT NULL DEFAULT '', defaultModel TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1, updatedAt TEXT NOT NULL,
  PRIMARY KEY (workspaceId, provider)
);
CREATE TABLE IF NOT EXISTS mediaAssets (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), originalName TEXT NOT NULL,
  mimeType TEXT NOT NULL, filePath TEXT NOT NULL, previewPath TEXT NOT NULL, previewMimeType TEXT NOT NULL,
  duration REAL NOT NULL DEFAULT 4, createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mediaGroups (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), shotId TEXT NOT NULL REFERENCES shots(id),
  name TEXT NOT NULL, duration REAL NOT NULL, metadata TEXT NOT NULL DEFAULT '{}', createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
  UNIQUE(projectId, shotId)
);
CREATE TABLE IF NOT EXISTS mediaGroupItems (
  groupId TEXT NOT NULL REFERENCES mediaGroups(id) ON DELETE CASCADE, mediaAssetId TEXT NOT NULL REFERENCES mediaAssets(id) ON DELETE CASCADE,
  keyframeId TEXT NOT NULL REFERENCES shotKeyframes(id) ON DELETE CASCADE, start REAL NOT NULL, duration REAL NOT NULL, orderIndex INTEGER NOT NULL,
  PRIMARY KEY(groupId, keyframeId)
);
CREATE TABLE IF NOT EXISTS projectContinuity (
  projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, style TEXT NOT NULL DEFAULT 'Cinematic',
  palette TEXT NOT NULL DEFAULT 'Natural cinematic color', lighting TEXT NOT NULL DEFAULT 'Motivated cinematic lighting',
  negativePrompt TEXT NOT NULL DEFAULT 'identity drift, wardrobe changes, inconsistent environment, watermark, logo, text overlay',
  masterSeed INTEGER NOT NULL DEFAULT 360, imageProvider TEXT NOT NULL DEFAULT 'pixazo', imageModel TEXT NOT NULL DEFAULT 'flux-1-schnell',
  aspectRatio TEXT NOT NULL DEFAULT '16:9', locks TEXT NOT NULL DEFAULT '{}', promptVersion INTEGER NOT NULL DEFAULT 1, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projectThumbnailSelections (
  projectId TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  mediaAssetId TEXT NOT NULL REFERENCES mediaAssets(id) ON DELETE CASCADE,
  keyframeId TEXT NOT NULL DEFAULT '', updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entityVersions (
  id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id), entityType TEXT NOT NULL, entityId TEXT NOT NULL,
  label TEXT NOT NULL, payload TEXT NOT NULL, isActive INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'manual', model TEXT NOT NULL DEFAULT '', createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS editorHistory (
  id TEXT PRIMARY KEY, workspaceId TEXT NOT NULL REFERENCES workspaces(id), projectId TEXT NOT NULL,
  stack TEXT NOT NULL, label TEXT NOT NULL, snapshot TEXT NOT NULL, createdAt TEXT NOT NULL
);
`;
function getDb() {
  // Turbopack preserves this connection across hot reloads. Re-run idempotent
  // schema statements so a newly added table migrates an already-open database.
  if (globalForDb.viz360Db) {
    globalForDb.viz360Db.exec(schema);
    ensureSchemaColumns(globalForDb.viz360Db);
    return globalForDb.viz360Db;
  }
  const dbPath =
    process.env.DATABASE_PATH || path.join(process.cwd(), "data", "viz360.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const connection = new Database(dbPath);
  connection.pragma("busy_timeout = 5000");
  connection.pragma("journal_mode = WAL");
  connection.pragma("foreign_keys = ON");
  connection.exec(schema);
  ensureSchemaColumns(connection);
  globalForDb.viz360Db = connection;
  return connection;
}

function ensureSchemaColumns(connection: Database.Database) {
  const ensure = (table: string, column: string, definition: string) => {
    const columns = connection.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!columns.some((item) => item.name === column)) connection.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  };
  ensure("characters", "asciiVisual", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "imagePrompt", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "referenceUrl", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "referenceUrls", "TEXT NOT NULL DEFAULT '[]'");
  ensure("characters", "aliases", "TEXT NOT NULL DEFAULT '[]'");
  ensure("characters", "identity", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "appearance", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "relationships", "TEXT NOT NULL DEFAULT ''");
  ensure("characters", "variants", "TEXT NOT NULL DEFAULT '[]'");
  ensure("characters", "locks", "TEXT NOT NULL DEFAULT '{}'");
  ensure("characters", "status", "TEXT NOT NULL DEFAULT 'ready'");
  ensure("characters", "version", "INTEGER NOT NULL DEFAULT 1");
  ensure("characters", "source", "TEXT NOT NULL DEFAULT 'manual'");
  ensure("characters", "updatedAt", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "asciiVisual", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "imagePrompt", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "referenceUrl", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "referenceUrls", "TEXT NOT NULL DEFAULT '[]'");
  ensure("backgrounds", "aliases", "TEXT NOT NULL DEFAULT '[]'");
  ensure("backgrounds", "geography", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "atmosphere", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "recurringProps", "TEXT NOT NULL DEFAULT ''");
  ensure("backgrounds", "variants", "TEXT NOT NULL DEFAULT '[]'");
  ensure("backgrounds", "locks", "TEXT NOT NULL DEFAULT '{}'");
  ensure("backgrounds", "status", "TEXT NOT NULL DEFAULT 'ready'");
  ensure("backgrounds", "version", "INTEGER NOT NULL DEFAULT 1");
  ensure("backgrounds", "source", "TEXT NOT NULL DEFAULT 'manual'");
  ensure("backgrounds", "updatedAt", "TEXT NOT NULL DEFAULT ''");
  ensure("projects", "featured", "INTEGER NOT NULL DEFAULT 0");
}

const db = {
  prepare(sql: string) {
    return getDb().prepare(sql);
  },
  transaction<T extends (...args: never[]) => unknown>(fn: T) {
    return getDb().transaction(fn);
  },
};

function now() {
  return new Date().toISOString();
}

function jsonValue<T>(value: unknown, fallback: T): T {
  try { return JSON.parse(String(value || "")) as T; }
  catch { return fallback; }
}

function searchableText(...values: unknown[]) {
  return values.map((value) => String(value || "")).join("\n").toLocaleLowerCase();
}

function mentionCount(text: string, terms: string[]) {
  return terms.reduce((count, term) => {
    const normalized = term.trim().toLocaleLowerCase();
    if (!normalized) return count;
    return Math.max(count, text.split(normalized).length - 1);
  }, 0);
}

function creativeTerms(entity: Record<string, unknown>, kind: "character" | "environment") {
  const name = String(entity.name || "").trim();
  const aliases = jsonValue<string[]>(entity.aliases, []).map((alias) => alias.trim()).filter(Boolean);
  const words = name.split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "")).filter(Boolean);
  const shorthand = kind === "character"
    ? (words.length > 1 && words[0].length >= 3 ? [words[0]] : [])
    : words.filter((word) => word.length >= 4 && !["interior", "exterior", "location"].includes(word.toLocaleLowerCase()));
  return [...new Set([name, ...aliases, ...shorthand].map((term) => term.toLocaleLowerCase()).filter(Boolean))];
}

function creativeUsage(
  entity: Record<string, unknown>,
  script: string,
  scenes: StudioData["scenes"],
  shots: StudioData["shots"],
  keyframes: StudioData["shotKeyframes"],
  kind: "character" | "environment",
) {
  const terms = creativeTerms(entity, kind);
  const matches = (text: string) => mentionCount(text.toLocaleLowerCase(), terms) > 0;
  const sceneIds = scenes.filter((scene) => matches(searchableText(scene.title, scene.description, scene.settings))).map((scene) => scene.id);
  const shotIds = shots.filter((shot) => matches(searchableText(shot.title, shot.description, shot.settings)) || sceneIds.includes(shot.storyboardId)).map((shot) => shot.id);
  const keyframeIds = keyframes.filter((frame) => matches(searchableText(frame.title, frame.description, frame.prompt, frame.settings)) || shotIds.includes(frame.shotId)).map((frame) => frame.id);
  return { sceneIds, shotIds, keyframeIds, scriptMentions: mentionCount(script.toLocaleLowerCase(), terms) };
}

function creativeIssues(entity: Record<string, unknown>, usage: ReturnType<typeof creativeUsage>) {
  const issues: string[] = [];
  const references = [String(entity.referenceUrl || ""), ...jsonValue<string[]>(entity.referenceUrls, [])].filter(Boolean);
  if (!references.length) issues.push("Missing visual reference");
  if (!Number(entity.continuityLocked || 0)) issues.push("Continuity unlocked");
  if (!usage.scriptMentions && !usage.sceneIds.length && !usage.shotIds.length) issues.push("Not linked to the current script");
  if (String(entity.status || "ready") === "outdated") issues.push("Update available");
  return issues;
}

export function seedDatabase() {
  const exists = db
    .prepare("SELECT id FROM users WHERE id = ?")
    .get("usr_sumit");
  if (exists) return;
  const createdAt = now();
  db.transaction(() => {
    db.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?)").run(
      "usr_sumit",
      "Sumit",
      "sumit@viz360.local",
      "",
      createdAt,
    );
    db.prepare("INSERT INTO workspaces VALUES (?, ?, ?, ?)").run(
      "ws_viz",
      "Sumit's Studio",
      "usr_sumit",
      createdAt,
    );
    db.prepare("INSERT INTO workspaceMembers VALUES (?, ?, ?)").run(
      "ws_viz",
      "usr_sumit",
      "owner",
    );
    db.prepare("INSERT OR IGNORE INTO workspaceSettings VALUES (?, 2, 'ollama', '', ?)").run(
      "ws_viz",
      createdAt,
    );
    const insertProject = db.prepare(`INSERT INTO projects
      (id, workspaceId, title, description, status, ratio, fps, duration, thumbnail, visualStyle, createdAt, updatedAt)
      VALUES (?, 'ws_viz', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    insertProject.run(
      "prj_explorer",
      "The Last Explorer",
      "A lone explorer follows a mysterious signal to a forgotten alpine observatory.",
      "in_progress",
      "16:9",
      24,
      135,
      "/media/last-explorer.png",
      "Cinematic expedition",
      createdAt,
      createdAt,
    );
    insertProject.run(
      "prj_neon",
      "Neon Future",
      "A courier crosses a rain-soaked megacity before sunrise.",
      "review",
      "9:16",
      24,
      58,
      "/media/last-explorer.png",
      "Neo-noir",
      createdAt,
      createdAt,
    );
    insertProject.run(
      "prj_echoes",
      "Echoes of Tomorrow",
      "An architect discovers a city remembering its own future.",
      "draft",
      "1:1",
      30,
      74,
      "/media/last-explorer.png",
      "Warm futurism",
      createdAt,
      createdAt,
    );
    db.prepare("INSERT INTO scripts VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      "scr_explorer",
      "prj_explorer",
      `EXT. MOUNTAIN PASS — DUSK\n\nA cold wind combs the pines. ARIA VALE, 28, follows a weak signal through the valley toward a solitary cabin.\n\nARIA\nThe coordinates never lie.\n\nINT. ELIAS'S CABIN — CONTINUOUS\n\nThe door gives way. Dust turns in her headlamp. On the desk: a field recorder, still running.\n\nELIAS (V.O.)\nIf you found this, the observatory is awake.\n\nEXT. OBSERVATORY RIDGE — NIGHT\n\nThe mountain opens above her. Ancient lenses rotate toward the stars.`,
      3,
      1,
      createdAt,
      createdAt,
    );
    const insertBoard = db.prepare(
      "INSERT INTO storyboards VALUES (?, 'prj_explorer', ?, ?, ?, ?, ?, ?)",
    );
    insertBoard.run(
      "sb_departure",
      "01 The Departure",
      "Aria enters the valley and finds the cabin.",
      0,
      0,
      "approved",
      "{}",
    );
    insertBoard.run(
      "sb_signal",
      "02 The Signal",
      "The cabin recording points to the observatory.",
      1,
      0,
      "in_review",
      "{}",
    );
    insertBoard.run(
      "sb_observatory",
      "03 The Observatory",
      "Aria reaches the dormant machine.",
      2,
      0,
      "draft",
      "{}",
    );
    const insertShot = db.prepare(`INSERT INTO shots
      (id, storyboardId, title, description, duration, orderIndex, status, camera, movement, lens, locked, hidden, settings)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '{}')`);
    insertShot.run(
      "shot_01",
      "sb_departure",
      "01 Valley Threshold",
      "Aria enters the alpine valley as the last light catches the cabin windows.",
      5,
      0,
      "approved",
      "Wide establishing",
      "Slow push",
      "24mm",
      1,
    );
    insertShot.run(
      "shot_02",
      "sb_departure",
      "02 The Arrival",
      "Aria approaches the cabin, following the signal across the wet stone path.",
      4,
      1,
      "needs_review",
      "Wide establishing",
      "Static",
      "24mm",
      0,
    );
    insertShot.run(
      "shot_03",
      "sb_departure",
      "03 Cabin Closer",
      "A warm window flickers against the cold mountain dusk.",
      3.2,
      2,
      "draft",
      "Medium",
      "Dolly in",
      "50mm",
      0,
    );
    insertShot.run(
      "shot_04",
      "sb_signal",
      "04 Aria Closeup",
      "Aria hears her father's voice from the recorder.",
      2.8,
      3,
      "approved",
      "Close-up",
      "Handheld",
      "85mm",
      1,
    );
    insertShot.run(
      "shot_05",
      "sb_signal",
      "05 Cabin Interior",
      "The recorder reveals a map of the observatory ridge.",
      4.5,
      4,
      "draft",
      "Insert",
      "Pan right",
      "35mm",
      0,
    );
    const insertLayer = db.prepare(`INSERT INTO layers
      (id, shotId, name, type, start, duration, orderIndex, color, locked, hidden, muted, payload)
      VALUES (?, 'shot_02', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    insertLayer.run(
      "ly_visual",
      "AI Animatic v2",
      "visual",
      0,
      4,
      0,
      "#5b4ce8",
      1,
      0,
      0,
      JSON.stringify({
        source: "/media/last-explorer.png",
        variant: "var_approved",
      }),
    );
    insertLayer.run(
      "ly_draw",
      "Rough Sketch v1",
      "drawing",
      0,
      4,
      1,
      "#8b5cf6",
      0,
      0,
      0,
      JSON.stringify({ strokes: [] }),
    );
    insertLayer.run(
      "ly_caption",
      "Aria walks through the valley…",
      "caption",
      0.2,
      3.4,
      2,
      "#b45309",
      0,
      0,
      0,
      "{}",
    );
    insertLayer.run(
      "ly_ambience",
      "Wind Through Pines.wav",
      "audio",
      0,
      4,
      3,
      "#047857",
      1,
      0,
      0,
      "{}",
    );
    insertLayer.run(
      "ly_music",
      "Ambient Score.mp3",
      "audio",
      0,
      4,
      4,
      "#1d4ed8",
      1,
      0,
      0,
      "{}",
    );
    insertLayer.run(
      "ly_voice",
      "VO_Aria_01.wav",
      "audio",
      0.35,
      3.1,
      5,
      "#7e22ce",
      0,
      0,
      0,
      "{}",
    );
    const insertCharacter = db.prepare(
      "INSERT INTO characters (id, projectId, name, role, description, tags, color, continuityLocked) VALUES (?, 'prj_explorer', ?, ?, ?, ?, ?, ?)",
    );
    insertCharacter.run(
      "char_aria",
      "Aria Vale",
      "Lead",
      "A resilient explorer returning to the mountains to resolve her father's disappearance.",
      "determined,curious,resilient",
      "#7c6cff",
      1,
    );
    insertCharacter.run(
      "char_elias",
      "Elias Vale",
      "Supporting",
      "Aria's missing father, heard through field recordings.",
      "mentor,scientist,secretive",
      "#d97706",
      1,
    );
    insertCharacter.run(
      "char_mara",
      "Mara Chen",
      "Supporting",
      "The expedition pilot coordinating Aria from base camp.",
      "practical,loyal",
      "#0ea5e9",
      0,
    );
    const insertBackground = db.prepare(
      "INSERT INTO backgrounds (id, projectId, name, description, tags, continuityLocked) VALUES (?, 'prj_explorer', ?, ?, ?, ?)",
    );
    insertBackground.run(
      "bg_valley",
      "Alpine Valley",
      "A remote valley at ember dusk, framed by black pines and snow peaks.",
      "dusk,mountain,cold",
      1,
    );
    insertBackground.run(
      "bg_cabin",
      "Elias's Cabin",
      "A weathered timber research cabin with warm tungsten practicals.",
      "interior,cabin,dust",
      1,
    );
    db.prepare(
      "INSERT INTO variants VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      "var_approved",
      "shot_02",
      "Approved",
      "approved",
      "mock",
      "viz360-cinematic-v1",
      "Preserve composition; deepen dusk atmosphere.",
      JSON.stringify({ shot: "shot_02", layer: "ly_visual" }),
      null,
      createdAt,
    );
    db.prepare(
      "INSERT INTO variants VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      "var_draft",
      "shot_02",
      "Draft 2",
      "draft",
      "mock",
      "viz360-cinematic-v1",
      "Add subtle mist and warm window light.",
      JSON.stringify({ shot: "shot_02", layer: "ly_visual" }),
      "var_approved",
      createdAt,
    );
    const insertJob = db.prepare(`INSERT INTO jobs
      (id, projectId, type, status, progress, provider, model, error, retryCount, inputSnapshot, outputAsset, createdAt, updatedAt)
      VALUES (?, 'prj_explorer', ?, ?, ?, 'mock', ?, ?, ?, ?, ?, ?, ?)`);
    insertJob.run(
      "job_render",
      "render",
      "processing",
      68,
      "mock-render-v1",
      null,
      0,
      JSON.stringify({ ratio: "16:9", fps: 24 }),
      null,
      createdAt,
      createdAt,
    );
    insertJob.run(
      "job_animatic",
      "animatic",
      "completed",
      100,
      "mock-animatic-v1",
      null,
      0,
      JSON.stringify({ shotId: "shot_02" }),
      "/media/last-explorer.png",
      createdAt,
      createdAt,
    );
    insertJob.run(
      "job_failed",
      "image",
      "failed",
      42,
      "mock-image-v1",
      "Reference image could not be decoded",
      1,
      JSON.stringify({ shotId: "shot_03" }),
      null,
      createdAt,
      createdAt,
    );
    const activity = db.prepare(
      "INSERT INTO activities VALUES (?, 'prj_explorer', ?, ?, ?)",
    );
    activity.run(
      "act_1",
      "Variant approved",
      "Aria approved AI Animatic v2 for 02 The Arrival.",
      createdAt,
    );
    activity.run(
      "act_2",
      "Script autosaved",
      "Script version 3 saved successfully.",
      createdAt,
    );
  })();
}

export function assertWorkspaceAccess(userId: string, workspaceId: string) {
  seedDatabase();
  const member = db
    .prepare(
      "SELECT role FROM workspaceMembers WHERE userId = ? AND workspaceId = ?",
    )
    .get(userId, workspaceId);
  if (!member) throw new Error("FORBIDDEN");
}

export function getWorkspaceSettings(workspaceId = "ws_viz") {
  const timestamp = now();
  db.prepare(
    "INSERT OR IGNORE INTO workspaceSettings (workspaceId, undoLimit, defaultProvider, defaultModel, updatedAt) VALUES (?, 2, 'ollama', '', ?)",
  ).run(workspaceId, timestamp);
  return db
    .prepare(
      "SELECT undoLimit, defaultProvider, defaultModel FROM workspaceSettings WHERE workspaceId = ?",
    )
    .get(workspaceId) as {
    undoLimit: number;
    defaultProvider: string;
    defaultModel: string;
  };
}

export function updateWorkspaceSettings(
  workspaceId: string,
  input: { undoLimit?: number; defaultProvider?: string; defaultModel?: string },
) {
  const current = getWorkspaceSettings(workspaceId);
  const next = {
    undoLimit: Math.max(2, Math.min(50, Math.round(input.undoLimit ?? current.undoLimit))),
    defaultProvider: input.defaultProvider ?? current.defaultProvider,
    defaultModel: input.defaultModel ?? current.defaultModel,
  };
  db.prepare(
    "UPDATE workspaceSettings SET undoLimit = ?, defaultProvider = ?, defaultModel = ?, updatedAt = ? WHERE workspaceId = ?",
  ).run(next.undoLimit, next.defaultProvider, next.defaultModel, now(), workspaceId);
  for (const stack of ["undo", "redo"]) {
    const stale = db
      .prepare(
        "SELECT id FROM editorHistory WHERE workspaceId = ? AND stack = ? ORDER BY createdAt DESC LIMIT -1 OFFSET ?",
      )
      .all(workspaceId, stack, next.undoLimit) as Array<{ id: string }>;
    const remove = db.prepare("DELETE FROM editorHistory WHERE id = ?");
    stale.forEach(({ id }) => remove.run(id));
  }
  return next;
}

export function getProviderCredential(workspaceId: string, provider: string) {
  return db
    .prepare(
      "SELECT provider, apiKeyCipher, baseUrl, defaultModel, enabled, updatedAt FROM aiProviderCredentials WHERE workspaceId = ? AND provider = ?",
    )
    .get(workspaceId, provider) as
    | {
        provider: string;
        apiKeyCipher: string;
        baseUrl: string;
        defaultModel: string;
        enabled: number;
        updatedAt: string;
      }
    | undefined;
}

export function saveProviderCredential(
  workspaceId: string,
  input: {
    provider: string;
    apiKeyCipher?: string;
    baseUrl?: string;
    defaultModel?: string;
    enabled?: boolean;
  },
) {
  const current = getProviderCredential(workspaceId, input.provider);
  db.prepare(
    `INSERT INTO aiProviderCredentials
      (workspaceId, provider, apiKeyCipher, baseUrl, defaultModel, enabled, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspaceId, provider) DO UPDATE SET
      apiKeyCipher = excluded.apiKeyCipher, baseUrl = excluded.baseUrl,
      defaultModel = excluded.defaultModel, enabled = excluded.enabled, updatedAt = excluded.updatedAt`,
  ).run(
    workspaceId,
    input.provider,
    input.apiKeyCipher ?? current?.apiKeyCipher ?? "",
    input.baseUrl ?? current?.baseUrl ?? "",
    input.defaultModel ?? current?.defaultModel ?? "",
    input.enabled === undefined ? current?.enabled ?? 1 : input.enabled ? 1 : 0,
    now(),
  );
  return getProviderCredential(workspaceId, input.provider);
}

type ProjectSnapshot = Record<
  | "projects"
  | "scripts"
  | "storyboards"
  | "shots"
  | "layers"
  | "shotKeyframes"
  | "keyframes"
  | "characters"
  | "backgrounds"
  | "variants"
  | "entityVersions"
  | "mediaGroups"
  | "mediaGroupItems"
  | "projectContinuity"
  | "projectThumbnailSelections",
  Array<Record<string, unknown>>
>;

function projectSnapshot(projectId: string): ProjectSnapshot {
  const scenes = db
    .prepare("SELECT id FROM storyboards WHERE projectId = ?")
    .all(projectId) as Array<{ id: string }>;
  const sceneIds = scenes.map(({ id }) => id);
  const shots = sceneIds.length
    ? (db
        .prepare(
          `SELECT id FROM shots WHERE storyboardId IN (${sceneIds.map(() => "?").join(",")})`,
        )
        .all(...sceneIds) as Array<{ id: string }>)
    : [];
  const shotIds = shots.map(({ id }) => id);
  const mediaGroups = db.prepare("SELECT * FROM mediaGroups WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>;
  const mediaGroupIds = mediaGroups.map((group) => String(group.id));
  const selectChildren = (table: string) =>
    shotIds.length
      ? (db
          .prepare(
            `SELECT * FROM ${table} WHERE shotId IN (${shotIds.map(() => "?").join(",")})`,
          )
          .all(...shotIds) as Array<Record<string, unknown>>)
      : [];
  return {
    projects: db.prepare("SELECT * FROM projects WHERE id = ?").all(projectId) as Array<Record<string, unknown>>,
    scripts: db.prepare("SELECT * FROM scripts WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    storyboards: db.prepare("SELECT * FROM storyboards WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    shots: sceneIds.length ? db.prepare(`SELECT * FROM shots WHERE storyboardId IN (${sceneIds.map(() => "?").join(",")})`).all(...sceneIds) as Array<Record<string, unknown>> : [],
    layers: selectChildren("layers"),
    shotKeyframes: selectChildren("shotKeyframes"),
    keyframes: selectChildren("keyframes"),
    characters: db.prepare("SELECT * FROM characters WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    backgrounds: db.prepare("SELECT * FROM backgrounds WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    variants: selectChildren("variants"),
    entityVersions: db.prepare("SELECT * FROM entityVersions WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    mediaGroups,
    mediaGroupItems: mediaGroupIds.length ? db.prepare(`SELECT * FROM mediaGroupItems WHERE groupId IN (${mediaGroupIds.map(() => "?").join(",")})`).all(...mediaGroupIds) as Array<Record<string, unknown>> : [],
    projectContinuity: db.prepare("SELECT * FROM projectContinuity WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
    projectThumbnailSelections: db.prepare("SELECT * FROM projectThumbnailSelections WHERE projectId = ?").all(projectId) as Array<Record<string, unknown>>,
  };
}

function insertSnapshotRows(table: keyof ProjectSnapshot, rows: Array<Record<string, unknown>>) {
  for (const row of rows) {
    const columns = Object.keys(row);
    db.prepare(
      `INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`,
    ).run(...columns.map((column) => row[column]));
  }
}

function restoreProjectSnapshot(projectId: string, snapshot: ProjectSnapshot) {
  db.transaction(() => {
    const currentScenes = db.prepare("SELECT id FROM storyboards WHERE projectId = ?").all(projectId) as Array<{ id: string }>;
    const sceneIds = currentScenes.map(({ id }) => id);
    const currentShots = sceneIds.length
      ? db.prepare(`SELECT id FROM shots WHERE storyboardId IN (${sceneIds.map(() => "?").join(",")})`).all(...sceneIds) as Array<{ id: string }>
      : [];
    const shotIds = currentShots.map(({ id }) => id);
    if (shotIds.length) {
      for (const table of ["layers", "shotKeyframes", "keyframes", "variants"])
        db.prepare(`DELETE FROM ${table} WHERE shotId IN (${shotIds.map(() => "?").join(",")})`).run(...shotIds);
    }
    db.prepare("DELETE FROM mediaGroups WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM projectContinuity WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM projectThumbnailSelections WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM entityVersions WHERE projectId = ?").run(projectId);
    if (sceneIds.length)
      db.prepare(`DELETE FROM shots WHERE storyboardId IN (${sceneIds.map(() => "?").join(",")})`).run(...sceneIds);
    db.prepare("DELETE FROM storyboards WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM scripts WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM characters WHERE projectId = ?").run(projectId);
    db.prepare("DELETE FROM backgrounds WHERE projectId = ?").run(projectId);
    const project = snapshot.projects[0];
    if (project) {
      const columns = Object.keys(project).filter((column) => column !== "id");
      db.prepare(`UPDATE projects SET ${columns.map((column) => `${column} = ?`).join(",")} WHERE id = ?`).run(
        ...columns.map((column) => project[column]),
        projectId,
      );
    }
    for (const table of ["scripts", "storyboards", "shots", "layers", "shotKeyframes", "keyframes", "characters", "backgrounds", "variants", "entityVersions", "mediaGroups", "mediaGroupItems", "projectContinuity", "projectThumbnailSelections"] as Array<keyof ProjectSnapshot>)
      insertSnapshotRows(table, snapshot[table]);
  })();
}

function pushHistorySnapshot(
  workspaceId: string,
  projectId: string,
  stack: "undo" | "redo",
  label: string,
  snapshot: ProjectSnapshot,
) {
  db.prepare(
    "INSERT INTO editorHistory (id, workspaceId, projectId, stack, label, snapshot, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(
    `hist_${crypto.randomUUID().slice(0, 12)}`,
    workspaceId,
    projectId,
    stack,
    label,
    JSON.stringify(snapshot),
    now(),
  );
  const limit = getWorkspaceSettings(workspaceId).undoLimit;
  const stale = db
    .prepare(
      "SELECT id FROM editorHistory WHERE workspaceId = ? AND projectId = ? AND stack = ? ORDER BY rowid DESC LIMIT -1 OFFSET ?",
    )
    .all(workspaceId, projectId, stack, limit) as Array<{ id: string }>;
  const remove = db.prepare("DELETE FROM editorHistory WHERE id = ?");
  stale.forEach(({ id }) => remove.run(id));
}

export function recordProjectHistory(projectId: string, label: string, workspaceId = "ws_viz") {
  pushHistorySnapshot(workspaceId, projectId, "undo", label, projectSnapshot(projectId));
  db.prepare("DELETE FROM editorHistory WHERE workspaceId = ? AND projectId = ? AND stack = 'redo'").run(workspaceId, projectId);
}

export function applyProjectHistory(
  projectId: string,
  direction: "undo" | "redo",
  workspaceId = "ws_viz",
) {
  const source = direction === "undo" ? "undo" : "redo";
  const destination = direction === "undo" ? "redo" : "undo";
  const entry = db
    .prepare(
      "SELECT id, label, snapshot FROM editorHistory WHERE workspaceId = ? AND projectId = ? AND stack = ? ORDER BY rowid DESC LIMIT 1",
    )
    .get(workspaceId, projectId, source) as
    | { id: string; label: string; snapshot: string }
    | undefined;
  if (!entry) return { applied: false, label: "" };
  const current = projectSnapshot(projectId);
  db.prepare("DELETE FROM editorHistory WHERE id = ?").run(entry.id);
  pushHistorySnapshot(workspaceId, projectId, destination, entry.label, current);
  restoreProjectSnapshot(projectId, JSON.parse(entry.snapshot) as ProjectSnapshot);
  return { applied: true, label: entry.label };
}

export function projectIdForEntity(
  kind: "project" | "scene" | "shot" | "keyframe" | "layer",
  id: string,
) {
  if (kind === "project") return id;
  if (kind === "scene")
    return (db.prepare("SELECT projectId FROM storyboards WHERE id = ?").get(id) as { projectId: string } | undefined)?.projectId;
  if (kind === "shot")
    return (db.prepare("SELECT b.projectId FROM shots s JOIN storyboards b ON b.id = s.storyboardId WHERE s.id = ?").get(id) as { projectId: string } | undefined)?.projectId;
  const table = kind === "keyframe" ? "shotKeyframes" : "layers";
  return (db.prepare(`SELECT b.projectId FROM ${table} e JOIN shots s ON s.id = e.shotId JOIN storyboards b ON b.id = s.storyboardId WHERE e.id = ?`).get(id) as { projectId: string } | undefined)?.projectId;
}

export function getStudioData(projectId = "prj_explorer"): StudioData {
  seedDatabase();
  advanceJobs();
  refreshProjectDuration(projectId, false);
  const activeProject = db
    .prepare("SELECT * FROM projects WHERE id = ? AND deletedAt IS NULL")
    .get(projectId) as StudioData["activeProject"] | undefined;
  if (!activeProject) throw new Error("NOT_FOUND");
  db.prepare(`UPDATE projects SET featured = 1
    WHERE id = (
      SELECT id FROM projects WHERE workspaceId = ? AND deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1
    ) AND NOT EXISTS (
      SELECT 1 FROM projects WHERE workspaceId = ? AND deletedAt IS NULL AND featured = 1
    )`).run(activeProject.workspaceId, activeProject.workspaceId);
  let script = db
    .prepare(
      "SELECT id, content, version, approved, updatedAt FROM scripts WHERE projectId = ? ORDER BY version DESC LIMIT 1",
    )
    .get(projectId) as StudioData["script"] | undefined;
  if (!script) {
    const timestamp = now();
    db.prepare("INSERT INTO scripts (id, projectId, content, version, approved, createdAt, updatedAt) VALUES (?, ?, '', 1, 0, ?, ?)").run(`scr_${crypto.randomUUID().slice(0, 8)}`, projectId, timestamp, timestamp);
    script = db.prepare("SELECT id, content, version, approved, updatedAt FROM scripts WHERE projectId = ? ORDER BY version DESC LIMIT 1").get(projectId) as StudioData["script"];
  }
  const scenes = db
    .prepare(
      "SELECT id, title, description, orderIndex, hidden, status, settings FROM storyboards WHERE projectId = ? ORDER BY orderIndex",
    )
    .all(projectId) as StudioData["scenes"];
  const boardIds = scenes.map((b) => b.id);
  const shots = boardIds.length
    ? db
        .prepare(
          `SELECT * FROM shots WHERE storyboardId IN (${boardIds.map(() => "?").join(",")}) ORDER BY orderIndex`,
        )
        .all(...boardIds)
    : [];
  const shotIds = (shots as Array<{ id: string }>).map((s) => s.id);
  const layers = shotIds.length
    ? db
        .prepare(
          `SELECT * FROM layers WHERE shotId IN (${shotIds.map(() => "?").join(",")}) ORDER BY orderIndex`,
        )
        .all(...shotIds)
    : [];
  const shotKeyframes = shotIds.length
    ? db
        .prepare(
          `SELECT * FROM shotKeyframes WHERE shotId IN (${shotIds.map(() => "?").join(",")}) ORDER BY orderIndex`,
        )
        .all(...shotIds)
    : [];
  const clip = db
    .prepare(
      "SELECT id, originalName, mimeType, createdAt FROM referenceClips WHERE projectId = ? ORDER BY createdAt DESC LIMIT 1",
    )
    .get(projectId) as
    | { id: string; originalName: string; mimeType: string; createdAt: string }
    | undefined;
  const preferences = getWorkspaceSettings(activeProject.workspaceId);
  const historyRows = db
    .prepare(
      "SELECT stack, COUNT(*) AS count FROM editorHistory WHERE workspaceId = ? AND projectId = ? GROUP BY stack",
    )
    .all(activeProject.workspaceId, projectId) as Array<{
    stack: "undo" | "redo";
    count: number;
  }>;
  const historyCount = Object.fromEntries(
    historyRows.map((row) => [row.stack, row.count]),
  );
  db.prepare("INSERT OR IGNORE INTO projectContinuity (projectId, style, aspectRatio, locks, updatedAt) VALUES (?, ?, ?, ?, ?)")
    .run(projectId, "Cinematic", activeProject.ratio, JSON.stringify({ characters: true, environments: true, style: true, aspectRatio: true, model: true, seed: true }), now());
  const continuityRow = db.prepare("SELECT * FROM projectContinuity WHERE projectId = ?").get(projectId) as Omit<StudioData["continuity"], "locks"> & { locks: string };
  const shotNames = new Map((shots as StudioData["shots"]).map((shot) => [shot.id, shot.title]));
  for (const layer of layers as StudioData["layers"]) {
    if (layer.type !== "ai_image") continue;
    try {
      const payload = JSON.parse(layer.payload || "{}") as { mediaId?: string; keyframeId?: string };
      if (!payload.mediaId || !payload.keyframeId) continue;
      const mediaExists = db.prepare("SELECT 1 FROM mediaAssets WHERE id = ?").get(payload.mediaId);
      if (!mediaExists) continue;
      const alreadyGrouped = db.prepare("SELECT 1 FROM mediaGroupItems items JOIN mediaGroups groups ON groups.id = items.groupId WHERE groups.projectId = ? AND groups.shotId = ? AND items.keyframeId = ?").get(projectId, layer.shotId, payload.keyframeId);
      if (alreadyGrouped) continue;
      addMediaToKeyframeGroup({ projectId, shotId: layer.shotId, mediaAssetId: payload.mediaId, keyframeId: payload.keyframeId, start: layer.start, duration: layer.duration, name: `${shotNames.get(layer.shotId) || "Shot"} · Keyframe images` });
    } catch { /* Legacy layer payloads remain usable as standalone media. */ }
  }
  const resolvedThumbnail = refreshProjectThumbnail(projectId);
  if (resolvedThumbnail?.source) activeProject.thumbnail = resolvedThumbnail.source;
  const mediaGroups = db.prepare("SELECT id, shotId, name, duration, createdAt, updatedAt FROM mediaGroups WHERE projectId = ? ORDER BY updatedAt DESC").all(projectId) as Array<Omit<StudioData["mediaGroups"][number], "items">>;
  const rawCharacters = db.prepare("SELECT * FROM characters WHERE projectId = ? ORDER BY name").all(projectId) as Array<Record<string, unknown>>;
  const characters = rawCharacters.map((row) => {
    const usage = creativeUsage(row, script.content, scenes, shots as StudioData["shots"], shotKeyframes as StudioData["shotKeyframes"], "character");
    const referenceUrls = [...new Set([String(row.referenceUrl || ""), ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean))];
    return {
      ...row,
      aliases: jsonValue<string[]>(row.aliases, []),
      referenceUrls,
      variants: jsonValue<StudioData["characters"][number]["variants"]>(row.variants, []),
      locks: jsonValue<Record<string, boolean>>(row.locks, { identity: true, face: true, body: true, hair: true, wardrobe: false, seed: true, model: true }),
      identity: String(row.identity || row.description || ""), appearance: String(row.appearance || row.description || ""), relationships: String(row.relationships || ""),
      status: String(row.status || "ready"), version: Number(row.version || 1), source: String(row.source || "manual"), updatedAt: String(row.updatedAt || ""),
      usage, issues: creativeIssues(row, usage),
    } as StudioData["characters"][number];
  });
  const rawBackgrounds = db.prepare("SELECT * FROM backgrounds WHERE projectId = ? ORDER BY name").all(projectId) as Array<Record<string, unknown>>;
  const backgrounds = rawBackgrounds.map((row) => {
    const usage = creativeUsage(row, script.content, scenes, shots as StudioData["shots"], shotKeyframes as StudioData["shotKeyframes"], "environment");
    const referenceUrls = [...new Set([String(row.referenceUrl || ""), ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean))];
    return {
      ...row,
      aliases: jsonValue<string[]>(row.aliases, []),
      referenceUrls,
      variants: jsonValue<StudioData["backgrounds"][number]["variants"]>(row.variants, []),
      locks: jsonValue<Record<string, boolean>>(row.locks, { geography: true, architecture: true, palette: true, lighting: false, props: true, seed: true, model: true }),
      geography: String(row.geography || row.description || ""), atmosphere: String(row.atmosphere || row.description || ""), recurringProps: String(row.recurringProps || ""),
      status: String(row.status || "ready"), version: Number(row.version || 1), source: String(row.source || "manual"), updatedAt: String(row.updatedAt || ""),
      usage, issues: creativeIssues(row, usage),
    } as StudioData["backgrounds"][number];
  });
  return {
    projects: db
      .prepare(
        "SELECT * FROM projects WHERE workspaceId = ? AND deletedAt IS NULL ORDER BY updatedAt DESC",
      )
      .all(activeProject.workspaceId) as StudioData["projects"],
    activeProject,
    script,
    scenes,
    storyboards: scenes,
    shots: shots as StudioData["shots"],
    shotKeyframes: shotKeyframes as StudioData["shotKeyframes"],
    layers: layers as StudioData["layers"],
    characters,
    backgrounds,
    variants: shotIds.length
      ? (db
          .prepare(
            `SELECT id, shotId, label, approval, provider, model, createdAt FROM variants WHERE shotId IN (${shotIds.map(() => "?").join(",")}) ORDER BY createdAt DESC`,
          )
          .all(...shotIds) as StudioData["variants"])
      : [],
    jobs: db
      .prepare(
        "SELECT id, projectId, type, status, progress, provider, model, error, inputSnapshot, createdAt, updatedAt FROM jobs WHERE projectId = ? ORDER BY createdAt DESC",
      )
      .all(projectId) as Job[],
    activities: db
      .prepare(
        "SELECT id, action, detail, createdAt FROM activities WHERE projectId = ? ORDER BY createdAt DESC",
      )
      .all(projectId) as StudioData["activities"],
    referenceClip: clip
      ? { ...clip, previewUrl: `/api/ai/reference/${clip.id}` }
      : null,
    mediaAssets: db
      .prepare(
        "SELECT id, originalName, mimeType, duration, createdAt FROM mediaAssets WHERE projectId = ? ORDER BY createdAt DESC",
      )
      .all(projectId)
      .map((asset) => ({
        ...(asset as Omit<StudioData["mediaAssets"][number], "previewUrl">),
        previewUrl: `/api/media/${(asset as { id: string }).id}`,
      })),
    mediaGroups: mediaGroups.map((group) => ({
      ...group,
      items: db.prepare(`SELECT i.mediaAssetId, i.keyframeId, i.start, i.duration, i.orderIndex,
        '/api/media/' || i.mediaAssetId AS previewUrl, a.originalName AS name
        FROM mediaGroupItems i JOIN mediaAssets a ON a.id = i.mediaAssetId WHERE i.groupId = ? ORDER BY i.orderIndex`)
        .all(group.id) as StudioData["mediaGroups"][number]["items"],
    })),
    thumbnailSelection: (() => {
      const selection = db.prepare(`SELECT selection.mediaAssetId, selection.keyframeId, selection.updatedAt,
        '/api/media/' || selection.mediaAssetId AS source
        FROM projectThumbnailSelections selection JOIN mediaAssets asset ON asset.id = selection.mediaAssetId
        WHERE selection.projectId = ?`).get(projectId) as StudioData["thumbnailSelection"] | undefined;
      return selection || null;
    })(),
    continuity: { ...continuityRow, locks: JSON.parse(continuityRow.locks || "{}") as Record<string, boolean> },
    entityVersions: (db
      .prepare(
        "SELECT id, entityType, entityId, label, payload, isActive, provider, model, createdAt FROM entityVersions WHERE projectId = ? ORDER BY createdAt ASC",
      )
      .all(projectId) as Array<Record<string, unknown>>)
      .map(entityVersionView) as StudioData["entityVersions"],
    preferences,
    history: {
      undoCount: Number(historyCount.undo || 0),
      redoCount: Number(historyCount.redo || 0),
      limit: preferences.undoLimit,
    },
    ai: {
      configured: Boolean(process.env.OPENAI_API_KEY),
      provider: process.env.OPENAI_API_KEY ? "openai" : "not configured",
      model: process.env.OPENAI_MODEL || "gpt-5.4",
    },
  };
}

export function createProject(input: {
  title: string;
  description: string;
  ratio: string;
  fps: number;
}) {
  seedDatabase();
  const id = `prj_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = now();
  db.prepare(
    `INSERT INTO projects
    (id, workspaceId, title, description, status, ratio, fps, duration, thumbnail, visualStyle, createdAt, updatedAt)
    VALUES (?, 'ws_viz', ?, ?, 'draft', ?, ?, 0, '/media/last-explorer.png', 'Cinematic', ?, ?)`,
  ).run(
    id,
    input.title,
    input.description,
    input.ratio,
    input.fps,
    timestamp,
    timestamp,
  );
  db.prepare("INSERT INTO scripts VALUES (?, ?, '', 1, 0, ?, ?)").run(
    `scr_${id}`,
    id,
    timestamp,
    timestamp,
  );
  db.prepare(
    "INSERT INTO activities VALUES (?, ?, 'Project created', ?, ?)",
  ).run(
    `act_${crypto.randomUUID()}`,
    id,
    `${input.title} was created.`,
    timestamp,
  );
  return db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
}

export function updateProject(
  projectId: string,
  input: Record<string, unknown>,
) {
  if (Number(input.featured || 0) === 1) {
    const project = db.prepare("SELECT workspaceId FROM projects WHERE id = ? AND deletedAt IS NULL").get(projectId) as { workspaceId: string } | undefined;
    if (!project) throw new Error("NOT_FOUND");
    db.transaction(() => {
      db.prepare("UPDATE projects SET featured = 0 WHERE workspaceId = ? AND deletedAt IS NULL").run(project.workspaceId);
      db.prepare("UPDATE projects SET featured = 1, updatedAt = ? WHERE id = ?").run(now(), projectId);
    })();
  }
  const allowed = [
    "title",
    "description",
    "ratio",
    "fps",
    "status",
    "visualStyle",
  ];
  const entries = Object.entries(input).filter(([key]) =>
    allowed.includes(key),
  );
  if (!entries.length)
    return db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
  entries.push(["updatedAt", now()]);
  db.prepare(
    `UPDATE projects SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
  ).run(...entries.map(([, value]) => value), projectId);
  return db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
}

function reindex(
  table: "storyboards" | "shots" | "shotKeyframes" | "layers",
  parentColumn: "projectId" | "storyboardId" | "shotId",
  parentId: string,
) {
  const rows = db
    .prepare(
      `SELECT id FROM ${table} WHERE ${parentColumn} = ? ORDER BY orderIndex, rowid`,
    )
    .all(parentId) as Array<{ id: string }>;
  const update = db.prepare(`UPDATE ${table} SET orderIndex = ? WHERE id = ?`);
  rows.forEach((row, index) => update.run(index, row.id));
}

function refreshHierarchyForShot(shotId: string) {
  const row = db.prepare(
    "SELECT s.storyboardId, b.projectId FROM shots s JOIN storyboards b ON b.id = s.storyboardId WHERE s.id = ?",
  ).get(shotId) as { storyboardId: string; projectId: string } | undefined;
  if (!row) return;
  refreshProjectDuration(row.projectId);
}

function refreshProjectDuration(projectId: string, touch = true) {
  const scenes = db.prepare("SELECT id, settings FROM storyboards WHERE projectId = ?").all(projectId) as Array<{ id: string; settings: string }>;
  let total = 0;
  const updateScene = db.prepare("UPDATE storyboards SET settings = ? WHERE id = ?");
  for (const scene of scenes) {
    const shotDuration = (db.prepare("SELECT COALESCE(SUM(duration), 0) AS duration FROM shots WHERE storyboardId = ? AND hidden = 0").get(scene.id) as { duration: number }).duration;
    let parsed: Record<string, unknown> = {};
    try { parsed = JSON.parse(scene.settings || "{}"); } catch { parsed = {}; }
    const duration = shotDuration || Math.max(1, Number(parsed.duration || 1));
    updateScene.run(JSON.stringify({ ...parsed, duration }), scene.id);
    total += duration;
  }
  if (touch) db.prepare("UPDATE projects SET duration = ?, updatedAt = ? WHERE id = ?").run(total, now(), projectId);
  else db.prepare("UPDATE projects SET duration = ? WHERE id = ?").run(total, projectId);
}

function deleteShotChildren(shotId: string) {
  db.prepare("DELETE FROM shotKeyframes WHERE shotId = ?").run(shotId);
  db.prepare("DELETE FROM keyframes WHERE shotId = ?").run(shotId);
  db.prepare("DELETE FROM variants WHERE shotId = ?").run(shotId);
  db.prepare("DELETE FROM layers WHERE shotId = ?").run(shotId);
}

export function deleteProject(projectId: string) {
  const project = db
    .prepare(
      "SELECT workspaceId FROM projects WHERE id = ? AND deletedAt IS NULL",
    )
    .get(projectId) as { workspaceId: string } | undefined;
  if (!project) throw new Error("NOT_FOUND");
  db.prepare(
    "UPDATE projects SET deletedAt = ?, updatedAt = ? WHERE id = ?",
  ).run(now(), now(), projectId);
  const next = db
    .prepare(
      "SELECT id FROM projects WHERE workspaceId = ? AND deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1",
    )
    .get(project.workspaceId) as { id: string } | undefined;
  return { deleted: true, nextProjectId: next?.id || null };
}

export function createScene(
  projectId: string,
  input: { title: string; description: string; duration?: number },
) {
  const project = db
    .prepare("SELECT id FROM projects WHERE id = ? AND deletedAt IS NULL")
    .get(projectId);
  if (!project) throw new Error("NOT_FOUND");
  const id = `scn_${crypto.randomUUID().slice(0, 8)}`;
  const orderIndex = (
    db
      .prepare(
        "SELECT COALESCE(MAX(orderIndex), -1) + 1 AS value FROM storyboards WHERE projectId = ?",
      )
      .get(projectId) as { value: number }
  ).value;
  db.prepare(
    "INSERT INTO storyboards (id, projectId, title, description, orderIndex, hidden, status, settings) VALUES (?, ?, ?, ?, ?, 0, 'draft', ?)",
  ).run(
    id,
    projectId,
    input.title,
    input.description,
    orderIndex,
    JSON.stringify({
      scriptExcerpt: input.description,
      duration: Math.max(1, input.duration || 8),
      visualPrompt: input.description,
      source: "manual",
    }),
  );
  refreshProjectDuration(projectId);
  return db
    .prepare(
      "SELECT id, title, description, orderIndex, hidden, status, settings FROM storyboards WHERE id = ?",
    )
    .get(id);
}

export function updateScene(sceneId: string, input: Record<string, unknown>) {
  if (typeof input.duration === "number") {
    const current = db
      .prepare("SELECT settings FROM storyboards WHERE id = ?")
      .get(sceneId) as { settings: string } | undefined;
    const parsed = current
      ? (JSON.parse(current.settings || "{}") as Record<string, unknown>)
      : {};
    input = {
      ...input,
      settings: { ...parsed, duration: Math.max(1, input.duration) },
    };
  }
  const allowed = [
    "title",
    "description",
    "orderIndex",
    "status",
    "hidden",
    "settings",
  ];
  const entries = Object.entries(input).filter(([key]) =>
    allowed.includes(key),
  );
  if (!entries.length)
    return db.prepare("SELECT * FROM storyboards WHERE id = ?").get(sceneId);
  db.prepare(
    `UPDATE storyboards SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
  ).run(
    ...entries.map(([, value]) =>
      typeof value === "object" ? JSON.stringify(value) : value,
    ),
    sceneId,
  );
  const scene = db.prepare("SELECT projectId FROM storyboards WHERE id = ?").get(sceneId) as { projectId: string };
  refreshProjectDuration(scene.projectId);
  return db.prepare("SELECT * FROM storyboards WHERE id = ?").get(sceneId);
}

export function deleteScene(sceneId: string) {
  const scene = db
    .prepare("SELECT projectId FROM storyboards WHERE id = ?")
    .get(sceneId) as { projectId: string } | undefined;
  if (!scene) throw new Error("NOT_FOUND");
  db.transaction(() => {
    const shots = db
      .prepare("SELECT id FROM shots WHERE storyboardId = ?")
      .all(sceneId) as Array<{ id: string }>;
    shots.forEach(({ id }) => deleteShotChildren(id));
    db.prepare("DELETE FROM shots WHERE storyboardId = ?").run(sceneId);
    db.prepare("DELETE FROM storyboards WHERE id = ?").run(sceneId);
    reindex("storyboards", "projectId", scene.projectId);
  })();
  refreshProjectDuration(scene.projectId);
  return { deleted: true };
}

export function createShot(
  sceneId: string,
  input: { title: string; description: string; duration?: number },
) {
  if (!db.prepare("SELECT id FROM storyboards WHERE id = ?").get(sceneId))
    throw new Error("NOT_FOUND");
  const id = `shot_${crypto.randomUUID().slice(0, 8)}`;
  const orderIndex = (
    db
      .prepare(
        "SELECT COALESCE(MAX(orderIndex), -1) + 1 AS value FROM shots WHERE storyboardId = ?",
      )
      .get(sceneId) as { value: number }
  ).value;
  db.prepare(
    "INSERT INTO shots (id, storyboardId, title, description, duration, orderIndex, status, camera, movement, lens, locked, hidden, settings) VALUES (?, ?, ?, ?, ?, ?, 'draft', 'Medium', 'Static', '50mm', 0, 0, ?)",
  ).run(
    id,
    sceneId,
    input.title,
    input.description,
    Math.max(0.5, input.duration || 4),
    orderIndex,
    JSON.stringify({
      scriptExcerpt: input.description,
      visualPrompt: input.description,
      source: "manual",
    }),
  );
  refreshHierarchyForShot(id);
  return db.prepare("SELECT * FROM shots WHERE id = ?").get(id);
}

export function deleteShot(shotId: string) {
  const shot = db
    .prepare("SELECT storyboardId FROM shots WHERE id = ?")
    .get(shotId) as { storyboardId: string } | undefined;
  if (!shot) throw new Error("NOT_FOUND");
  const parent = db.prepare("SELECT projectId FROM storyboards WHERE id = ?").get(shot.storyboardId) as { projectId: string };
  db.transaction(() => {
    deleteShotChildren(shotId);
    db.prepare("DELETE FROM shots WHERE id = ?").run(shotId);
    reindex("shots", "storyboardId", shot.storyboardId);
  })();
  refreshProjectDuration(parent.projectId);
  return { deleted: true };
}

export function createTextKeyframe(
  shotId: string,
  input: {
    title: string;
    description: string;
    duration?: number;
    time?: number;
    prompt?: string;
  },
) {
  const shot = db
    .prepare("SELECT duration, camera, movement, lens FROM shots WHERE id = ?")
    .get(shotId) as
    | { duration: number; camera: string; movement: string; lens: string }
    | undefined;
  if (!shot) throw new Error("NOT_FOUND");
  const id = `kf_${crypto.randomUUID().slice(0, 8)}`;
  const orderIndex = (
    db
      .prepare(
        "SELECT COALESCE(MAX(orderIndex), -1) + 1 AS value FROM shotKeyframes WHERE shotId = ?",
      )
      .get(shotId) as { value: number }
  ).value;
  const count = Math.max(1, orderIndex + 1);
  const time = Math.min(
    shot.duration,
    Math.max(0, input.time ?? (shot.duration * orderIndex) / count),
  );
  db.prepare(
    "INSERT INTO shotKeyframes (id, shotId, title, description, time, duration, orderIndex, camera, movement, lens, prompt, settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    id,
    shotId,
    input.title,
    input.description,
    time,
    Math.max(
      0.25,
      input.duration || Math.max(0.5, shot.duration / (count + 1)),
    ),
    orderIndex,
    shot.camera,
    shot.movement,
    shot.lens,
    input.prompt || input.description,
    JSON.stringify({ source: "manual" }),
  );
  refreshHierarchyForShot(shotId);
  return db.prepare("SELECT * FROM shotKeyframes WHERE id = ?").get(id);
}

export function updateTextKeyframe(
  keyframeId: string,
  input: Record<string, unknown>,
) {
  const allowed = [
    "title",
    "description",
    "time",
    "duration",
    "orderIndex",
    "camera",
    "movement",
    "lens",
    "prompt",
    "settings",
  ];
  const entries = Object.entries(input).filter(([key]) =>
    allowed.includes(key),
  );
  if (!entries.length)
    return db
      .prepare("SELECT * FROM shotKeyframes WHERE id = ?")
      .get(keyframeId);
  db.prepare(
    `UPDATE shotKeyframes SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
  ).run(
    ...entries.map(([, value]) =>
      typeof value === "object" ? JSON.stringify(value) : value,
    ),
    keyframeId,
  );
  const updated = db.prepare("SELECT * FROM shotKeyframes WHERE id = ?").get(keyframeId) as { shotId: string };
  refreshHierarchyForShot(updated.shotId);
  return updated;
}

export function deleteTextKeyframe(keyframeId: string) {
  const frame = db
    .prepare("SELECT shotId FROM shotKeyframes WHERE id = ?")
    .get(keyframeId) as { shotId: string } | undefined;
  if (!frame) throw new Error("NOT_FOUND");
  db.prepare("DELETE FROM shotKeyframes WHERE id = ?").run(keyframeId);
  reindex("shotKeyframes", "shotId", frame.shotId);
  return { deleted: true };
}

export function deleteLayer(layerId: string) {
  const layer = db
    .prepare("SELECT shotId FROM layers WHERE id = ?")
    .get(layerId) as { shotId: string } | undefined;
  if (!layer) throw new Error("NOT_FOUND");
  db.prepare("DELETE FROM layers WHERE id = ?").run(layerId);
  reindex("layers", "shotId", layer.shotId);
  return { deleted: true };
}

export function saveScript(projectId: string, content: string) {
  const timestamp = now();
  db.prepare(
    "UPDATE scripts SET content = ?, version = version + 1, approved = 0, updatedAt = ? WHERE projectId = ?",
  ).run(content, timestamp, projectId);
  return db
    .prepare(
      "SELECT id, content, version, approved, updatedAt FROM scripts WHERE projectId = ?",
    )
    .get(projectId);
}

export function updateShot(shotId: string, input: Record<string, unknown>) {
  const allowed = [
    "title",
    "description",
    "duration",
    "status",
    "camera",
    "movement",
    "lens",
    "locked",
    "hidden",
    "orderIndex",
  ];
  const entries = Object.entries(input).filter(([key]) =>
    allowed.includes(key),
  );
  if (!entries.length)
    return db.prepare("SELECT * FROM shots WHERE id = ?").get(shotId);
  db.prepare(
    `UPDATE shots SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
  ).run(...entries.map(([, value]) => value), shotId);
  if (typeof input.duration === "number") {
    const duration = Math.max(.5, input.duration);
    db.prepare("UPDATE shots SET duration = ? WHERE id = ?").run(duration, shotId);
    db.prepare("UPDATE layers SET start = MIN(start, MAX(0, ? - 0.25)), duration = MIN(duration, MAX(0.25, ? - MIN(start, MAX(0, ? - 0.25)))) WHERE shotId = ?").run(duration, duration, duration, shotId);
    db.prepare("UPDATE shotKeyframes SET time = MIN(time, MAX(0, ? - 0.25)), duration = MIN(duration, MAX(0.25, ? - MIN(time, MAX(0, ? - 0.25)))) WHERE shotId = ?").run(duration, duration, duration, shotId);
  }
  refreshHierarchyForShot(shotId);
  return db.prepare("SELECT * FROM shots WHERE id = ?").get(shotId);
}

export function updateLayer(layerId: string, input: Record<string, unknown>) {
  const allowed = [
    "name",
    "start",
    "duration",
    "orderIndex",
    "locked",
    "hidden",
    "muted",
    "payload",
  ];
  const entries = Object.entries(input).filter(([key]) =>
    allowed.includes(key),
  );
  if (!entries.length)
    return db.prepare("SELECT * FROM layers WHERE id = ?").get(layerId);
  db.prepare(
    `UPDATE layers SET ${entries.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
  ).run(
    ...entries.map(([, value]) =>
      typeof value === "object" ? JSON.stringify(value) : value,
    ),
    layerId,
  );
  const updated = db.prepare("SELECT * FROM layers WHERE id = ?").get(layerId) as { shotId: string };
  refreshHierarchyForShot(updated.shotId);
  return updated;
}

export function createLayer(
  shotId: string,
  input: { name: string; type: string; start?: number; duration?: number; payload?: Record<string, unknown> },
) {
  const shot = db
    .prepare("SELECT duration FROM shots WHERE id = ?")
    .get(shotId) as { duration: number } | undefined;
  if (!shot) throw new Error("NOT_FOUND");
  const id = `ly_${crypto.randomUUID().slice(0, 8)}`;
  const nextOrder = (
    db
      .prepare(
        "SELECT COALESCE(MAX(orderIndex), -1) + 1 AS value FROM layers WHERE shotId = ?",
      )
      .get(shotId) as { value: number }
  ).value;
  const colors: Record<string, string> = {
    keyframe: "#6555f5",
    ai_keyframe: "#7c3aed",
    image: "#2563eb",
    text: "#b45309",
    ai_image: "#0f766e",
    ai_video: "#9333ea",
    audio: "#047857",
    drawing: "#334155",
  };
  db.prepare(
    "INSERT INTO layers (id, shotId, name, type, start, duration, orderIndex, color, locked, hidden, muted, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)",
  ).run(
    id,
    shotId,
    input.name,
    input.type,
    Math.max(0, input.start || 0),
    Math.max(0.25, input.duration || shot.duration),
    nextOrder,
    colors[input.type] || "#64748b",
    JSON.stringify(input.payload || {}),
  );
  refreshHierarchyForShot(shotId);
  return db.prepare("SELECT * FROM layers WHERE id = ?").get(id);
}

export function saveMediaAsset(input: {
  id: string;
  projectId: string;
  originalName: string;
  mimeType: string;
  filePath: string;
  previewPath: string;
  previewMimeType: string;
  duration?: number;
}) {
  const timestamp = now();
  db.prepare(
    "INSERT INTO mediaAssets (id, projectId, originalName, mimeType, filePath, previewPath, previewMimeType, duration, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    input.id,
    input.projectId,
    input.originalName,
    input.mimeType,
    input.filePath,
    input.previewPath,
    input.previewMimeType,
    Math.max(.25, input.duration || (input.mimeType.startsWith("image/") ? 4 : 8)),
    timestamp,
  );
  return {
    id: input.id,
    originalName: input.originalName,
    mimeType: input.mimeType,
    previewUrl: `/api/media/${input.id}`,
    duration: Math.max(.25, input.duration || (input.mimeType.startsWith("image/") ? 4 : 8)),
    createdAt: timestamp,
  };
}

export function addMediaToKeyframeGroup(input: { projectId: string; shotId: string; mediaAssetId: string; keyframeId: string; start: number; duration: number; name: string }) {
  const timestamp = now();
  const existing = db.prepare("SELECT id FROM mediaGroups WHERE projectId = ? AND shotId = ?").get(input.projectId, input.shotId) as { id: string } | undefined;
  const groupId = existing?.id || `mg_${crypto.randomUUID().slice(0, 10)}`;
  db.transaction(() => {
    if (!existing) db.prepare("INSERT INTO mediaGroups (id, projectId, shotId, name, duration, metadata, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, '{}', ?, ?)")
      .run(groupId, input.projectId, input.shotId, input.name, input.start + input.duration, timestamp, timestamp);
    const orderIndex = (db.prepare("SELECT orderIndex FROM shotKeyframes WHERE id = ?").get(input.keyframeId) as { orderIndex?: number } | undefined)?.orderIndex || 0;
    db.prepare(`INSERT INTO mediaGroupItems (groupId, mediaAssetId, keyframeId, start, duration, orderIndex) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(groupId, keyframeId) DO UPDATE SET mediaAssetId = excluded.mediaAssetId, start = excluded.start, duration = excluded.duration, orderIndex = excluded.orderIndex`)
      .run(groupId, input.mediaAssetId, input.keyframeId, input.start, input.duration, orderIndex);
    const duration = (db.prepare("SELECT COALESCE(MAX(start + duration), 0) AS value FROM mediaGroupItems WHERE groupId = ?").get(groupId) as { value: number }).value;
    db.prepare("UPDATE mediaGroups SET name = ?, duration = ?, updatedAt = ? WHERE id = ?").run(input.name, duration, timestamp, groupId);
  })();
  return db.prepare("SELECT id, shotId, name, duration, createdAt, updatedAt FROM mediaGroups WHERE id = ?").get(groupId);
}

export function refreshProjectThumbnail(projectId: string) {
  const manual = db.prepare("SELECT mediaAssetId FROM projectThumbnailSelections WHERE projectId = ?").get(projectId) as { mediaAssetId: string } | undefined;
  const automatic = manual || db.prepare(`SELECT items.mediaAssetId
    FROM storyboards scenes
    JOIN shots ON shots.storyboardId = scenes.id
    JOIN mediaGroups groups ON groups.shotId = shots.id
    JOIN mediaGroupItems items ON items.groupId = groups.id
    WHERE scenes.projectId = ? AND scenes.hidden = 0 AND shots.hidden = 0
    ORDER BY scenes.orderIndex, shots.orderIndex, items.start, items.orderIndex LIMIT 1`).get(projectId) as { mediaAssetId: string } | undefined;
  if (!automatic?.mediaAssetId) return null;
  const source = `/api/media/${automatic.mediaAssetId}`;
  const project = db.prepare("SELECT thumbnail FROM projects WHERE id = ?").get(projectId) as { thumbnail: string } | undefined;
  if (project?.thumbnail !== source) {
    db.prepare("UPDATE projects SET thumbnail = ? WHERE id = ?").run(source, projectId);
  }
  return { mediaAssetId: automatic.mediaAssetId, source, manual: Boolean(manual) };
}

export function setProjectThumbnail(projectId: string, mediaAssetId: string, keyframeId = "") {
  const asset = db.prepare("SELECT id FROM mediaAssets WHERE id = ? AND projectId = ?").get(mediaAssetId, projectId);
  if (!asset) throw new Error("NOT_FOUND");
  const timestamp = now();
  db.prepare(`INSERT INTO projectThumbnailSelections (projectId, mediaAssetId, keyframeId, updatedAt) VALUES (?, ?, ?, ?)
    ON CONFLICT(projectId) DO UPDATE SET mediaAssetId = excluded.mediaAssetId, keyframeId = excluded.keyframeId, updatedAt = excluded.updatedAt`)
    .run(projectId, mediaAssetId, keyframeId, timestamp);
  return refreshProjectThumbnail(projectId);
}

export function clearProjectThumbnail(projectId: string) {
  db.prepare("DELETE FROM projectThumbnailSelections WHERE projectId = ?").run(projectId);
  return refreshProjectThumbnail(projectId);
}

export function hideTextLayersForShot(shotId: string) {
  db.prepare("UPDATE layers SET hidden = 1 WHERE shotId = ? AND type IN ('text', 'ai_keyframe', 'caption')").run(shotId);
  refreshHierarchyForShot(shotId);
}

export function getProjectContinuity(projectId: string) {
  const project = db.prepare("SELECT visualStyle, ratio FROM projects WHERE id = ?").get(projectId) as { visualStyle: string; ratio: string } | undefined;
  if (!project) throw new Error("NOT_FOUND");
  db.prepare("INSERT OR IGNORE INTO projectContinuity (projectId, style, aspectRatio, locks, updatedAt) VALUES (?, ?, ?, ?, ?)")
    .run(projectId, project.visualStyle, project.ratio, JSON.stringify({ characters: true, environments: true, style: true, aspectRatio: true, model: true, seed: true }), now());
  const row = db.prepare("SELECT * FROM projectContinuity WHERE projectId = ?").get(projectId) as Record<string, unknown>;
  return { ...row, locks: JSON.parse(String(row.locks || "{}")) as Record<string, boolean> };
}

export function updateProjectContinuity(projectId: string, input: Record<string, unknown>) {
  const current = getProjectContinuity(projectId) as Record<string, unknown>;
  const next = {
    style: String(input.style ?? current.style), palette: String(input.palette ?? current.palette), lighting: String(input.lighting ?? current.lighting),
    negativePrompt: String(input.negativePrompt ?? current.negativePrompt), masterSeed: Math.max(0, Math.round(Number(input.masterSeed ?? current.masterSeed))),
    imageProvider: String(input.imageProvider ?? current.imageProvider), imageModel: String(input.imageModel ?? current.imageModel),
    aspectRatio: String(input.aspectRatio ?? current.aspectRatio), locks: input.locks ?? current.locks,
    promptVersion: Number(current.promptVersion || 1) + 1,
  };
  db.prepare(`UPDATE projectContinuity SET style = ?, palette = ?, lighting = ?, negativePrompt = ?, masterSeed = ?, imageProvider = ?, imageModel = ?, aspectRatio = ?, locks = ?, promptVersion = ?, updatedAt = ? WHERE projectId = ?`)
    .run(next.style, next.palette, next.lighting, next.negativePrompt, next.masterSeed, next.imageProvider, next.imageModel, next.aspectRatio, JSON.stringify(next.locks), next.promptVersion, now(), projectId);
  const generated = db.prepare(`SELECT layers.id, layers.payload FROM layers JOIN shots ON shots.id = layers.shotId JOIN storyboards ON storyboards.id = shots.storyboardId WHERE storyboards.projectId = ? AND layers.type IN ('ai_image', 'ai_video')`).all(projectId) as Array<{ id: string; payload: string }>;
  const markOutdated = db.prepare("UPDATE layers SET payload = ? WHERE id = ?");
  db.transaction(() => generated.forEach((layer) => {
    try {
      const payload = JSON.parse(layer.payload || "{}") as Record<string, unknown>;
      markOutdated.run(JSON.stringify({ ...payload, generationState: "outdated", outdatedByContinuityVersion: next.promptVersion }), layer.id);
    } catch { /* Preserve malformed legacy payloads. */ }
  }))();
  return getProjectContinuity(projectId);
}

export function getMediaAsset(id: string) {
  return db.prepare("SELECT * FROM mediaAssets WHERE id = ?").get(id) as
    | { id: string; projectId: string; mimeType: string; filePath: string; previewPath: string; previewMimeType: string }
    | undefined;
}

export function splitLayerAt(layerId: string, playhead: number) {
  const layer = db.prepare("SELECT * FROM layers WHERE id = ?").get(layerId) as Record<string, unknown> | undefined;
  if (!layer) throw new Error("NOT_FOUND");
  const start = Number(layer.start);
  const duration = Number(layer.duration);
  const end = start + duration;
  if (playhead <= start || playhead >= end) throw new Error("Playhead must be inside the selected layer.");
  const secondId = `ly_${crypto.randomUUID().slice(0, 8)}`;
  db.transaction(() => {
    db.prepare("UPDATE layers SET duration = ? WHERE id = ?").run(Number((playhead - start).toFixed(2)), layerId);
    db.prepare(
      "UPDATE layers SET orderIndex = orderIndex + 1 WHERE shotId = ? AND orderIndex > ?",
    ).run(layer.shotId, layer.orderIndex);
    db.prepare(
      "INSERT INTO layers (id, shotId, name, type, start, duration, orderIndex, color, locked, hidden, muted, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      secondId,
      layer.shotId,
      `${layer.name} B`,
      layer.type,
      Number(playhead.toFixed(2)),
      Number((end - playhead).toFixed(2)),
      Number(layer.orderIndex) + 1,
      layer.color,
      layer.locked,
      layer.hidden,
      layer.muted,
      layer.payload,
    );
  })();
  refreshHierarchyForShot(String(layer.shotId));
  return { first: db.prepare("SELECT * FROM layers WHERE id = ?").get(layerId), second: db.prepare("SELECT * FROM layers WHERE id = ?").get(secondId) };
}

export function createEntityVersion(
  entityType: "shot" | "keyframe",
  entityId: string,
  options: { label?: string; provider?: string; model?: string; kind?: VersionKind; source?: string; duration?: number; annotations?: string } = {},
) {
  const table = entityType === "shot" ? "shots" : "shotKeyframes";
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(entityId) as Record<string, unknown> | undefined;
  if (!row) throw new Error("NOT_FOUND");
  const projectId = projectIdForEntity(entityType === "shot" ? "shot" : "keyframe", entityId);
  if (!projectId) throw new Error("NOT_FOUND");
  const count = (db.prepare("SELECT COUNT(*) AS count FROM entityVersions WHERE entityType = ? AND entityId = ?").get(entityType, entityId) as { count: number }).count;
  const id = `ver_${crypto.randomUUID().slice(0, 10)}`;
  const kind = options.kind || "script";
  const kindLabel: Record<VersionKind, string> = { script: "Original script", image: "AI image", animatic: "Animatic", import: "Imported media", drawing: "Hand-drawn sketch", blank: "Blank" };
  const versionMeta = { kind, source: options.source || "", duration: Math.max(.25, options.duration || Number(row.duration) || 1), annotations: options.annotations || "" };
  db.transaction(() => {
    db.prepare("UPDATE entityVersions SET isActive = 0 WHERE entityType = ? AND entityId = ?").run(entityType, entityId);
    db.prepare(
      "INSERT INTO entityVersions (id, projectId, entityType, entityId, label, payload, isActive, provider, model, createdAt) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
    ).run(id, projectId, entityType, entityId, options.label || `v1.${count} ${kindLabel[kind]}`, JSON.stringify({ ...row, __version: versionMeta }), options.provider || "manual", options.model || "", now());
  })();
  return entityVersionView(db.prepare("SELECT * FROM entityVersions WHERE id = ?").get(id) as Record<string, unknown>);
}

function entityVersionView(row: Record<string, unknown>) {
  let meta: { kind?: VersionKind; source?: string; duration?: number; annotations?: string } = {};
  try { meta = (JSON.parse(String(row.payload || "{}")) as { __version?: typeof meta }).__version || {}; }
  catch { /* Legacy versions remain valid script snapshots. */ }
  return {
    id: String(row.id), entityType: row.entityType as "shot" | "keyframe" | "character" | "environment", entityId: String(row.entityId),
    label: String(row.label), isActive: Number(row.isActive), provider: String(row.provider || "manual"),
    model: String(row.model || ""), createdAt: String(row.createdAt), kind: meta.kind || "script",
    source: meta.source || "", duration: Math.max(.25, Number(meta.duration || 1)), annotations: meta.annotations || "",
  };
}

export function activateEntityVersion(versionId: string) {
  const version = db.prepare("SELECT * FROM entityVersions WHERE id = ?").get(versionId) as { entityType: "shot" | "keyframe"; entityId: string; payload: string } | undefined;
  if (!version) throw new Error("NOT_FOUND");
  const table = version.entityType === "shot" ? "shots" : "shotKeyframes";
  const payload = JSON.parse(version.payload) as Record<string, unknown>;
  const allowed = version.entityType === "shot"
    ? ["title", "description", "duration", "status", "camera", "movement", "lens", "locked", "hidden", "orderIndex", "settings"]
    : ["title", "description", "time", "duration", "orderIndex", "camera", "movement", "lens", "prompt", "settings"];
  const entries = Object.entries(payload).filter(([key]) => allowed.includes(key));
  db.transaction(() => {
    db.prepare(`UPDATE ${table} SET ${entries.map(([key]) => `${key} = ?`).join(",")} WHERE id = ?`).run(...entries.map(([, value]) => value), version.entityId);
    db.prepare("UPDATE entityVersions SET isActive = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE entityType = ? AND entityId = ?").run(versionId, version.entityType, version.entityId);
  })();
  const projectId = projectIdForEntity(version.entityType === "shot" ? "shot" : "keyframe", version.entityId);
  if (projectId) refreshProjectDuration(projectId);
  return { activated: true, entityType: version.entityType, entityId: version.entityId };
}

export function renameEntityVersion(versionId: string, label: string) {
  db.prepare("UPDATE entityVersions SET label = ? WHERE id = ?").run(label.trim().slice(0, 120), versionId);
  const row = db.prepare("SELECT * FROM entityVersions WHERE id = ?").get(versionId) as Record<string, unknown> | undefined;
  if (!row) throw new Error("NOT_FOUND");
  return entityVersionView(row);
}

export function duplicateEntityVersion(versionId: string) {
  const source = db.prepare("SELECT * FROM entityVersions WHERE id = ?").get(versionId) as Record<string, unknown> | undefined;
  if (!source) throw new Error("NOT_FOUND");
  const count = (db.prepare("SELECT COUNT(*) AS count FROM entityVersions WHERE entityType = ? AND entityId = ?").get(source.entityType, source.entityId) as { count: number }).count;
  const id = `ver_${crypto.randomUUID().slice(0, 10)}`;
  db.transaction(() => {
    db.prepare("UPDATE entityVersions SET isActive = 0 WHERE entityType = ? AND entityId = ?").run(source.entityType, source.entityId);
    db.prepare("INSERT INTO entityVersions (id, projectId, entityType, entityId, label, payload, isActive, provider, model, createdAt) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)")
      .run(id, source.projectId, source.entityType, source.entityId, `v1.${count} ${String(source.label).replace(/^v\d+\.\d+\s*/, "")} copy`, source.payload, source.provider, source.model, now());
  })();
  return entityVersionView(db.prepare("SELECT * FROM entityVersions WHERE id = ?").get(id) as Record<string, unknown>);
}

export function deleteEntityVersion(versionId: string) {
  const current = db.prepare("SELECT entityType, entityId, isActive FROM entityVersions WHERE id = ?").get(versionId) as { entityType: "shot" | "keyframe"; entityId: string; isActive: number } | undefined;
  if (!current) throw new Error("NOT_FOUND");
  db.prepare("DELETE FROM entityVersions WHERE id = ?").run(versionId);
  const replacement = current.isActive
    ? db.prepare("SELECT id FROM entityVersions WHERE entityType = ? AND entityId = ? ORDER BY createdAt DESC LIMIT 1").get(current.entityType, current.entityId) as { id: string } | undefined
    : undefined;
  if (replacement) activateEntityVersion(replacement.id);
  return { deleted: true, replacementId: replacement?.id || null };
}

export function getExportComposition(kind: "scene" | "shot" | "keyframe", id: string) {
  const keyframe = kind === "keyframe"
    ? db.prepare("SELECT * FROM shotKeyframes WHERE id = ?").get(id) as { id: string; shotId: string; title: string; description: string; time: number; duration: number } | undefined
    : undefined;
  const shotId = kind === "shot" ? id : keyframe?.shotId;
  const shot = shotId
    ? db.prepare("SELECT * FROM shots WHERE id = ?").get(shotId) as { id: string; storyboardId: string; title: string; description: string; duration: number } | undefined
    : undefined;
  const sceneId = kind === "scene" ? id : shot?.storyboardId;
  const scene = sceneId
    ? db.prepare("SELECT * FROM storyboards WHERE id = ?").get(sceneId) as { id: string; projectId: string; title: string; description: string } | undefined
    : undefined;
  if (!scene) throw new Error("NOT_FOUND");
  const project = db.prepare("SELECT title, ratio, fps FROM projects WHERE id = ?").get(scene.projectId) as { title: string; ratio: string; fps: number };
  const studio = getStudioData(scene.projectId);
  type ExportItem = {
    title: string;
    description: string;
    duration: number;
    showText: boolean;
    imageSources: Array<{ source: string; sourceOffset: number }>;
  };
  const itemsForShot = (shotIdValue: string, duration: number): ExportItem[] =>
    composeShotTimeline(studio, shotIdValue, duration).map((segment) => ({
      title: segment.title,
      description: segment.description,
      duration: segment.duration,
      showText: segment.showText,
      imageSources: segment.visuals.map((visual) => ({ source: visual.source, sourceOffset: visual.sourceOffset })),
    }));

  let items: ExportItem[] = [];
  if (kind === "keyframe" && keyframe) {
    const frameEnd = keyframe.time + keyframe.duration;
    items = composeShotTimeline(studio, keyframe.shotId, shot?.duration || frameEnd)
      .flatMap((segment) => {
        const overlapStart = Math.max(segment.start, keyframe.time);
        const overlapEnd = Math.min(segment.start + segment.duration, frameEnd);
        if (overlapEnd <= overlapStart) return [];
        return [{
          title: keyframe.title,
          description: keyframe.description,
          duration: overlapEnd - overlapStart,
          showText: segment.showText,
          imageSources: segment.visuals.map((visual) => ({
            source: visual.source,
            sourceOffset: visual.sourceOffset + overlapStart - segment.start,
          })),
        }];
      });
  } else if (kind === "shot" && shot) {
    items = itemsForShot(shot.id, shot.duration);
  } else {
    const shots = studio.shots.filter((item) => item.storyboardId === scene.id && !item.hidden).sort((a, b) => a.orderIndex - b.orderIndex);
    items = shots.flatMap((sceneShot) => itemsForShot(sceneShot.id, sceneShot.duration));
  }
  if (!items.length) items = [{ title: scene.title, description: scene.description, duration: 4, showText: true, imageSources: [] }];
  return { project, scene, title: kind === "keyframe" ? keyframe!.title : kind === "shot" ? shot!.title : scene.title, items };
}

export function createJob(
  projectId: string,
  type: Job["type"],
  inputSnapshot: unknown,
) {
  const id = `job_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = now();
  db.prepare(
    `INSERT INTO jobs
    (id, projectId, type, status, progress, provider, model, error, retryCount, inputSnapshot, outputAsset, createdAt, updatedAt)
    VALUES (?, ?, ?, 'queued', 0, 'mock', ?, NULL, 0, ?, NULL, ?, ?)`,
  ).run(
    id,
    projectId,
    type,
    `mock-${type}-v1`,
    JSON.stringify(inputSnapshot),
    timestamp,
    timestamp,
  );
  return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id);
}

export function createAiJob(
  projectId: string,
  type: Extract<Job["type"], "script" | "breakdown" | "animatic">,
  inputSnapshot: unknown,
  provider = "openai",
  model = process.env.OPENAI_MODEL || "gpt-5.4",
) {
  const id = `job_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = now();
  db.prepare(
    `INSERT INTO jobs
    (id, projectId, type, status, progress, provider, model, error, retryCount, inputSnapshot, outputAsset, createdAt, updatedAt)
    VALUES (?, ?, ?, 'generating', 15, ?, ?, NULL, 0, ?, NULL, ?, ?)`,
  ).run(
    id,
    projectId,
    type,
    provider,
    model,
    JSON.stringify(inputSnapshot),
    timestamp,
    timestamp,
  );
  return id;
}

export function completeAiJob(jobId: string, detail: string) {
  const timestamp = now();
  const job = db
    .prepare("SELECT projectId, type FROM jobs WHERE id = ?")
    .get(jobId) as { projectId: string; type: string } | undefined;
  if (!job) return;
  const completed = db.prepare(
    "UPDATE jobs SET status = 'completed', progress = 100, updatedAt = ? WHERE id = ? AND status NOT IN ('paused', 'cancelled')",
  ).run(timestamp, jobId);
  if (!completed.changes) return;
  db.prepare("INSERT INTO activities VALUES (?, ?, ?, ?, ?)").run(
    `act_${crypto.randomUUID()}`,
    job.projectId,
    `${job.type === "script" ? "AI script generated" : "AI creative setup generated"}`,
    detail,
    timestamp,
  );
}

export function failAiJob(jobId: string, error: string) {
  db.prepare(
    "UPDATE jobs SET status = 'failed', error = ?, updatedAt = ? WHERE id = ? AND status NOT IN ('paused', 'cancelled')",
  ).run(error.slice(0, 500), now(), jobId);
}

export function saveReferenceClip(input: {
  projectId: string;
  originalName: string;
  mimeType: string;
  filePath: string;
  previewPath: string;
  previewMimeType: string;
}) {
  const id = `ref_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = now();
  db.prepare("INSERT INTO referenceClips VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    input.projectId,
    input.originalName,
    input.mimeType,
    input.filePath,
    input.previewPath,
    input.previewMimeType,
    timestamp,
  );
  db.prepare(
    "INSERT INTO activities VALUES (?, ?, 'Reference uploaded', ?, ?)",
  ).run(
    `act_${crypto.randomUUID()}`,
    input.projectId,
    `${input.originalName} is available for AI visual analysis.`,
    timestamp,
  );
  return {
    id,
    originalName: input.originalName,
    mimeType: input.mimeType,
    createdAt: timestamp,
    previewUrl: `/api/ai/reference/${id}`,
  };
}

export function getReferenceClip(id: string) {
  return db.prepare("SELECT * FROM referenceClips WHERE id = ?").get(id) as
    | {
        id: string;
        projectId: string;
        originalName: string;
        mimeType: string;
        filePath: string;
        previewPath: string;
        previewMimeType: string;
        createdAt: string;
      }
    | undefined;
}

export function getProjectReferenceClip(projectId: string) {
  return db
    .prepare(
      "SELECT * FROM referenceClips WHERE projectId = ? ORDER BY createdAt DESC LIMIT 1",
    )
    .get(projectId) as
    | {
        id: string;
        projectId: string;
        originalName: string;
        mimeType: string;
        filePath: string;
        previewPath: string;
        previewMimeType: string;
        createdAt: string;
      }
    | undefined;
}

export function saveCreativeSetup(
  projectId: string,
  setup: {
    characters: Array<{
      name: string;
      role: string;
      description: string;
      tags: string[];
      color: string;
      asciiVisual: string;
      imagePrompt: string;
    }>;
    backgrounds: Array<{ name: string; description: string; tags: string[]; asciiVisual: string; imagePrompt: string }>;
  },
) {
  const timestamp = now();
  const insertCharacter = db.prepare("INSERT INTO characters (id, projectId, name, role, description, tags, color, continuityLocked, asciiVisual, imagePrompt, identity, appearance, locks, status, version, source, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'ready', 1, 'script_ai', ?)");
  const insertBackground = db.prepare("INSERT INTO backgrounds (id, projectId, name, description, tags, continuityLocked, asciiVisual, imagePrompt, geography, atmosphere, locks, status, version, source, updatedAt) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'ready', 1, 'script_ai', ?)");
  const findCharacter = db.prepare("SELECT id, continuityLocked FROM characters WHERE projectId = ? AND lower(trim(name)) = lower(trim(?)) LIMIT 1");
  const findBackground = db.prepare("SELECT id, continuityLocked FROM backgrounds WHERE projectId = ? AND lower(trim(name)) = lower(trim(?)) LIMIT 1");
  const updateCharacter = db.prepare("UPDATE characters SET role = ?, description = ?, tags = ?, color = ?, asciiVisual = ?, imagePrompt = ?, identity = ?, appearance = ?, status = 'ready', source = 'script_ai', version = version + 1, updatedAt = ? WHERE id = ?");
  const updateBackground = db.prepare("UPDATE backgrounds SET description = ?, tags = ?, asciiVisual = ?, imagePrompt = ?, geography = ?, atmosphere = ?, status = 'ready', source = 'script_ai', version = version + 1, updatedAt = ? WHERE id = ?");
  let charactersSaved = 0;
  let backgroundsSaved = 0;
  db.transaction(() => {
    for (const character of setup.characters) {
      const existing = findCharacter.get(projectId, character.name) as { id: string; continuityLocked: number } | undefined;
      if (existing?.continuityLocked) continue;
      const locks = JSON.stringify({ identity: true, face: true, body: true, hair: true, wardrobe: false, seed: true, model: true });
      if (existing) updateCharacter.run(character.role, character.description, character.tags.join(","), character.color, character.asciiVisual, character.imagePrompt, character.description, character.description, timestamp, existing.id);
      else insertCharacter.run(`char_${crypto.randomUUID().slice(0, 8)}`, projectId, character.name, character.role, character.description, character.tags.join(","), character.color, character.asciiVisual, character.imagePrompt, character.description, character.description, locks, timestamp);
      charactersSaved += 1;
    }
    for (const background of setup.backgrounds) {
      const existing = findBackground.get(projectId, background.name) as { id: string; continuityLocked: number } | undefined;
      if (existing?.continuityLocked) continue;
      const locks = JSON.stringify({ geography: true, architecture: true, palette: true, lighting: false, props: true, seed: true, model: true });
      if (existing) updateBackground.run(background.description, background.tags.join(","), background.asciiVisual, background.imagePrompt, background.description, background.description, timestamp, existing.id);
      else insertBackground.run(`bg_${crypto.randomUUID().slice(0, 8)}`, projectId, background.name, background.description, background.tags.join(","), background.asciiVisual, background.imagePrompt, background.description, background.description, locks, timestamp);
      backgroundsSaved += 1;
    }
    db.prepare("UPDATE projects SET updatedAt = ? WHERE id = ?").run(
      timestamp,
      projectId,
    );
  })();
  return { charactersSaved, backgroundsSaved };
}

export function createCreativeEntity(input: {
  projectId: string;
  kind: "character" | "environment";
  name: string;
  referenceUrl?: string;
}) {
  const id = `${input.kind === "character" ? "char" : "bg"}_${crypto.randomUUID().slice(0, 8)}`;
  const name = input.name.trim().slice(0, 120) || (input.kind === "character" ? "Imported character" : "Imported environment");
  if (input.kind === "character") {
    db.prepare(`INSERT INTO characters
      (id, projectId, name, role, description, tags, color, continuityLocked, asciiVisual, imagePrompt, referenceUrl, referenceUrls, identity, appearance, locks, status, version, source, updatedAt)
      VALUES (?, ?, ?, 'Character', ?, ?, '#6c5ce7', 0, '', ?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)`)
      .run(id, input.projectId, name, `Define ${name}'s story role, identity, personality, and performance direction.`, input.referenceUrl ? "imported,reference" : "manual,draft", `Continuity character reference for ${name}. Preserve face, silhouette, wardrobe, proportions, and identifying details.`, input.referenceUrl || "", JSON.stringify(input.referenceUrl ? [input.referenceUrl] : []), `Define the permanent face, hair, age range, build, proportions, and identifying marks for ${name}.`, "Define base wardrobe, grooming, recurring props, and scene-specific appearance states.", JSON.stringify({ identity: true, face: true, body: true, hair: true, wardrobe: false, seed: true, model: true }), input.referenceUrl ? "upload" : "manual", now());
  } else {
    db.prepare(`INSERT INTO backgrounds
      (id, projectId, name, description, tags, continuityLocked, asciiVisual, imagePrompt, referenceUrl, referenceUrls, geography, atmosphere, recurringProps, locks, status, version, source, updatedAt)
      VALUES (?, ?, ?, ?, ?, 0, '', ?, ?, ?, ?, ?, '', ?, 'draft', 1, ?, ?)`)
      .run(id, input.projectId, name, `Define ${name}'s geography, architecture, lighting, palette, weather, and production purpose.`, input.referenceUrl ? "imported,reference" : "manual,draft", `Continuity environment reference for ${name}. Preserve geography, architecture, palette, lighting direction, and recurring props.`, input.referenceUrl || "", JSON.stringify(input.referenceUrl ? [input.referenceUrl] : []), `Define the stable geography, architecture, entrances, exits, scale, and spatial relationships for ${name}.`, "Define time of day, weather, palette, motivated lighting, texture, and atmosphere.", JSON.stringify({ geography: true, architecture: true, palette: true, lighting: false, props: true, seed: true, model: true }), input.referenceUrl ? "upload" : "manual", now());
  }
  db.prepare("UPDATE projects SET updatedAt = ? WHERE id = ?").run(now(), input.projectId);
  return input.kind === "character"
    ? db.prepare("SELECT * FROM characters WHERE id = ?").get(id)
    : db.prepare("SELECT * FROM backgrounds WHERE id = ?").get(id);
}

type CreativeKind = "character" | "environment";
function creativeTable(kind: CreativeKind) { return kind === "character" ? "characters" : "backgrounds"; }

function creativeRow(kind: CreativeKind, id: string) {
  return db.prepare(`SELECT * FROM ${creativeTable(kind)} WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
}

function snapshotCreativeVersion(kind: CreativeKind, row: Record<string, unknown>, label?: string) {
  const entityType = kind;
  db.prepare("INSERT INTO entityVersions (id, projectId, entityType, entityId, label, payload, isActive, provider, model, createdAt) VALUES (?, ?, ?, ?, ?, ?, 0, 'manual', '', ?)")
    .run(`ver_${crypto.randomUUID().slice(0, 10)}`, row.projectId, entityType, row.id, label || `v${Number(row.version || 1)} ${String(row.name || "Snapshot")}`, JSON.stringify({ ...row, __version: { kind: "script", source: String(row.referenceUrl || ""), duration: 1, annotations: "creative identity snapshot" } }), now());
}

function invalidateCreativeOutputs(projectId: string) {
  updateProjectContinuity(projectId, {});
}

export function updateCreativeEntity(input: { projectId: string; kind: CreativeKind; id: string; values: Record<string, unknown> }) {
  const row = creativeRow(input.kind, input.id);
  if (!row || row.projectId !== input.projectId) throw new Error("NOT_FOUND");
  snapshotCreativeVersion(input.kind, row);
  const common = ["name", "description", "tags", "asciiVisual", "imagePrompt", "referenceUrl", "status", "continuityLocked"];
  const allowed = input.kind === "character"
    ? [...common, "role", "color", "identity", "appearance", "relationships", "aliases", "referenceUrls", "variants", "locks"]
    : [...common, "geography", "atmosphere", "recurringProps", "aliases", "referenceUrls", "variants", "locks"];
  const entries = Object.entries(input.values).filter(([key]) => allowed.includes(key));
  if (!entries.length) return row;
  const serialized = entries.map(([key, value]) => [key, ["aliases", "referenceUrls", "variants", "locks"].includes(key) && typeof value !== "string" ? JSON.stringify(value) : value] as const);
  db.prepare(`UPDATE ${creativeTable(input.kind)} SET ${serialized.map(([key]) => `${key} = ?`).join(", ")}, version = version + 1, source = 'manual', updatedAt = ? WHERE id = ?`)
    .run(...serialized.map(([, value]) => value), now(), input.id);
  invalidateCreativeOutputs(input.projectId);
  return creativeRow(input.kind, input.id);
}

export function deleteCreativeEntity(input: { projectId: string; kind: CreativeKind; id: string }) {
  const row = creativeRow(input.kind, input.id);
  if (!row || row.projectId !== input.projectId) throw new Error("NOT_FOUND");
  db.transaction(() => {
    db.prepare("DELETE FROM entityVersions WHERE entityType = ? AND entityId = ?").run(input.kind, input.id);
    db.prepare(`DELETE FROM ${creativeTable(input.kind)} WHERE id = ?`).run(input.id);
  })();
  invalidateCreativeOutputs(input.projectId);
  return { deleted: true };
}

export function duplicateCreativeEntity(input: { projectId: string; kind: CreativeKind; id: string }) {
  const row = creativeRow(input.kind, input.id);
  if (!row || row.projectId !== input.projectId) throw new Error("NOT_FOUND");
  const id = `${input.kind === "character" ? "char" : "bg"}_${crypto.randomUUID().slice(0, 8)}`;
  const copy: Record<string, unknown> = { ...row, id, name: `${row.name} copy`, continuityLocked: 0, status: "draft", version: 1, source: "duplicate", updatedAt: now() };
  const columns = Object.keys(copy);
  db.prepare(`INSERT INTO ${creativeTable(input.kind)} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`).run(...columns.map((column) => copy[column]));
  return creativeRow(input.kind, id);
}

export function mergeCreativeEntities(input: { projectId: string; kind: CreativeKind; targetId: string; sourceId: string }) {
  const target = creativeRow(input.kind, input.targetId);
  const source = creativeRow(input.kind, input.sourceId);
  if (!target || !source || target.projectId !== input.projectId || source.projectId !== input.projectId || target.id === source.id) throw new Error("NOT_FOUND");
  const aliases = [...new Set([...jsonValue<string[]>(target.aliases, []), ...jsonValue<string[]>(source.aliases, []), String(source.name)])];
  const references = [...new Set([String(target.referenceUrl || ""), String(source.referenceUrl || ""), ...jsonValue<string[]>(target.referenceUrls, []), ...jsonValue<string[]>(source.referenceUrls, [])].filter(Boolean))];
  const tags = [...new Set(`${target.tags || ""},${source.tags || ""}`.split(",").map((tag) => tag.trim()).filter(Boolean))].join(",");
  snapshotCreativeVersion(input.kind, target, `Before merge with ${source.name}`);
  db.transaction(() => {
    db.prepare(`UPDATE ${creativeTable(input.kind)} SET aliases = ?, referenceUrls = ?, tags = ?, version = version + 1, updatedAt = ? WHERE id = ?`).run(JSON.stringify(aliases), JSON.stringify(references), tags, now(), target.id);
    db.prepare("UPDATE entityVersions SET entityId = ? WHERE entityType = ? AND entityId = ?").run(target.id, input.kind, source.id);
    db.prepare(`DELETE FROM ${creativeTable(input.kind)} WHERE id = ?`).run(source.id);
  })();
  invalidateCreativeOutputs(input.projectId);
  return creativeRow(input.kind, String(target.id));
}

export function addCreativeVariant(input: { projectId: string; kind: CreativeKind; id: string; label: string; description: string; prompt?: string; referenceUrl?: string; scopeIds?: string[] }) {
  const row = creativeRow(input.kind, input.id);
  if (!row || row.projectId !== input.projectId) throw new Error("NOT_FOUND");
  const variants = jsonValue<Array<Record<string, unknown>>>(row.variants, []);
  variants.push({ id: `cv_${crypto.randomUUID().slice(0, 8)}`, label: input.label, description: input.description, prompt: input.prompt || input.description, referenceUrl: input.referenceUrl || "", scopeIds: input.scopeIds || [] });
  return updateCreativeEntity({ projectId: input.projectId, kind: input.kind, id: input.id, values: { variants } });
}

export function restoreCreativeVersion(input: { projectId: string; kind: CreativeKind; id: string; versionId: string }) {
  const current = creativeRow(input.kind, input.id);
  const version = db.prepare("SELECT payload FROM entityVersions WHERE id = ? AND projectId = ? AND entityType = ? AND entityId = ?").get(input.versionId, input.projectId, input.kind, input.id) as { payload: string } | undefined;
  if (!current || !version) throw new Error("NOT_FOUND");
  snapshotCreativeVersion(input.kind, current, `Before restoring ${input.versionId}`);
  const payload = jsonValue<Record<string, unknown>>(version.payload, {});
  delete payload.__version;
  const allowed = Object.keys(current).filter((key) => !["id", "projectId"].includes(key));
  const entries = Object.entries(payload).filter(([key]) => allowed.includes(key));
  db.transaction(() => {
    db.prepare(`UPDATE ${creativeTable(input.kind)} SET ${entries.map(([key]) => `${key} = ?`).join(", ")}, version = version + 1, updatedAt = ? WHERE id = ?`).run(...entries.map(([, value]) => value), now(), input.id);
    db.prepare("UPDATE entityVersions SET isActive = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE entityType = ? AND entityId = ?").run(input.versionId, input.kind, input.id);
  })();
  invalidateCreativeOutputs(input.projectId);
  return creativeRow(input.kind, input.id);
}

export function resolveCreativePromptContext(projectId: string, text: string) {
  const haystack = text.toLocaleLowerCase();
  const select = (kind: CreativeKind) => (db.prepare(`SELECT * FROM ${creativeTable(kind)} WHERE projectId = ? ORDER BY name`).all(projectId) as Array<Record<string, unknown>>).filter((row) => {
    const terms = creativeTerms(row, kind);
    return terms.some((term) => haystack.includes(term));
  });
  const characters = select("character");
  const environments = select("environment");
  const characterBible = characters.map((row) => {
    const variants = jsonValue<Array<{ label: string; description: string; scopeIds?: string[] }>>(row.variants, []);
    return `[${row.id} v${row.version}] ${row.name} (${row.role}): IDENTITY ${row.identity || row.description}; APPEARANCE ${row.appearance || row.description}; RELATIONSHIPS ${row.relationships || "not specified"}; TAGS ${row.tags}; LOCKS ${row.locks}; REFERENCES ${[row.referenceUrl, ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean).join(", ") || "text-only"}; VARIANTS ${variants.map((variant) => `${variant.label}: ${variant.description}`).join(" | ") || "base appearance"}.`;
  }).join("\n");
  const environmentBible = environments.map((row) => {
    const variants = jsonValue<Array<{ label: string; description: string }>>(row.variants, []);
    return `[${row.id} v${row.version}] ${row.name}: GEOGRAPHY ${row.geography || row.description}; ATMOSPHERE ${row.atmosphere || row.description}; RECURRING PROPS ${row.recurringProps || "not specified"}; TAGS ${row.tags}; LOCKS ${row.locks}; REFERENCES ${[row.referenceUrl, ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean).join(", ") || "text-only"}; VARIANTS ${variants.map((variant) => `${variant.label}: ${variant.description}`).join(" | ") || "base state"}.`;
  }).join("\n");
  return {
    characters: characters.map((row) => ({ id: String(row.id), name: String(row.name), version: Number(row.version || 1), referenceUrls: [...new Set([String(row.referenceUrl || ""), ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean))] })),
    environments: environments.map((row) => ({ id: String(row.id), name: String(row.name), version: Number(row.version || 1), referenceUrls: [...new Set([String(row.referenceUrl || ""), ...jsonValue<string[]>(row.referenceUrls, [])].filter(Boolean))] })),
    characterBible,
    environmentBible,
  };
}

export function saveGeneratedScenes(
  projectId: string,
  result: {
    scenes: Array<{
      title: string;
      description: string;
      scriptExcerpt: string;
      duration: number;
      visualPrompt: string;
    }>;
  },
) {
  const timestamp = now();
  db.transaction(() => {
    const previousScenes = db
      .prepare("SELECT id FROM storyboards WHERE projectId = ?")
      .all(projectId) as Array<{ id: string }>;
    for (const scene of previousScenes) {
      const previousShots = db
        .prepare("SELECT id FROM shots WHERE storyboardId = ?")
        .all(scene.id) as Array<{ id: string }>;
      for (const shot of previousShots) {
        db.prepare("DELETE FROM shotKeyframes WHERE shotId = ?").run(shot.id);
        db.prepare("DELETE FROM keyframes WHERE shotId = ?").run(shot.id);
        db.prepare("DELETE FROM variants WHERE shotId = ?").run(shot.id);
        db.prepare("DELETE FROM layers WHERE shotId = ?").run(shot.id);
      }
      db.prepare("DELETE FROM shots WHERE storyboardId = ?").run(scene.id);
    }
    db.prepare("DELETE FROM storyboards WHERE projectId = ?").run(projectId);
    result.scenes.forEach((scene, index) =>
      db
        .prepare(
          "INSERT INTO storyboards VALUES (?, ?, ?, ?, ?, 0, 'draft', ?)",
        )
        .run(
          `scn_${crypto.randomUUID().slice(0, 8)}`,
          projectId,
          scene.title,
          scene.description,
          index,
          JSON.stringify({
            scriptExcerpt: scene.scriptExcerpt,
            duration: scene.duration,
            visualPrompt: scene.visualPrompt,
            generationState: "scene_ready",
            source: "ai",
            generatedAt: timestamp,
          }),
        ),
    );
    db.prepare("UPDATE projects SET updatedAt = ? WHERE id = ?").run(
      timestamp,
      projectId,
    );
    db.prepare(
      "INSERT INTO activities VALUES (?, ?, 'Scenes created', ?, ?)",
    ).run(
      `act_${crypto.randomUUID()}`,
      projectId,
      `${result.scenes.length} scenes were created from the current script.`,
      timestamp,
    );
  })();
  return { sceneCount: result.scenes.length };
}

export function saveGeneratedShots(
  sceneId: string,
  result: {
    shots: Array<{
      title: string;
      description: string;
      scriptExcerpt: string;
      duration: number;
      camera: string;
      movement: string;
      lens: string;
      visualPrompt: string;
    }>;
  },
) {
  const timestamp = now();
  const board = db
    .prepare("SELECT projectId FROM storyboards WHERE id = ?")
    .get(sceneId) as { projectId: string } | undefined;
  if (!board) throw new Error("NOT_FOUND");
  db.transaction(() => {
    const previous = db
      .prepare("SELECT id FROM shots WHERE storyboardId = ?")
      .all(sceneId) as Array<{ id: string }>;
    for (const shot of previous) {
      db.prepare("DELETE FROM shotKeyframes WHERE shotId = ?").run(shot.id);
      db.prepare("DELETE FROM keyframes WHERE shotId = ?").run(shot.id);
      db.prepare("DELETE FROM variants WHERE shotId = ?").run(shot.id);
      db.prepare("DELETE FROM layers WHERE shotId = ?").run(shot.id);
    }
    db.prepare("DELETE FROM shots WHERE storyboardId = ?").run(sceneId);
    const insert = db.prepare(
      "INSERT INTO shots (id, storyboardId, title, description, duration, orderIndex, status, camera, movement, lens, locked, hidden, settings) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, 0, 0, ?)",
    );
    result.shots.forEach((shot, index) =>
      insert.run(
        `shot_${crypto.randomUUID().slice(0, 8)}`,
        sceneId,
        shot.title,
        shot.description,
        shot.duration,
        index,
        shot.camera,
        shot.movement,
        shot.lens,
        JSON.stringify({
          scriptExcerpt: shot.scriptExcerpt,
          visualPrompt: shot.visualPrompt,
          generationState: "shot_ready",
          createdAt: timestamp,
        }),
      ),
    );
    db.prepare(
      "INSERT INTO activities VALUES (?, ?, 'Shots created', ?, ?)",
    ).run(
      `act_${crypto.randomUUID()}`,
      board.projectId,
      `${result.shots.length} shots were created for this scene.`,
      timestamp,
    );
  })();
  return { shotCount: result.shots.length };
}

export function saveGeneratedKeyframes(
  shotId: string,
  result: {
    keyframes: Array<{
      title: string;
      description: string;
      time: number;
      duration: number;
      camera: string;
      movement: string;
      lens: string;
      prompt: string;
    }>;
  },
  promptOptions: Record<string, boolean>,
) {
  const timestamp = now();
  const context = db
    .prepare(
      "SELECT storyboards.projectId AS projectId FROM shots JOIN storyboards ON storyboards.id = shots.storyboardId WHERE shots.id = ?",
    )
    .get(shotId) as { projectId: string } | undefined;
  if (!context) throw new Error("NOT_FOUND");
  db.transaction(() => {
    db.prepare("DELETE FROM shotKeyframes WHERE shotId = ?").run(shotId);
    const insert = db.prepare(
      "INSERT INTO shotKeyframes (id, shotId, title, description, time, duration, orderIndex, camera, movement, lens, prompt, settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    result.keyframes.forEach((frame, index) =>
      insert.run(
        `kf_${crypto.randomUUID().slice(0, 8)}`,
        shotId,
        frame.title,
        frame.description,
        frame.time,
        frame.duration,
        index,
        frame.camera,
        frame.movement,
        frame.lens,
        frame.prompt,
        JSON.stringify({
          promptOptions,
          source: "ai_text_fallback",
          createdAt: timestamp,
        }),
      ),
    );
    const shot = db
      .prepare("SELECT duration FROM shots WHERE id = ?")
      .get(shotId) as { duration: number };
    const layer = db
      .prepare(
        "SELECT id FROM layers WHERE shotId = ? AND type = 'ai_keyframe' ORDER BY orderIndex LIMIT 1",
      )
      .get(shotId) as { id: string } | undefined;
    const payload = JSON.stringify({
      keyframeCount: result.keyframes.length,
      promptOptions,
      state: "text_keyframes_ready",
    });
    if (layer)
      db.prepare(
        "UPDATE layers SET name = 'AI keyframes (text)', duration = ?, payload = ? WHERE id = ?",
      ).run(shot.duration, payload, layer.id);
    else
      db.prepare(
        "INSERT INTO layers (id, shotId, name, type, start, duration, orderIndex, color, locked, hidden, muted, payload) VALUES (?, ?, 'AI keyframes (text)', 'ai_keyframe', 0, ?, 0, '#6555f5', 0, 0, 0, ?)",
      ).run(
        `ly_${crypto.randomUUID().slice(0, 8)}`,
        shotId,
        shot.duration,
        payload,
      );
    db.prepare(
      "INSERT INTO activities VALUES (?, ?, 'Keyframes created', ?, ?)",
    ).run(
      `act_${crypto.randomUUID()}`,
      context.projectId,
      `${result.keyframes.length} textual keyframes were created for the selected shot.`,
      timestamp,
    );
  })();
  return { keyframeCount: result.keyframes.length };
}

// Compatibility exports for older screens/routes while the hierarchy UI moves to scene terminology.
export function saveGeneratedStoryboard(
  projectId: string,
  result: {
    sequences: Array<{
      title: string;
      description: string;
      scriptExcerpt: string;
      duration: number;
      visualPrompt: string;
    }>;
  },
) {
  const saved = saveGeneratedScenes(projectId, { scenes: result.sequences });
  return { ...saved, sequenceCount: saved.sceneCount };
}
export function saveAnimaticKeyframes(
  sceneId: string,
  result: {
    keyframes: Array<{
      title: string;
      description: string;
      duration: number;
      camera: string;
      movement: string;
      lens: string;
    }>;
  },
) {
  const saved = saveGeneratedShots(sceneId, {
    shots: result.keyframes.map((frame) => ({
      ...frame,
      scriptExcerpt: frame.description,
      visualPrompt: frame.description,
    })),
  });
  return { ...saved, keyframeCount: saved.shotCount };
}

export function saveShotKeyframe(input: {
  shotId: string;
  originalName: string;
  mimeType: string;
  filePath: string;
}) {
  const id = `key_${crypto.randomUUID().slice(0, 8)}`;
  const timestamp = now();
  db.transaction(() => {
    db.prepare("INSERT INTO keyframes VALUES (?, ?, ?, ?, ?, ?)").run(
      id,
      input.shotId,
      input.originalName,
      input.mimeType,
      input.filePath,
      timestamp,
    );
    const layer = db
      .prepare(
        "SELECT id FROM layers WHERE shotId = ? AND type = 'visual' ORDER BY orderIndex LIMIT 1",
      )
      .get(input.shotId) as { id: string } | undefined;
    const payload = JSON.stringify({
      source: `/api/keyframes/${id}`,
      keyframeId: id,
      originalName: input.originalName,
      state: "keyframe_ready",
    });
    if (layer)
      db.prepare(
        "UPDATE layers SET name = ?, payload = ?, hidden = 0 WHERE id = ?",
      ).run("Imported keyframe", payload, layer.id);
    else {
      const shot = db
        .prepare("SELECT duration FROM shots WHERE id = ?")
        .get(input.shotId) as { duration: number };
      db.prepare(
        "INSERT INTO layers (id, shotId, name, type, start, duration, orderIndex, color, locked, hidden, muted, payload) VALUES (?, ?, 'Imported keyframe', 'visual', 0, ?, 0, '#5b4ce8', 0, 0, 0, ?)",
      ).run(
        `ly_${crypto.randomUUID().slice(0, 8)}`,
        input.shotId,
        shot.duration,
        payload,
      );
    }
    const shotSettings = db
      .prepare("SELECT settings FROM shots WHERE id = ?")
      .get(input.shotId) as { settings: string };
    let settings: Record<string, unknown> = {};
    try {
      settings = JSON.parse(shotSettings.settings);
    } catch {
      /* retain an empty settings document */
    }
    db.prepare("UPDATE shots SET settings = ? WHERE id = ?").run(
      JSON.stringify({
        ...settings,
        keyframeSource: `/api/keyframes/${id}`,
        keyframeId: id,
        generationState: "keyframe_ready",
      }),
      input.shotId,
    );
  })();
  return { id, source: `/api/keyframes/${id}` };
}

export function getKeyframe(id: string) {
  return db.prepare("SELECT * FROM keyframes WHERE id = ?").get(id) as
    | {
        id: string;
        shotId: string;
        originalName: string;
        mimeType: string;
        filePath: string;
        createdAt: string;
      }
    | undefined;
}

export function mutateJob(jobId: string, action: "cancel" | "retry" | "pause" | "resume") {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId) as
    Job | undefined;
  if (!job) throw new Error("NOT_FOUND");
  if (
    action === "cancel" &&
    !["completed", "failed", "cancelled"].includes(job.status)
  ) {
    db.prepare(
      "UPDATE jobs SET status = 'cancelled', updatedAt = ? WHERE id = ?",
    ).run(now(), jobId);
  }
  if (action === "retry" && ["failed", "cancelled"].includes(job.status)) {
    db.prepare(
      "UPDATE jobs SET status = 'queued', progress = 0, error = NULL, retryCount = retryCount + 1, updatedAt = ? WHERE id = ?",
    ).run(now(), jobId);
  }
  if (action === "pause" && ["queued", "preparing", "generating", "processing"].includes(job.status)) {
    db.prepare("UPDATE jobs SET status = 'paused', updatedAt = ? WHERE id = ?").run(now(), jobId);
  }
  if (action === "resume" && job.status === "paused") {
    db.prepare("UPDATE jobs SET status = 'queued', updatedAt = ? WHERE id = ?").run(now(), jobId);
  }
  return db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId);
}

export function advanceJobs() {
  const active = db
    .prepare(
      "SELECT id, status, progress, updatedAt, type FROM jobs WHERE status IN ('queued','preparing','generating','processing')",
    )
    .all() as Array<Job & { type: string }>;
  const timestamp = now();
  const delay = Number(process.env.MOCK_JOB_DELAY_MS ?? 3500);
  for (const job of active) {
    const elapsed = Date.now() - new Date(job.updatedAt).getTime();
    if (elapsed < delay) continue;
    const next =
      job.status === "queued"
        ? ["preparing", 18]
        : job.status === "preparing"
          ? ["generating", 44]
          : job.status === "generating"
            ? ["processing", 78]
            : ["completed", 100];
    db.prepare(
      "UPDATE jobs SET status = ?, progress = ?, outputAsset = CASE WHEN ? = 'completed' THEN '/media/last-explorer.png' ELSE outputAsset END, updatedAt = ? WHERE id = ?",
    ).run(next[0], next[1], next[0], timestamp, job.id);
  }
}

export { db };
