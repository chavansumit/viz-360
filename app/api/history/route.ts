import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  applyProjectHistory,
  assertWorkspaceAccess,
  getStudioData,
} from "@/lib/db";

const schema = z.object({
  projectId: z.string().min(1),
  direction: z.enum(["undo", "redo"]),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid history request" }, { status: 400 });
  const result = applyProjectHistory(
    parsed.data.projectId,
    parsed.data.direction,
    session.workspaceId,
  );
  return NextResponse.json({ ...result, history: getStudioData(parsed.data.projectId).history });
}
