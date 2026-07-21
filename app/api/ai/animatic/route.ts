import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { generateAnimatic, getAiErrorMessage } from "@/lib/ai";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, saveAnimaticKeyframes } from "@/lib/db";
import { getProviderCatalog } from "@/lib/providers";

const schema = z.object({ projectId: z.string().min(1), storyboardId: z.string().min(1), title: z.string().min(1), script: z.string().min(30).max(12000) });
export async function POST(request: Request) {
  const session = await getSession(); if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({ error: "A sequence script is required." }, { status: 400 });
  const providers = await getProviderCatalog(); const selected = providers.find((provider) => provider.id === "ollama" && provider.configured) || providers.find((provider) => provider.configured);
  if (!selected) return NextResponse.json({ error: "Connect an AI provider before creating an animatic." }, { status: 503 });
  const model = selected.id === "ollama" && selected.models.includes("qwen3:8b") ? "qwen3:8b" : selected.defaultModel;
  const jobId = createAiJob(parsed.data.projectId, "animatic", { storyboardId: parsed.data.storyboardId, kind: "text_animatic" }, selected.id, model);
  try { const result = await generateAnimatic({ title: parsed.data.title, script: parsed.data.script, provider: selected.id, model }); const saved = saveAnimaticKeyframes(parsed.data.storyboardId, result); completeAiJob(jobId, `${saved.keyframeCount} textual keyframes created.`); return NextResponse.json({ ...saved, provider: selected.id, model }); }
  catch (error) { const message = getAiErrorMessage(error); failAiJob(jobId, message); return NextResponse.json({ error: message }, { status: 502 }); }
}
