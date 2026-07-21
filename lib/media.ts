import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";

const execFileAsync = promisify(execFile);
const allowed = new Map([
  ["image/jpeg", ".jpg"], ["image/png", ".png"], ["image/webp", ".webp"], ["image/gif", ".gif"],
  ["video/mp4", ".mp4"], ["video/quicktime", ".mov"], ["video/webm", ".webm"],
  ["audio/mpeg", ".mp3"], ["audio/wav", ".wav"], ["audio/x-wav", ".wav"],
  ["audio/mp4", ".m4a"], ["audio/aac", ".aac"], ["audio/ogg", ".ogg"],
]);

export function isAllowedReference(mimeType: string) { return allowed.has(mimeType); }
export const isAllowedMedia = isAllowedReference;

export async function saveReferenceMedia(input: { id: string; bytes: Buffer; mimeType: string }) {
  const extension = allowed.get(input.mimeType);
  if (!extension) throw new Error("Supported media are JPG, PNG, WebP, GIF, MP4, MOV, WebM, MP3, WAV, M4A, AAC, and OGG.");
  const root = path.join(process.cwd(), "data", "uploads");
  await fs.mkdir(root, { recursive: true });
  const filePath = path.join(root, `${input.id}${extension}`);
  await fs.writeFile(filePath, input.bytes);
  if (input.mimeType.startsWith("image/") || input.mimeType.startsWith("audio/")) return { filePath, previewPath: filePath, previewMimeType: input.mimeType };
  const previewPath = path.join(root, `${input.id}-reference.jpg`);
  try {
    await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-ss", "00:00:01", "-i", filePath, "-frames:v", "1", "-vf", "scale=1280:-2", previewPath]);
  } catch {
    throw new Error("We could not extract a reference frame from this video. Try an MP4 or upload a still image.");
  }
  return { filePath, previewPath, previewMimeType: "image/jpeg" };
}
