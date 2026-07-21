import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, saveReferenceClip } from "@/lib/db";
import { isAllowedReference, saveReferenceMedia } from "@/lib/media";

export const runtime = "nodejs";
const MAX_BYTES = 80 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const body = await request.formData();
  const projectId = body.get("projectId");
  const file = body.get("reference");
  if (typeof projectId !== "string" || !(file instanceof File)) return NextResponse.json({ error: "Choose one image or video reference first." }, { status: 400 });
  if (!isAllowedReference(file.type) || file.size > MAX_BYTES) return NextResponse.json({ error: "Use a JPG, PNG, WebP, MP4, MOV, or WebM reference under 80 MB." }, { status: 400 });
  try {
    const id = `upload_${crypto.randomUUID().slice(0, 12)}`;
    const stored = await saveReferenceMedia({ id, bytes: Buffer.from(await file.arrayBuffer()), mimeType: file.type });
    return NextResponse.json(saveReferenceClip({ projectId, originalName: file.name || "Reference", mimeType: file.type, ...stored }), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to prepare the reference." }, { status: 422 });
  }
}
