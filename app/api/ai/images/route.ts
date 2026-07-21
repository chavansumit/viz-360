import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { addMediaToKeyframeGroup, assertWorkspaceAccess, createLayer, getProjectContinuity, getStudioData, hideTextLayersForShot, recordProjectHistory, refreshProjectThumbnail, resolveCreativePromptContext, saveMediaAsset } from "@/lib/db";
import { saveReferenceMedia } from "@/lib/media";
import { generatePixazoImage, pixazoImageModels } from "@/lib/pixazo";

export const runtime = "nodejs";

const schema = z.object({
  projectId: z.string().min(1),
  shotId: z.string().min(1),
  keyframeId: z.string().min(1),
  prompt: z.string().min(20).max(12000),
  ratio: z.string().min(1).max(20),
  model: z.enum(pixazoImageModels),
  start: z.number().min(0),
  duration: z.number().positive().max(120),
  sourceSketchUrl: z.string().max(2000).optional(),
  sourceSketchVersionId: z.string().max(120).optional(),
  animaticGroupId: z.string().max(120).optional(),
});

function detectedImageType(bytes: Buffer, fallback: string) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return fallback;
}

function derivedSeed(master: number, value: string) {
  let hash = master >>> 0;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619) >>> 0;
  return hash % 2_147_483_647;
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  assertWorkspaceAccess(session.userId, session.workspaceId);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid keyframe prompt and Pixazo image model." }, { status: 400 });
  const input = parsed.data;
  const studio = getStudioData(input.projectId);
  const frame = studio.shotKeyframes.find((item) => item.id === input.keyframeId && item.shotId === input.shotId);
  const shot = studio.shots.find((item) => item.id === input.shotId);
  if (studio.activeProject.id !== input.projectId || !frame || !shot) return NextResponse.json({ error: "The selected keyframe is no longer available." }, { status: 404 });
  try {
    const continuity = getProjectContinuity(input.projectId) as typeof studio.continuity;
    const effectiveModel = continuity.locks.model !== false && pixazoImageModels.includes(continuity.imageModel as (typeof pixazoImageModels)[number])
      ? continuity.imageModel as (typeof pixazoImageModels)[number]
      : input.model;
    const effectiveRatio = continuity.locks.aspectRatio !== false ? continuity.aspectRatio : input.ratio;
    const scene = studio.scenes.find((item) => item.id === shot.storyboardId);
    const creativeContext = resolveCreativePromptContext(input.projectId, [scene?.title, scene?.description, scene?.settings, shot.title, shot.description, shot.settings, frame.title, frame.description, frame.prompt, input.prompt].join("\n"));
    const characterBible = creativeContext.characterBible;
    const environmentBible = creativeContext.environmentBible;
    const compiledPrompt = [
      `PROJECT CONTINUITY v${continuity.promptVersion}: style ${continuity.style}; palette ${continuity.palette}; lighting ${continuity.lighting}.`,
      `CHARACTER BIBLE:\n${characterBible || "No named character in this frame."}`,
      `ENVIRONMENT BIBLE:\n${environmentBible || "Use the established scene environment."}`,
      `KEYFRAME MOMENT:\n${input.prompt}`,
      input.sourceSketchUrl ? `SKETCH ANIMATIC REFERENCE: ${input.sourceSketchUrl}\nPreserve this linked sketch's composition, pose, staging, and screen direction.` : "",
      `${continuity.locks.characters !== false ? "LOCKED" : "REFERENCE"} CHARACTER IDENTITY; ${continuity.locks.environments !== false ? "LOCKED" : "REFERENCE"} ENVIRONMENT GEOGRAPHY. OUTPUT ${effectiveRatio}; preserve recurring objects and screen direction.`,
    ].filter(Boolean).join("\n\n");
    const seed = continuity.locks.seed === false ? crypto.getRandomValues(new Uint32Array(1))[0] % 2_147_483_647 : derivedSeed(Number(continuity.masterSeed || 360), `${input.shotId}:${input.keyframeId}`);
    const remoteUrl = await generatePixazoImage({ workspaceId: session.workspaceId, model: effectiveModel, prompt: compiledPrompt, ratio: effectiveRatio, seed, negativePrompt: continuity.negativePrompt });
    const imageResponse = await fetch(remoteUrl, { signal: AbortSignal.timeout(30_000) });
    if (!imageResponse.ok) throw new Error("Pixazo generated an image, but Viz360 could not download it.");
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    const mimeType = detectedImageType(bytes, (imageResponse.headers.get("content-type") || "image/png").split(";")[0]);
    if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType)) throw new Error("Pixazo returned an unsupported image format.");
    if (bytes.length > 15 * 1024 * 1024) throw new Error("The generated image is larger than Viz360's 15 MB import limit.");
    const id = `media_${crypto.randomUUID().slice(0, 10)}`;
    const stored = await saveReferenceMedia({ id, bytes, mimeType });
    const asset = saveMediaAsset({ id, projectId: input.projectId, originalName: `${frame.title} · ${effectiveModel}`, mimeType, ...stored, duration: input.duration });
    recordProjectHistory(input.projectId, "Generate keyframe image", session.workspaceId);
    const group = addMediaToKeyframeGroup({ projectId: input.projectId, shotId: input.shotId, mediaAssetId: asset.id, keyframeId: frame.id, start: input.start, duration: input.duration, name: `${shot.title} · Keyframe images` });
    const layer = createLayer(input.shotId, {
      name: `${frame.title} · Pixazo`, type: "ai_image", start: input.start, duration: input.duration,
      payload: { source: asset.previewUrl, mediaId: asset.id, mediaGroupId: (group as { id: string }).id, keyframeId: frame.id, provider: "pixazo", model: effectiveModel, prompt: compiledPrompt, seed, continuityVersion: continuity.promptVersion, generationState: "ready", sourceSketchUrl: input.sourceSketchUrl, sourceSketchVersionId: input.sourceSketchVersionId, animaticGroupId: input.animaticGroupId, creativeContext: { characters: creativeContext.characters, environments: creativeContext.environments } },
    });
    hideTextLayersForShot(input.shotId);
    refreshProjectThumbnail(input.projectId);
    return NextResponse.json({ asset, layer, group, provider: "pixazo", model: effectiveModel, seed, continuityVersion: continuity.promptVersion });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pixazo image generation failed.";
    const status = /Connect Pixazo/.test(message) ? 503 : /rate limit/.test(message) ? 429 : /rejected|quota|balance/.test(message) ? 422 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
