import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { generateScript, getAiErrorMessage } from "@/lib/ai";
import { assertWorkspaceAccess, completeAiJob, createAiJob, failAiJob, recordProjectHistory, saveScript } from "@/lib/db";

const schema = z.object({ projectId: z.string().min(1), prompt: z.string().min(12).max(6000), title: z.string().min(1).max(120), ratio: z.string().min(1), duration: z.number().min(0).max(3600).default(60), provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]), model: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Please enter a fuller story prompt.", details: parsed.error.flatten() }, { status: 400 });
  const jobId = createAiJob(parsed.data.projectId, "script", { prompt: parsed.data.prompt }, parsed.data.provider, parsed.data.model);
  try {
    const script = await generateScript({ ...parsed.data, workspaceId: session.workspaceId });
    recordProjectHistory(parsed.data.projectId, "Generate script", session.workspaceId);
    const saved = saveScript(parsed.data.projectId, script) as { version: number };
    completeAiJob(jobId, `Script version ${saved.version} was generated from the creative prompt.`);
    return NextResponse.json({ script, version: saved.version, provider: parsed.data.provider, model: parsed.data.model });
  } catch (error) {
    const message = getAiErrorMessage(error);
    failAiJob(jobId, message);
    return NextResponse.json({ error: message }, { status: message.includes("not configured") ? 503 : 502 });
  }
}
