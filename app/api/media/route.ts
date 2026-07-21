import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, saveMediaAsset } from "@/lib/db";
import { isAllowedMedia, saveReferenceMedia } from "@/lib/media";

export const runtime = "nodejs";
const MAX_BYTES = 100 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const form = await request.formData();
  const projectId = form.get("projectId");
  const file = form.get("media");
  if (typeof projectId !== "string" || !(file instanceof File))
    return NextResponse.json({ error: "Choose a media file first." }, { status: 400 });
  if (!isAllowedMedia(file.type) || file.size > MAX_BYTES)
    return NextResponse.json({ error: "Use JPG, PNG, WebP, GIF, MP4, MOV, WebM, MP3, WAV, M4A, AAC, or OGG under 100 MB." }, { status: 400 });
  try {
    const id = `asset_${crypto.randomUUID().slice(0, 12)}`;
    const stored = await saveReferenceMedia({ id, bytes: Buffer.from(await file.arrayBuffer()), mimeType: file.type });
    return NextResponse.json(saveMediaAsset({
      id,
      projectId,
      originalName: file.name || "Imported media",
      mimeType: file.type,
      ...stored,
    }), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to import media." }, { status: 422 });
  }
}
