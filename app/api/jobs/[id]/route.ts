import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, mutateJob } from "@/lib/db";

const actionSchema = z.object({ action: z.enum(["cancel", "retry", "pause", "resume"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = actionSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid job action" }, { status: 400 });
  const { id } = await context.params;
  return NextResponse.json(mutateJob(id, parsed.data.action));
}
