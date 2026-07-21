import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { getKeyframe } from "@/lib/db";

export const runtime = "nodejs";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const keyframe = getKeyframe((await params).id); if (!keyframe) return new NextResponse(null, { status: 404 });
  try { return new NextResponse(await fs.readFile(keyframe.filePath), { headers: { "Content-Type": keyframe.mimeType, "Cache-Control": "private, max-age=3600" } }); } catch { return new NextResponse(null, { status: 404 }); }
}
