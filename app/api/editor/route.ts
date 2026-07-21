import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, createLayer, projectIdForEntity, recordProjectHistory, updateLayer, updateShot } from "@/lib/db";

const editorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("shot"), id: z.string().min(1), values: z.record(z.string(), z.unknown()) }),
  z.object({ kind: z.literal("layer"), id: z.string().min(1), values: z.record(z.string(), z.unknown()) }),
]);

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = editorSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid editor mutation" }, { status: 400 });
  const projectId = projectIdForEntity(parsed.data.kind, parsed.data.id);
  if (projectId) recordProjectHistory(projectId, `Edit ${parsed.data.kind}`, session.workspaceId);
  return NextResponse.json(parsed.data.kind === "shot" ? updateShot(parsed.data.id, parsed.data.values) : updateLayer(parsed.data.id, parsed.data.values));
}

const createLayerSchema = z.object({ shotId: z.string().min(1), name: z.string().min(1).max(120), type: z.enum(["keyframe", "ai_keyframe", "image", "text", "ai_image", "ai_video", "audio"]), start: z.number().min(0).optional(), duration: z.number().positive().optional(), payload: z.record(z.string(), z.unknown()).optional() });

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = createLayerSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid layer" }, { status: 400 });
  const projectId = projectIdForEntity("shot", parsed.data.shotId);
  if (projectId) recordProjectHistory(projectId, "Create layer", session.workspaceId);
  return NextResponse.json(createLayer(parsed.data.shotId, parsed.data), { status: 201 });
}
