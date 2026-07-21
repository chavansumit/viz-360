import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  addCreativeVariant,
  assertWorkspaceAccess,
  createCreativeEntity,
  deleteCreativeEntity,
  duplicateCreativeEntity,
  mergeCreativeEntities,
  recordProjectHistory,
  restoreCreativeVersion,
  updateCreativeEntity,
} from "@/lib/db";

const kind = z.enum(["character", "environment"]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), projectId: z.string().min(1), kind, name: z.string().min(1).max(120), referenceUrl: z.string().max(2000).optional() }),
  z.object({ action: z.literal("update"), projectId: z.string().min(1), kind, id: z.string().min(1), values: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("delete"), projectId: z.string().min(1), kind, id: z.string().min(1) }),
  z.object({ action: z.literal("duplicate"), projectId: z.string().min(1), kind, id: z.string().min(1) }),
  z.object({ action: z.literal("merge"), projectId: z.string().min(1), kind, targetId: z.string().min(1), sourceId: z.string().min(1) }),
  z.object({ action: z.literal("variant"), projectId: z.string().min(1), kind, id: z.string().min(1), label: z.string().min(1).max(120), description: z.string().min(3).max(2000), prompt: z.string().max(3000).optional(), referenceUrl: z.string().max(2000).optional(), scopeIds: z.array(z.string()).max(100).optional() }),
  z.object({ action: z.literal("restore-version"), projectId: z.string().min(1), kind, id: z.string().min(1), versionId: z.string().min(1) }),
]);

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Check the creative entity details and try again." }, { status: 400 });
  const input = parsed.data;
  try {
    recordProjectHistory(input.projectId, `${input.action} ${input.kind}`, session.workspaceId);
    if (input.action === "create") return NextResponse.json(createCreativeEntity(input), { status: 201 });
    if (input.action === "update") return NextResponse.json(updateCreativeEntity(input));
    if (input.action === "delete") return NextResponse.json(deleteCreativeEntity(input));
    if (input.action === "duplicate") return NextResponse.json(duplicateCreativeEntity(input), { status: 201 });
    if (input.action === "merge") return NextResponse.json(mergeCreativeEntities(input));
    if (input.action === "variant") return NextResponse.json(addCreativeVariant(input), { status: 201 });
    return NextResponse.json(restoreCreativeVersion(input));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update this production entity." }, { status: 422 });
  }
}
