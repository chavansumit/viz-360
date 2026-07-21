import { NextResponse } from "next/server";
import { z } from "zod";
import { generateShots, getAiErrorMessage } from "@/lib/ai";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, recordProjectHistory, resolveCreativePromptContext, saveGeneratedShots } from "@/lib/db";
import { getProviderCatalog, preferredProvider } from "@/lib/providers";

const inputSchema = z.object({
  projectId: z.string().min(1), sceneId: z.string().min(1), sceneTitle: z.string().min(1), sceneDescription: z.string().min(1),
  script: z.string().min(20).max(16000), ratio: z.string().min(1), projectTitle: z.string().min(1),
  provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]).optional(), model: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "This scene needs script context before shots can be created." }, { status: 400 });
  const catalog = await getProviderCatalog(session.workspaceId);
  const selected = catalog.find((item) => item.id === parsed.data.provider && item.configured) || preferredProvider(catalog, session.workspaceId);
  if (!selected) return NextResponse.json({ error: "Start Ollama locally or connect a cloud AI provider." }, { status: 503 });
  const model = parsed.data.model && selected.models.includes(parsed.data.model) ? parsed.data.model : selected.defaultModel;
  const jobId = createAiJob(parsed.data.projectId, "breakdown", { stage: "scene_to_shots", sceneId: parsed.data.sceneId }, selected.id, model);
  try {
    const creative = resolveCreativePromptContext(parsed.data.projectId, [parsed.data.sceneTitle, parsed.data.sceneDescription, parsed.data.script].join("\n"));
    const script = [parsed.data.script, creative.characterBible ? `\nSCENE CHARACTER CONTINUITY:\n${creative.characterBible}` : "", creative.environmentBible ? `\nSCENE ENVIRONMENT CONTINUITY:\n${creative.environmentBible}` : ""].filter(Boolean).join("\n\n");
    const result = await generateShots({ ...parsed.data, script, provider: selected.id, model, workspaceId: session.workspaceId });
    recordProjectHistory(parsed.data.projectId, "Generate shots", session.workspaceId);
    const saved = saveGeneratedShots(parsed.data.sceneId, result);
    completeAiJob(jobId, `${saved.shotCount} shots created for ${parsed.data.sceneTitle}.`);
    return NextResponse.json({ ...saved, provider: selected.id, model, creativeContext: { characters: creative.characters, environments: creative.environments } });
  } catch (error) {
    const message = getAiErrorMessage(error); failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
