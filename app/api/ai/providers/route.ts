import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/credential-secrets";
import {
  assertWorkspaceAccess,
  getWorkspaceSettings,
  saveProviderCredential,
  updateWorkspaceSettings,
} from "@/lib/db";
import { getProviderCatalog, testProviderConnection } from "@/lib/providers";

export const runtime = "nodejs";
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  return NextResponse.json({
    providers: await getProviderCatalog(session.workspaceId),
    preferences: getWorkspaceSettings(session.workspaceId),
  });
}

const providerSchema = z.object({
  provider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama", "pixazo"]),
  apiKey: z.string().max(1000).optional(),
  baseUrl: z.string().url().max(500).optional().or(z.literal("")),
  defaultModel: z.string().max(200).optional(),
  enabled: z.boolean().optional(),
  disconnect: z.boolean().optional(),
  test: z.boolean().optional(),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = providerSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: "Check the provider settings and try again." }, { status: 400 });
  saveProviderCredential(session.workspaceId, {
    provider: parsed.data.provider,
    apiKeyCipher: parsed.data.disconnect
      ? ""
      : parsed.data.apiKey
        ? encryptSecret(parsed.data.apiKey.trim())
        : undefined,
    baseUrl: parsed.data.baseUrl,
    defaultModel: parsed.data.defaultModel,
    enabled: parsed.data.disconnect ? false : parsed.data.enabled,
  });
  try {
    const connection = parsed.data.test && !parsed.data.disconnect
      ? await testProviderConnection(parsed.data.provider, session.workspaceId)
      : undefined;
    return NextResponse.json({
      connection,
      providers: await getProviderCatalog(session.workspaceId),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Connection test failed.", providers: await getProviderCatalog(session.workspaceId) },
      { status: 422 },
    );
  }
}

const preferencesSchema = z.object({
  undoLimit: z.number().int().min(2).max(50).optional(),
  defaultProvider: z.enum(["openai", "gemini", "openrouter", "groq", "ollama"]).optional(),
  defaultModel: z.string().max(200).optional(),
});

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = preferencesSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid workspace settings." }, { status: 400 });
  return NextResponse.json(updateWorkspaceSettings(session.workspaceId, parsed.data));
}
