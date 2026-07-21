import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, saveShotKeyframe } from "@/lib/db";

export const runtime = "nodejs";
const allowed = new Map([["image/jpeg", ".jpg"], ["image/png", ".png"], ["image/webp", ".webp"]]);
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const file = (await request.formData()).get("keyframe");
  if (!(file instanceof File) || !allowed.has(file.type) || file.size > 25 * 1024 * 1024) return NextResponse.json({ error: "Paste or upload a JPG, PNG, or WebP under 25 MB." }, { status: 400 });
  const id = `upload_${crypto.randomUUID().slice(0, 12)}`; const root = path.join(process.cwd(), "data", "uploads"); await fs.mkdir(root, { recursive: true });
  const filePath = path.join(root, `${id}${allowed.get(file.type)}`); await fs.writeFile(filePath, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json(saveShotKeyframe({ shotId: (await params).id, originalName: file.name || "Pasted keyframe", mimeType: file.type, filePath }));
}
