import { NextResponse } from "next/server";
import { z } from "zod";
import { generateScenes, getAiErrorMessage } from "@/lib/ai";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, recordProjectHistory, resolveCreativePromptContext, saveGeneratedScenes } from "@/lib/db";
import { getProviderCatalog, preferredProvider } from "@/lib/providers";

const inputSchema = z.object({
  projectId: z.string().min(1), script: z.string().min(40).max(50000), title: z.string().min(1).max(120), ratio: z.string().min(1),
  provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]).optional(), model: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "A complete script is required before scenes can be created." }, { status: 400 });
  const catalog = await getProviderCatalog(session.workspaceId);
  const selected = catalog.find((item) => item.id === parsed.data.provider && item.configured) || preferredProvider(catalog, session.workspaceId);
  if (!selected) return NextResponse.json({ error: "Start Ollama locally or connect a cloud AI provider." }, { status: 503 });
  const model = parsed.data.model && selected.models.includes(parsed.data.model) ? parsed.data.model : selected.defaultModel;
  const jobId = createAiJob(parsed.data.projectId, "breakdown", { stage: "project_to_scenes" }, selected.id, model);
  try {
    const creative = resolveCreativePromptContext(parsed.data.projectId, parsed.data.script);
    const script = [parsed.data.script, creative.characterBible ? `\nPROJECT CHARACTER BIBLE:\n${creative.characterBible}` : "", creative.environmentBible ? `\nPROJECT ENVIRONMENT BIBLE:\n${creative.environmentBible}` : ""].filter(Boolean).join("\n\n");
    const result = await generateScenes({ ...parsed.data, script, provider: selected.id, model, workspaceId: session.workspaceId });
    recordProjectHistory(parsed.data.projectId, "Generate scenes", session.workspaceId);
    const saved = saveGeneratedScenes(parsed.data.projectId, result);
    completeAiJob(jobId, `${saved.sceneCount} scenes created from the current script.`);
    return NextResponse.json({ ...saved, provider: selected.id, model, creativeContext: { characters: creative.characters, environments: creative.environments } });
  } catch (error) {
    const message = getAiErrorMessage(error); failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
