import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, createJob } from "@/lib/db";

const jobSchema = z.object({
  projectId: z.string().min(1),
  type: z.enum(["script", "breakdown", "animatic", "image", "audio", "render"]),
  inputSnapshot: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = jobSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid job request", details: parsed.error.flatten() }, { status: 400 });
  return NextResponse.json(createJob(parsed.data.projectId, parsed.data.type, parsed.data.inputSnapshot), { status: 202 });
}
