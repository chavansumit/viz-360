import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { getReferenceClip } from "@/lib/db";

export const runtime = "nodejs";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const clip = getReferenceClip((await params).id);
  if (!clip) return new NextResponse(null, { status: 404 });
  try { return new NextResponse(await fs.readFile(clip.previewPath), { headers: { "Content-Type": clip.previewMimeType, "Cache-Control": "private, max-age=3600" } }); }
  catch { return new NextResponse(null, { status: 404 }); }
}
