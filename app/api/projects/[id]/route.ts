import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, recordProjectHistory, saveScript, updateProject } from "@/lib/db";

const updateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("project"), values: z.record(z.string(), z.unknown()) }),
  z.object({ kind: z.literal("script"), content: z.string().max(100_000) }),
]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = updateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  const { id } = await context.params;
  recordProjectHistory(id, parsed.data.kind === "script" ? "Edit script" : "Edit project", session.workspaceId);
  const result = parsed.data.kind === "script" ? saveScript(id, parsed.data.content) : updateProject(id, parsed.data.values);
  return NextResponse.json(result);
}
