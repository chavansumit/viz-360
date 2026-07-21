import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { generateStoryboard, getAiErrorMessage } from "@/lib/ai";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, saveGeneratedStoryboard } from "@/lib/db";
import { getProviderCatalog } from "@/lib/providers";

const schema = z.object({ projectId: z.string().min(1), script: z.string().min(40).max(50000), title: z.string().min(1).max(120), ratio: z.string().min(1) });
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Write or generate a script before creating a storyboard." }, { status: 400 });
  const providers = await getProviderCatalog();
  const selected = providers.find((provider) => provider.id === "ollama" && provider.configured) || providers.find((provider) => provider.configured);
  if (!selected || !selected.defaultModel) return NextResponse.json({ error: "Connect OpenAI or Gemini, or start Ollama locally, then try again." }, { status: 503 });
  const model = selected.id === "ollama" && selected.models.includes("qwen3:8b") ? "qwen3:8b" : selected.defaultModel;
  const jobId = createAiJob(parsed.data.projectId, "breakdown", { scriptVersion: "current", kind: "sequence_breakdown" }, selected.id, model);
  try {
    const result = await generateStoryboard({ ...parsed.data, provider: selected.id, model });
    const saved = saveGeneratedStoryboard(parsed.data.projectId, result);
    completeAiJob(jobId, `${saved.sequenceCount} sequences were created from the current script.`);
    return NextResponse.json({ ...saved, provider: selected.id, model });
  } catch (error) {
    const message = getAiErrorMessage(error); failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
