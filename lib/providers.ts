import "server-only";

import { decryptSecret } from "./credential-secrets";
import { getProviderCredential, getWorkspaceSettings } from "./db";

export type ProviderId = "openai" | "gemini" | "openrouter" | "groq" | "ollama" | "pixazo";
export type ProviderOption = {
  id: ProviderId;
  label: string;
  configured: boolean;
  models: string[];
  defaultModel: string;
  supportsVision: boolean;
  supportsText: boolean;
  supportsImage: boolean;
  supportsVideo: boolean;
  supportsAudio: boolean;
  detail: string;
  baseUrl: string;
  local: boolean;
  cost: "local" | "free-tier" | "budget" | "premium";
};

const definitions: Record<Exclude<ProviderId, "ollama">, Omit<ProviderOption, "configured" | "detail" | "defaultModel"> & { envKey: string; envModel: string }> = {
  openai: {
    id: "openai", label: "OpenAI", models: ["gpt-5.4", "gpt-4.1-mini"], supportsVision: true, supportsText: true,
    supportsImage: true, supportsVideo: true, supportsAudio: true, baseUrl: "https://api.openai.com/v1", local: false,
    cost: "premium", envKey: "OPENAI_API_KEY", envModel: "OPENAI_MODEL",
  },
  gemini: {
    id: "gemini", label: "Google Gemini", models: ["gemini-3-flash-preview", "gemini-3.1-pro-preview", "gemini-3.1-flash-lite-image", "gemini-3.1-flash-image"], supportsVision: true, supportsText: true,
    supportsImage: true, supportsVideo: true, supportsAudio: true, baseUrl: "https://generativelanguage.googleapis.com", local: false,
    cost: "free-tier", envKey: "GEMINI_API_KEY", envModel: "GEMINI_MODEL",
  },

  openrouter: {
    id: "openrouter", label: "OpenRouter", models: ["openai/gpt-4.1-mini", "google/gemini-2.5-flash", "meta-llama/llama-4-maverick"], supportsVision: true, supportsText: true,
    supportsImage: false, supportsVideo: false, supportsAudio: false, baseUrl: "https://openrouter.ai/api/v1", local: false,
    cost: "budget", envKey: "OPENROUTER_API_KEY", envModel: "OPENROUTER_MODEL",
  },
  groq: {
    id: "groq", label: "Groq", models: ["llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct"], supportsVision: true, supportsText: true,
    supportsImage: false, supportsVideo: false, supportsAudio: true, baseUrl: "https://api.groq.com/openai/v1", local: false,
    cost: "free-tier", envKey: "GROQ_API_KEY", envModel: "GROQ_MODEL",
  },
  pixazo: {
    id: "pixazo", label: "Pixazo Images", models: ["flux-1-schnell", "sdxl-1.0", "stable-diffusion-1.5"], supportsVision: false, supportsText: false,
    supportsImage: true, supportsVideo: false, supportsAudio: false, baseUrl: "https://gateway.pixazo.ai", local: false,
    cost: "free-tier", envKey: "PIXAZO_API_KEY", envModel: "PIXAZO_IMAGE_MODEL",
  },
};

const geminiModelAliases: Record<string, string> = {
  "gemini-3.0-flash": "gemini-3-flash-preview",
  "gemini-3.0-pro": "gemini-3.1-pro-preview",
  "gemini-3-pro-preview": "gemini-3.1-pro-preview",
};

function normalizeModelId(provider: ProviderId, model: string) {
  return provider === "gemini" ? (geminiModelAliases[model] || model) : model;
}

export function getProviderRuntime(provider: ProviderId, workspaceId = "ws_viz") {
  const saved = getProviderCredential(workspaceId, provider);
  if (provider === "ollama")
    return {
      apiKey: "",
      baseUrl: (saved?.baseUrl || process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, ""),
      defaultModel: saved?.defaultModel || process.env.OLLAMA_TEXT_MODEL || "",
    };
  const definition = definitions[provider];
  let storedKey = "";
  try { storedKey = saved?.apiKeyCipher ? decryptSecret(saved.apiKeyCipher) : ""; } catch { storedKey = ""; }
  return {
    apiKey: storedKey || process.env[definition.envKey] || "",
    baseUrl: (saved?.baseUrl || definition.baseUrl).replace(/\/$/, ""),
    defaultModel: saved?.defaultModel || process.env[definition.envModel] || definition.models[0],
  };
}

export const ollamaBaseUrl = (workspaceId = "ws_viz") => getProviderRuntime("ollama", workspaceId).baseUrl;

export async function getProviderCatalog(workspaceId = "ws_viz"): Promise<ProviderOption[]> {
  const workspaceSettings = getWorkspaceSettings(workspaceId);
  const cloud = (Object.keys(definitions) as Array<keyof typeof definitions>).map((id) => {
    const definition = definitions[id];
    const runtime = getProviderRuntime(id, workspaceId);
    const saved = getProviderCredential(workspaceId, id);
    const models = id !== "gemini" && saved?.defaultModel && !definition.models.includes(saved.defaultModel)
      ? [saved.defaultModel, ...definition.models]
      : definition.models;
    const requestedModel = workspaceSettings.defaultProvider === id && workspaceSettings.defaultModel
      ? workspaceSettings.defaultModel
      : runtime.defaultModel;
    const normalizedModel = normalizeModelId(id, requestedModel);
    return {
      ...definition,
      models,
      configured: Boolean(runtime.apiKey) && saved?.enabled !== 0,
      defaultModel: models.includes(normalizedModel) ? normalizedModel : models[0],
      detail: runtime.apiKey ? "Connected with a private server-side key" : "Add your API key",
    };
  });
  const runtime = getProviderRuntime("ollama", workspaceId);
  try {
    const response = await fetch(`${runtime.baseUrl}/api/tags`, { cache: "no-store", signal: AbortSignal.timeout(1800) });
    if (!response.ok) throw new Error("Unavailable");
    const payload = await response.json() as { models?: Array<{ name: string; capabilities?: string[] }> };
    const models = payload.models ?? [];
    const names = models.map((model) => model.name);
    const visionModels = models.filter((model) => model.capabilities?.includes("vision")).map((model) => model.name);
    const preferred = [runtime.defaultModel, "qwen3:8b", "gemma3:4b"].find((model) => model && names.includes(model)) || names[0] || "";
    return [...cloud, {
      id: "ollama", label: "Ollama (local)", configured: names.length > 0, models: names, defaultModel: preferred,
      supportsVision: visionModels.length > 0, supportsText: true, supportsImage: false, supportsVideo: false, supportsAudio: false,
      detail: `${names.length} local model${names.length === 1 ? "" : "s"} available`, baseUrl: runtime.baseUrl,
      local: true, cost: "local",
    }];
  } catch {
    return [...cloud, {
      id: "ollama", label: "Ollama (local)", configured: false, models: [], defaultModel: runtime.defaultModel,
      supportsVision: false, supportsText: true, supportsImage: false, supportsVideo: false, supportsAudio: false,
      detail: `Not reachable at ${runtime.baseUrl}`, baseUrl: runtime.baseUrl, local: true, cost: "local",
    }];
  }
}

export function providerConfigured(provider: ProviderId, workspaceId = "ws_viz") {
  return provider === "ollama" || Boolean(getProviderRuntime(provider, workspaceId).apiKey);
}

export async function testProviderConnection(provider: ProviderId, workspaceId = "ws_viz") {
  const runtime = getProviderRuntime(provider, workspaceId);
  if (provider === "pixazo") {
    if (!runtime.apiKey) throw new Error("Add a Pixazo API subscription key first.");
    return { connected: true, provider, deferredValidation: true };
  }
  const url = provider === "ollama"
    ? `${runtime.baseUrl}/api/tags`
    : provider === "gemini"
      ? `${runtime.baseUrl}/v1beta/models?key=${encodeURIComponent(runtime.apiKey)}`
      : `${runtime.baseUrl}/models`;
  const response = await fetch(url, {
    headers: provider !== "ollama" && provider !== "gemini" ? { Authorization: `Bearer ${runtime.apiKey}` } : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body.slice(0, 240) || `${provider} rejected the connection.`);
  }
  return { connected: true, provider };
}

export function preferredProvider(catalog: ProviderOption[], workspaceId = "ws_viz") {
  const settings = getWorkspaceSettings(workspaceId);
  return catalog.find((item) => item.id === settings.defaultProvider && item.configured && item.supportsText)
    || catalog.find((item) => item.id === "ollama" && item.configured && item.supportsText)
    || catalog.find((item) => item.configured && item.supportsText);
}
