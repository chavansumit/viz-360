import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { generateCreativeSetup, getAiErrorMessage } from "@/lib/ai";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, getProjectReferenceClip, saveCreativeSetup } from "@/lib/db";

const schema = z.object({ projectId: z.string().min(1), script: z.string().min(40).max(50000), provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]), model: z.string().min(1).max(200) });
export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Generate or save a script before creating visual setup." }, { status: 400 });
  const reference = getProjectReferenceClip(parsed.data.projectId);
  const jobId = createAiJob(parsed.data.projectId, "breakdown", { referenceId: reference?.id || null, source: "script" }, parsed.data.provider, parsed.data.model);
  try {
    const imageDataUrl = reference ? await fs.readFile(reference.previewPath).then((image) => `data:${reference.previewMimeType};base64,${image.toString("base64")}`) : undefined;
    const setup = await generateCreativeSetup({ script: parsed.data.script, imageDataUrl, provider: parsed.data.provider, model: parsed.data.model, workspaceId: session.workspaceId });
    const saved = saveCreativeSetup(parsed.data.projectId, setup);
    completeAiJob(jobId, `${saved.charactersSaved} characters and ${saved.backgroundsSaved} environments were synchronized from the script${reference ? " and reference" : ""}.`);
    return NextResponse.json({ ...setup, ...saved, usedReference: Boolean(reference), provider: parsed.data.provider, model: parsed.data.model });
  } catch (error) {
    const message = getAiErrorMessage(error);
    failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: message.includes("not configured") ? 503 : 502 });
  }
}
