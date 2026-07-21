import "server-only";

import { getProviderRuntime } from "./providers";

export const pixazoImageModels = ["flux-1-schnell", "sdxl-1.0", "stable-diffusion-1.5"] as const;
export type PixazoImageModel = (typeof pixazoImageModels)[number];

const endpoints: Record<PixazoImageModel, string> = {
  "flux-1-schnell": "/flux-1-schnell/v1/getData",
  "sdxl-1.0": "/getImage/v1/getSDXLImage",
  "stable-diffusion-1.5": "/inpainting/v1/getImageStream",
};

function dimensions(ratio: string, model: PixazoImageModel) {
  const short = model === "stable-diffusion-1.5" ? 512 : 1024;
  if (ratio === "9:16") return { width: short, height: Math.round(short * 16 / 9) };
  if (ratio === "4:5") return { width: short, height: Math.round(short * 5 / 4) };
  if (ratio === "1:1") return { width: short, height: short };
  return { width: Math.round(short * 16 / 9), height: short };
}

function requestBody(model: PixazoImageModel, prompt: string, ratio: string, seed: number, negativePrompt: string) {
  const size = dimensions(ratio, model);
  if (model === "flux-1-schnell") return { prompt, ...size, num_steps: 4, seed };
  if (model === "sdxl-1.0") return { prompt, negative_prompt: negativePrompt, ...size, num_steps: 20, guidance_scale: 5, seed };
  return { prompt, negativePrompt: negativePrompt, ...size, num_steps: 20, guidance: 5, seed };
}

function imageUrl(payload: Record<string, unknown>) {
  const direct = payload.output || payload.imageUrl;
  if (typeof direct === "string") return direct;
  const output = payload.output;
  if (output && typeof output === "object") {
    const media = (output as { media_url?: unknown }).media_url;
    if (typeof media === "string") return media;
    if (Array.isArray(media) && typeof media[0] === "string") return media[0];
  }
  return "";
}

export async function generatePixazoImage(input: { workspaceId: string; model: PixazoImageModel; prompt: string; ratio: string; seed: number; negativePrompt: string }) {
  const runtime = getProviderRuntime("pixazo", input.workspaceId);
  if (!runtime.apiKey) throw new Error("Connect Pixazo Images in Settings before generating an image.");
  const response = await fetch(`${runtime.baseUrl}${endpoints[input.model]}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
      "Ocp-Apim-Subscription-Key": runtime.apiKey,
    },
    body: JSON.stringify(requestBody(input.model, input.prompt, input.ratio, input.seed, input.negativePrompt)),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await response.text();
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(text) as Record<string, unknown>; } catch { payload = {}; }
  if (!response.ok) {
    const detail = String(payload.message || payload.error || text || `Pixazo returned ${response.status}.`).slice(0, 500);
    if (response.status === 401 || response.status === 403) throw new Error("Pixazo rejected the API key. Reconnect it in Settings.");
    if (response.status === 402) throw new Error("The Pixazo account does not have enough quota or balance for this model.");
    if (response.status === 429) throw new Error("Pixazo's free-preview rate limit was reached. Wait briefly and try again.");
    throw new Error(detail);
  }
  const url = imageUrl(payload);
  if (!url || !url.startsWith("https://")) throw new Error("Pixazo completed the request without returning a usable image URL.");
  return url;
}
