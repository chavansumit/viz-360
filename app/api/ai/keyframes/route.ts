import { NextResponse } from "next/server";
import { z } from "zod";
import { generateKeyframes, getAiErrorMessage } from "@/lib/ai";
import { getSession } from "@/lib/auth";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, getStudioData, recordProjectHistory, resolveCreativePromptContext, saveGeneratedKeyframes } from "@/lib/db";
import { getProviderCatalog, preferredProvider } from "@/lib/providers";

const inputSchema = z.object({
  projectId: z.string().min(1), shotId: z.string().min(1), projectTitle: z.string().min(1), ratio: z.string().min(1),
  sceneTitle: z.string().min(1), sceneContext: z.string().optional(), shotTitle: z.string().min(1), shotDescription: z.string().min(10), shotDuration: z.number().positive().max(120),
  characters: z.string().optional(), includeScene: z.boolean().default(true), includeCharacters: z.boolean().default(true), includeAppearance: z.boolean().default(true),
  provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]).optional(), model: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "The selected shot does not have enough context for keyframes." }, { status: 400 });
  const catalog = await getProviderCatalog(session.workspaceId);
  const selected = catalog.find((item) => item.id === parsed.data.provider && item.configured) || preferredProvider(catalog, session.workspaceId);
  if (!selected) return NextResponse.json({ error: "Start Ollama locally or connect a cloud AI provider." }, { status: 503 });
  const model = parsed.data.model && selected.models.includes(parsed.data.model) ? parsed.data.model : selected.defaultModel;
  const jobId = createAiJob(parsed.data.projectId, "animatic", { stage: "shot_to_keyframes", shotId: parsed.data.shotId }, selected.id, model);
  try {
    const studio = getStudioData(parsed.data.projectId);
    const shot = studio.shots.find((item) => item.id === parsed.data.shotId);
    const scene = studio.scenes.find((item) => item.id === shot?.storyboardId);
    const creative = resolveCreativePromptContext(parsed.data.projectId, [scene?.title, scene?.description, scene?.settings, shot?.title, shot?.description, shot?.settings, parsed.data.sceneContext, parsed.data.shotDescription].join("\n"));
    const characters = parsed.data.includeCharacters ? creative.characterBible || parsed.data.characters : undefined;
    const result = await generateKeyframes({ ...parsed.data, characters, sceneContext: [parsed.data.sceneContext, creative.environmentBible].filter(Boolean).join("\n\n"), provider: selected.id, model, workspaceId: session.workspaceId });
    recordProjectHistory(parsed.data.projectId, "Generate keyframes", session.workspaceId);
    const promptOptions = { includeScene: parsed.data.includeScene, includeCharacters: parsed.data.includeCharacters, includeAppearance: parsed.data.includeAppearance };
    const saved = saveGeneratedKeyframes(parsed.data.shotId, result, promptOptions);
    completeAiJob(jobId, `${saved.keyframeCount} textual keyframes created for ${parsed.data.shotTitle}.`);
    return NextResponse.json({ ...saved, provider: selected.id, model, creativeContext: { characters: creative.characters, environments: creative.environments } });
  } catch (error) {
    const rawMessage = getAiErrorMessage(error);
    const quotaExceeded = /quota exceeded|rate.?limit/i.test(rawMessage);
    const message = quotaExceeded && selected.id === "gemini"
      ? model.includes("pro")
        ? `${model} requires available paid Gemini API quota. Enable billing for this API key or select gemini-3-flash-preview.`
        : `${model} has reached its Gemini API quota. Wait for the quota to reset, enable billing, or use Ollama.`
      : rawMessage;
    failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: quotaExceeded ? 429 : 502 });
  }
}
