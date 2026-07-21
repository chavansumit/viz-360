import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  activateEntityVersion,
  assertWorkspaceAccess,
  createEntityVersion,
  deleteEntityVersion,
  duplicateEntityVersion,
  projectIdForEntity,
  recordProjectHistory,
  renameEntityVersion,
  splitLayerAt,
} from "@/lib/db";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("split-layer"), layerId: z.string().min(1), playhead: z.number().min(0) }),
  z.object({ action: z.literal("create-version"), entityType: z.enum(["shot", "keyframe"]), entityId: z.string().min(1), label: z.string().max(120).optional(), provider: z.string().max(80).optional(), model: z.string().max(200).optional(), kind: z.enum(["script", "image", "animatic", "import", "drawing", "blank"]).optional(), source: z.string().max(2000).optional(), duration: z.number().positive().max(3600).optional(), annotations: z.string().max(2000).optional() }),
  z.object({ action: z.literal("activate-version"), versionId: z.string().min(1), entityType: z.enum(["shot", "keyframe"]), entityId: z.string().min(1) }),
  z.object({ action: z.literal("rename-version"), versionId: z.string().min(1), entityType: z.enum(["shot", "keyframe"]), entityId: z.string().min(1), label: z.string().min(1).max(120) }),
  z.object({ action: z.literal("duplicate-version"), versionId: z.string().min(1), entityType: z.enum(["shot", "keyframe"]), entityId: z.string().min(1) }),
  z.object({ action: z.literal("delete-version"), versionId: z.string().min(1), entityType: z.enum(["shot", "keyframe"]), entityId: z.string().min(1) }),
]);

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid editor action" }, { status: 400 });
  try {
    if (parsed.data.action === "split-layer") {
      const projectId = projectIdForEntity("layer", parsed.data.layerId);
      if (projectId) recordProjectHistory(projectId, "Split layer", session.workspaceId);
      return NextResponse.json(splitLayerAt(parsed.data.layerId, parsed.data.playhead));
    }
    const kind = parsed.data.entityType === "shot" ? "shot" : "keyframe";
    const projectId = projectIdForEntity(kind, parsed.data.entityId);
    const actionLabels = { "create-version": "Create", "activate-version": "Switch", "rename-version": "Rename", "duplicate-version": "Duplicate", "delete-version": "Delete" } as const;
    if (projectId) recordProjectHistory(projectId, `${actionLabels[parsed.data.action]} ${kind} version`, session.workspaceId);
    if (parsed.data.action === "create-version") return NextResponse.json(createEntityVersion(parsed.data.entityType, parsed.data.entityId, parsed.data));
    if (parsed.data.action === "activate-version") return NextResponse.json(activateEntityVersion(parsed.data.versionId));
    if (parsed.data.action === "rename-version") return NextResponse.json(renameEntityVersion(parsed.data.versionId, parsed.data.label));
    if (parsed.data.action === "duplicate-version") return NextResponse.json(duplicateEntityVersion(parsed.data.versionId));
    return NextResponse.json(deleteEntityVersion(parsed.data.versionId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to complete the editor action." }, { status: 422 });
  }
}
