import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  assertWorkspaceAccess,
  createLayer,
  recordProjectHistory,
  saveMediaAsset,
} from "@/lib/db";
import { saveReferenceMedia } from "@/lib/media";

export const runtime = "nodejs";
const execFileAsync = promisify(execFile);
const schema = z.object({
  projectId: z.string().min(1),
  shotId: z.string().min(1),
  script: z.string().min(3).max(3000),
  duration: z.number().min(.5).max(120),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "A shot script is required to generate sound." }, { status: 400 });
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "viz360-sound-"));
  const aiff = path.join(temporary, "narration.aiff");
  const mp3 = path.join(temporary, "narration.mp3");
  try {
    await execFileAsync("say", ["-r", "178", "-o", aiff, parsed.data.script]);
    await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-i", aiff, "-codec:a", "libmp3lame", "-q:a", "3", mp3]);
    const id = `asset_${crypto.randomUUID().slice(0, 12)}`;
    const stored = await saveReferenceMedia({ id, bytes: await fs.readFile(mp3), mimeType: "audio/mpeg" });
    recordProjectHistory(parsed.data.projectId, "Generate sound", session.workspaceId);
    const asset = saveMediaAsset({
      id,
      projectId: parsed.data.projectId,
      originalName: "AI script narration.mp3",
      mimeType: "audio/mpeg",
      duration: parsed.data.duration,
      ...stored,
    });
    const layer = createLayer(parsed.data.shotId, {
      name: "AI script narration",
      type: "audio",
      start: 0,
      duration: parsed.data.duration,
      payload: { source: asset.previewUrl, mediaId: asset.id, generatedFrom: "script", engine: "macOS local voice" },
    });
    return NextResponse.json({ asset, layer }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Local sound generation failed." }, { status: 500 });
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}
