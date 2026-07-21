import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, getProjectContinuity, recordProjectHistory, updateProjectContinuity } from "@/lib/db";

const schema = z.object({
  projectId: z.string().min(1), style: z.string().max(500).optional(), palette: z.string().max(1000).optional(),
  lighting: z.string().max(1000).optional(), negativePrompt: z.string().max(3000).optional(), masterSeed: z.number().int().min(0).max(2_147_483_647).optional(),
  imageProvider: z.string().max(100).optional(), imageModel: z.string().max(200).optional(), aspectRatio: z.string().max(20).optional(),
  locks: z.record(z.string(), z.boolean()).optional(),
});

async function authorize() {
  const session = await getSession();
  if (!session) return null;
  assertWorkspaceAccess(session.userId, session.workspaceId);
  return session;
}

export async function GET(request: Request) {
  if (!(await authorize())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId") || "";
  if (!projectId) return NextResponse.json({ error: "Project is required." }, { status: 400 });
  return NextResponse.json(getProjectContinuity(projectId));
}

export async function PATCH(request: Request) {
  const session = await authorize();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Check the project continuity settings." }, { status: 400 });
  const { projectId, ...values } = parsed.data;
  recordProjectHistory(projectId, "Update project continuity", session.workspaceId);
  return NextResponse.json(updateProjectContinuity(projectId, values));
}
