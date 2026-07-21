import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, createProject, getStudioData } from "@/lib/db";

const projectSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(1000),
  ratio: z.enum(["16:9", "9:16", "1:1", "4:5"]),
  fps: z.number().int().min(12).max(60),
});

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "prj_explorer";
  try {
    return NextResponse.json(getStudioData(projectId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load project" }, { status: 404 });
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = projectSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid project", details: parsed.error.flatten() }, { status: 400 });
  return NextResponse.json(createProject(parsed.data), { status: 201 });
}
