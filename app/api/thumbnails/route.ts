import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, clearProjectThumbnail, recordProjectHistory, setProjectThumbnail } from "@/lib/db";

const schema = z.object({
  projectId: z.string().min(1),
  mediaAssetId: z.string().min(1).optional(),
  keyframeId: z.string().optional(),
  mode: z.enum(["manual", "auto"]).default("manual"),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success || (parsed.data.mode === "manual" && !parsed.data.mediaAssetId)) {
    return NextResponse.json({ error: "Choose an image for the project thumbnail." }, { status: 400 });
  }
  recordProjectHistory(parsed.data.projectId, parsed.data.mode === "auto" ? "Use automatic project thumbnail" : "Set project thumbnail", session.workspaceId);
  try {
    const result = parsed.data.mode === "auto"
      ? clearProjectThumbnail(parsed.data.projectId)
      : setProjectThumbnail(parsed.data.projectId, parsed.data.mediaAssetId!, parsed.data.keyframeId || "");
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "That image is no longer available." }, { status: 404 });
  }
}
