import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  assertWorkspaceAccess,
  createLayer,
  createScene,
  createShot,
  createTextKeyframe,
  deleteLayer,
  deleteProject,
  deleteScene,
  deleteShot,
  deleteTextKeyframe,
  projectIdForEntity,
  recordProjectHistory,
  updateLayer,
  updateProject,
  updateScene,
  updateShot,
  updateTextKeyframe,
} from "@/lib/db";

async function authorize() {
  const session = await getSession();
  if (!session) return null;
  assertWorkspaceAccess(session.userId, session.workspaceId);
  return session;
}

const createSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("scene"),
    parentId: z.string().min(1),
    values: z.object({
      title: z.string().min(2).max(120),
      description: z.string().min(3).max(3000),
      duration: z.number().positive().optional(),
    }),
  }),
  z.object({
    kind: z.literal("shot"),
    parentId: z.string().min(1),
    values: z.object({
      title: z.string().min(2).max(120),
      description: z.string().min(3).max(3000),
      duration: z.number().positive().optional(),
    }),
  }),
  z.object({
    kind: z.literal("keyframe"),
    parentId: z.string().min(1),
    values: z.object({
      title: z.string().min(2).max(120),
      description: z.string().min(3).max(3000),
      duration: z.number().positive().optional(),
      time: z.number().min(0).optional(),
      prompt: z.string().optional(),
    }),
  }),
  z.object({
    kind: z.literal("layer"),
    parentId: z.string().min(1),
    values: z.object({
      name: z.string().min(1).max(120),
      type: z.enum([
        "keyframe",
        "ai_keyframe",
        "image",
        "text",
        "ai_image",
        "ai_video",
        "audio",
        "drawing",
      ]),
      start: z.number().min(0).optional(),
      duration: z.number().positive().optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
]);

const mutationSchema = z.object({
  kind: z.enum(["project", "scene", "shot", "keyframe", "layer"]),
  id: z.string().min(1),
  values: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  if (!(await authorize()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid create request", issues: parsed.error.flatten() },
      { status: 400 },
    );
  const { kind, parentId, values } = parsed.data;
  const projectId =
    kind === "scene"
      ? parentId
      : projectIdForEntity(kind === "shot" ? "scene" : "shot", parentId);
  if (projectId)
    recordProjectHistory(projectId, `Create ${kind}`, "ws_viz");
  const result =
    kind === "scene"
      ? createScene(parentId, values)
      : kind === "shot"
        ? createShot(parentId, values)
        : kind === "keyframe"
          ? createTextKeyframe(parentId, values)
          : createLayer(parentId, values);
  return NextResponse.json(result, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await authorize()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = mutationSchema.safeParse(await request.json());
  if (!parsed.success || !parsed.data.values)
    return NextResponse.json(
      { error: "Invalid update request" },
      { status: 400 },
    );
  const { kind, id, values } = parsed.data;
  const projectId = projectIdForEntity(kind, id);
  if (projectId) recordProjectHistory(projectId, `Update ${kind}`, "ws_viz");
  const result =
    kind === "project"
      ? updateProject(id, values)
      : kind === "scene"
        ? updateScene(id, values)
        : kind === "shot"
          ? updateShot(id, values)
          : kind === "keyframe"
            ? updateTextKeyframe(id, values)
            : updateLayer(id, values);
  return NextResponse.json(result);
}

export async function DELETE(request: Request) {
  if (!(await authorize()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = mutationSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid delete request" },
      { status: 400 },
    );
  const { kind, id } = parsed.data;
  const projectId = projectIdForEntity(kind, id);
  if (projectId) recordProjectHistory(projectId, `Delete ${kind}`, "ws_viz");
  const result =
    kind === "project"
      ? deleteProject(id)
      : kind === "scene"
        ? deleteScene(id)
        : kind === "shot"
          ? deleteShot(id)
          : kind === "keyframe"
            ? deleteTextKeyframe(id)
            : deleteLayer(id);
  return NextResponse.json(result);
}
