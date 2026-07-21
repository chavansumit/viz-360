import "server-only";

import OpenAI from "openai";
import { z } from "zod";
import { getProviderRuntime, ollamaBaseUrl, type ProviderId } from "./providers";

export class AiConfigurationError extends Error {}
type AiSelection = { provider: ProviderId; model: string; workspaceId?: string };

const creativeSetupSchema = z.object({
  characters: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        role: z.string().min(1).max(60),
        description: z.string().min(20).max(700),
        tags: z.array(z.string().min(1).max(32)).min(2).max(6),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        asciiVisual: z.string().max(2000).optional().default(""),
        imagePrompt: z.string().max(2400).optional().default(""),
      }),
    )
    .min(1)
    .max(8),
  backgrounds: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        description: z.string().min(20).max(700),
        tags: z.array(z.string().min(1).max(32)).min(2).max(6),
        asciiVisual: z.string().max(2400).optional().default(""),
        imagePrompt: z.string().max(2400).optional().default(""),
      }),
    )
    .min(1)
    .max(8),
});
const sceneBreakdownSchema = z.object({
  scenes: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        description: z.string().min(20).max(700),
        scriptExcerpt: z.string().min(15).max(4000),
        duration: z.number().min(5).max(120),
        visualPrompt: z.string().min(80).max(2200),
      }),
    )
    .min(1)
    .max(10),
});
const shotBreakdownSchema = z.object({
  shots: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        description: z.string().min(20).max(900),
        scriptExcerpt: z.string().min(10).max(3000),
        duration: z.number().min(1).max(30),
        camera: z.string().min(2).max(80),
        movement: z.string().min(2).max(80),
        lens: z.string().min(2).max(40),
        visualPrompt: z.string().min(60).max(2200),
      }),
    )
    .min(1)
    .max(16),
});
const keyframeBreakdownSchema = z.object({
  keyframes: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        description: z.string().min(20).max(900),
        visualState: z.string().min(10).max(700).optional(),
        characterState: z.string().min(10).max(700).optional(),
        changeFromPrevious: z.string().min(5).max(500).optional(),
        time: z.number().min(0).max(120),
        duration: z.number().min(0.25).max(30),
        camera: z.string().min(2).max(80),
        movement: z.string().min(2).max(80),
        lens: z.string().min(2).max(40),
        prompt: z.string().min(40).max(2400),
      }),
    )
    .min(2)
    .max(12),
});

function openAiClient(selection: AiSelection) {
  const runtime = getProviderRuntime(selection.provider, selection.workspaceId);
  if (!runtime.apiKey)
    throw new AiConfigurationError(
      `${selection.provider} is not connected. Add your API key in Settings → AI providers.`,
    );
  return new OpenAI({ apiKey: runtime.apiKey, baseURL: runtime.baseUrl });
}
function geminiKey(selection: AiSelection) {
  const key = getProviderRuntime("gemini", selection.workspaceId).apiKey;
  if (!key)
    throw new AiConfigurationError(
      "Gemini is not connected. Add your API key in Settings → AI providers.",
    );
  return key;
}
function text(response: { output_text?: string }) {
  const value = response.output_text?.trim();
  if (!value)
    throw new Error(
      "The model returned an empty response. Try a more specific prompt.",
    );
  return value;
}

export function parseModelJson(raw: string) {
  const normalized = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const first = normalized.indexOf("{");
  const last = normalized.lastIndexOf("}");
  if (first < 0 || last < first)
    throw new Error("The model did not return the expected creative setup.");
  return JSON.parse(normalized.slice(first, last + 1));
}

async function generateWithGemini(
  selection: AiSelection,
  instruction: string,
  prompt: string,
  imageDataUrl?: string,
) {
  const parts: Array<Record<string, unknown>> = [
    { text: `${instruction}\n\n${prompt}` },
  ];
  if (imageDataUrl) {
    const [header, data] = imageDataUrl.split(",", 2);
    parts.push({
      inlineData: {
        mimeType: header.match(/^data:(.*?);base64$/)?.[1] || "image/jpeg",
        data,
      },
    });
  }
  const response = await fetch(
    `${getProviderRuntime("gemini", selection.workspaceId).baseUrl}/v1beta/models/${encodeURIComponent(selection.model)}:generateContent?key=${geminiKey(selection)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.7 },
      }),
    },
  );
  const payload = (await response.json()) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (!response.ok)
    throw new Error(payload.error?.message || "Gemini generation failed.");
  const value = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!value) throw new Error("Gemini returned an empty response.");
  return value;
}

async function generateWithOllama(
  selection: AiSelection,
  instruction: string,
  prompt: string,
  imageDataUrl?: string,
  structured = false,
) {
  if (imageDataUrl) {
    const catalog = await fetch(`${ollamaBaseUrl(selection.workspaceId)}/api/tags`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1200),
    }).then(
      (response) =>
        response.json() as Promise<{
          models?: Array<{ name: string; capabilities?: string[] }>;
        }>,
    );
    const selected = catalog.models?.find(
      (item) => item.name === selection.model,
    );
    if (!selected?.capabilities?.includes("vision"))
      throw new Error(
        `${selection.model} does not support images in Ollama. Choose a local vision-capable model for character and background setup.`,
      );
  }
  const images = imageDataUrl ? [imageDataUrl.split(",", 2)[1]] : undefined;
  const response = await fetch(`${ollamaBaseUrl(selection.workspaceId)}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: selection.model,
      prompt: `${instruction}\n\n${prompt}`,
      images,
      stream: false,
      think: false,
      keep_alive: "10m",
      format: structured ? "json" : undefined,
      options: { temperature: structured ? 0.2 : 0.7, num_ctx: 8192 },
    }),
    signal: AbortSignal.timeout(300000),
  });
  const payload = (await response.json()) as {
    error?: string;
    response?: string;
  };
  if (!response.ok)
    throw new Error(payload.error || "Ollama generation failed.");
  if (!payload.response?.trim())
    throw new Error("Ollama returned an empty response.");
  return payload.response.trim();
}

async function generate(
  selection: AiSelection,
  instruction: string,
  prompt: string,
  imageDataUrl?: string,
  structured = false,
) {
  if (!selection.model.trim())
    throw new AiConfigurationError("Choose a model before generating.");
  if (selection.provider === "openai") {
    const response = await openAiClient(selection).responses.create({
      model: selection.model,
      instructions: instruction,
      input: imageDataUrl
        ? ([
            {
              role: "user",
              content: [
                { type: "input_text", text: prompt },
                {
                  type: "input_image",
                  image_url: imageDataUrl,
                  detail: "high",
                },
              ],
            },
          ] as never)
        : prompt,
    });
    return text(response);
  }
  if (selection.provider === "gemini")
    return generateWithGemini(selection, instruction, prompt, imageDataUrl);
  if (selection.provider === "ollama")
    return generateWithOllama(
      selection,
      instruction,
      prompt,
      imageDataUrl,
      structured,
    );
  const response = await openAiClient(selection).chat.completions.create({
    model: selection.model,
    temperature: structured ? 0.2 : 0.7,
    response_format: structured ? { type: "json_object" } : undefined,
    messages: [
      { role: "system", content: instruction },
      {
        role: "user",
        content: imageDataUrl
          ? [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ]
          : prompt,
      },
    ],
  });
  const value = response.choices[0]?.message?.content?.trim();
  if (!value) throw new Error(`${selection.provider} returned an empty response.`);
  return value;
}

export async function generateScript(
  input: {
    prompt: string;
    title: string;
    ratio: string;
    duration: number;
  } & AiSelection,
) {
  return generate(
    input,
    "You are Viz 360's screenplay collaborator. Produce an original, compact, visual screenplay that can be turned into a short video. Use standard scene headings, action and concise dialogue. Keep it specific and filmable. Return only the screenplay—no markdown, commentary, or explanation.",
    `Project title: ${input.title}\nAspect ratio: ${input.ratio}\nTarget duration: about ${input.duration || 60} seconds\n\nCreative prompt:\n${input.prompt}`,
  );
}

export async function generateCreativeSetup(
  input: { script: string; imageDataUrl?: string } & AiSelection,
) {
  const raw = await generate(
    input,
    'You are a film continuity lead working with a text-only output channel. Infer a practical character and environment library from the screenplay. When a visual reference is supplied, preserve its observable details; otherwise establish specific, reusable appearance and environment details directly from the script. Return JSON only, with this exact shape: {"characters":[{"name":string,"role":string,"description":string,"tags":[string],"color":"#RRGGBB","asciiVisual":string,"imagePrompt":string}],"backgrounds":[{"name":string,"description":string,"tags":[string],"asciiVisual":string,"imagePrompt":string}]}. Make 1-8 characters and 1-8 environments. asciiVisual is a compact monospaced ASCII concept sketch that communicates silhouette, pose, composition, or spatial layout without markdown fences. imagePrompt is a complete standalone prompt for an image model and must repeat identity, appearance, wardrobe or geography, recurring props, palette, lighting, style, composition and continuity constraints. Character descriptions cover appearance, wardrobe, age range, recurring props and personality when supported. Environment descriptions cover interior/exterior, geography, time of day, palette, lighting, weather and recurring objects. Do not invent certainty where the script is intentionally ambiguous.',
    `Screenplay:\n${input.script}`,
    input.imageDataUrl,
    true,
  );
  const parsed = creativeSetupSchema.parse(parseModelJson(raw));
  return {
    characters: parsed.characters.map((character) => ({
      ...character,
      asciiVisual: character.asciiVisual || `     ___\n   / o o \\\n  |   ^   |   ${character.name}\n   \\ --- /\n   /|   |\\\n    |___|`,
      imagePrompt: character.imagePrompt || `Continuity character reference for ${character.name}, ${character.role}. ${character.description}. Defining traits: ${character.tags.join(", ")}. Full-body neutral reference pose plus facial close-up, consistent face, wardrobe, proportions and recurring props, clean cinematic lighting, production concept art, no text, no watermark.`,
    })),
    backgrounds: parsed.backgrounds.map((background) => ({
      ...background,
      asciiVisual: background.asciiVisual || `        /\\\n   ____/  \\____\n  |              |\n  |  ${background.name.slice(0, 14).padEnd(14, " ")}  |\n  |______________|`,
      imagePrompt: background.imagePrompt || `Continuity environment reference for ${background.name}. ${background.description}. Defining traits: ${background.tags.join(", ")}. Wide establishing view and spatial-layout reference, preserve geography, recurring props, palette, lighting direction, weather and time of day, cinematic production concept art, no characters unless required, no text, no watermark.`,
    })),
  };
}

export async function generateScenes(
  input: { script: string; ratio: string; title: string } & AiSelection,
) {
  const raw = await generate(
    input,
    'You are Viz 360\'s story editor. Break the complete screenplay into ordered SCENES only. A scene is a story container that will later be broken into shots. Return JSON only with this exact shape: {"scenes":[{"title":string,"description":string,"scriptExcerpt":string,"duration":number,"visualPrompt":string}]}. Create 2-8 scenes. scriptExcerpt must contain the exact or faithfully condensed screenplay covered by that scene. visualPrompt must be self-contained for any image model and include project context, scene action, character continuity, environment, lighting, composition, camera language, visual style, and aspect ratio. Do not create shots or keyframes yet.',
    `Project title: ${input.title}\nAspect ratio: ${input.ratio}\n\nComplete screenplay:\n${input.script.slice(0, 30000)}`,
    undefined,
    true,
  );
  return sceneBreakdownSchema.parse(parseModelJson(raw));
}

export async function generateShots(
  input: {
    sceneTitle: string;
    sceneDescription: string;
    script: string;
    ratio: string;
    projectTitle: string;
  } & AiSelection,
) {
  const raw = await generate(
    input,
    'You are Viz 360\'s shot designer. Break ONE scene into ordered, filmable SHOTS. Return JSON only with this exact shape: {"shots":[{"title":string,"description":string,"scriptExcerpt":string,"duration":number,"camera":string,"movement":string,"lens":string,"visualPrompt":string}]}. Create 2-10 shots. Each shot must cover a distinct sequential beat. visualPrompt must stand alone in an image generator and repeat the necessary project, scene, character, environment, appearance, lighting, action, composition, camera, and aspect-ratio context. Do not create keyframes yet.',
    `Project: ${input.projectTitle}\nAspect ratio: ${input.ratio}\nScene: ${input.sceneTitle}\nScene purpose: ${input.sceneDescription}\n\nScene script:\n${input.script.slice(0, 12000)}`,
    undefined,
    true,
  );
  return shotBreakdownSchema.parse(parseModelJson(raw));
}

export async function generateKeyframes(
  input: {
    projectTitle: string;
    ratio: string;
    sceneTitle: string;
    sceneContext?: string;
    shotTitle: string;
    shotDescription: string;
    shotDuration: number;
    characters?: string;
    includeScene: boolean;
    includeCharacters: boolean;
    includeAppearance: boolean;
  } & AiSelection,
) {
  const context = [
    `Project: ${input.projectTitle}`,
    `Aspect ratio: ${input.ratio}`,
    input.includeScene && input.sceneContext
      ? `Scene: ${input.sceneTitle}\nScene context: ${input.sceneContext}`
      : `Scene title: ${input.sceneTitle}`,
    `Shot: ${input.shotTitle}\nShot description: ${input.shotDescription}\nShot duration: ${input.shotDuration} seconds`,
    input.includeCharacters && input.characters
      ? `Characters involved:\n${input.characters}`
      : "",
    input.includeAppearance && input.characters
      ? "Maintain the described character appearance and wardrobe consistently in every frame."
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const raw = await generate(
    input,
    'You are Viz 360\'s animatic director. Break ONE shot into chronological, genuinely different TEXTUAL KEYFRAMES that explain the evolving action—not repeated summaries of the shot. Return JSON only with this exact shape: {"keyframes":[{"title":string,"description":string,"visualState":string,"characterState":string,"changeFromPrevious":string,"time":number,"duration":number,"camera":string,"movement":string,"lens":string,"prompt":string}]}. Create 3-8 keyframes. Build a readable motion arc: initial pose, anticipation, primary action, contact/turning point, and resolved pose when the shot supports it. Example only: a crow flying from a tree to a jar becomes wings spreading toward the jar, active wing flap in flight, feet reaching for the rim, standing on the jar, wings folding closed. Every frame must have a distinct pose/action and say what changed from the preceding frame. visualState explains environment, composition, lighting and objects at that instant. characterState explains each visible character\'s exact body pose, gaze, expression, wardrobe and screen position. time is seconds from shot start and strictly increases. prompt is a complete standalone image-generation prompt containing enabled context, this precise moment, continuity, composition, camera and aspect ratio. No image is produced: the combined text is the visible preview fallback.',
    context,
    undefined,
    true,
  );
  const parsed = keyframeBreakdownSchema.parse(parseModelJson(raw));
  return {
    keyframes: parsed.keyframes
      .sort((a, b) => a.time - b.time)
      .map((frame, index) => ({
        ...frame,
        description: [
          frame.description,
          frame.visualState && `Visual state: ${frame.visualState}`,
          frame.characterState && `Character state: ${frame.characterState}`,
          frame.changeFromPrevious &&
            `Change from previous: ${frame.changeFromPrevious}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        time: Math.min(input.shotDuration, Math.max(0, frame.time)),
        duration: Math.min(input.shotDuration, frame.duration),
        title: frame.title || `Keyframe ${index + 1}`,
      })),
  };
}

export async function generateStoryboard(
  input: { script: string; ratio: string; title: string } & AiSelection,
) {
  const result = await generateScenes(input);
  return { sequences: result.scenes };
}

export async function generateAnimatic(
  input: { script: string; title: string } & AiSelection,
) {
  const result = await generateShots({
    ...input,
    sceneTitle: input.title,
    sceneDescription: input.script.slice(0, 500),
    projectTitle: input.title,
    ratio: "16:9",
  });
  return {
    keyframes: result.shots.map(
      ({ title, description, duration, camera, movement, lens }) => ({
        title,
        description,
        duration,
        camera,
        movement,
        lens,
      }),
    ),
  };
}

export function getAiErrorMessage(error: unknown) {
  if (error instanceof AiConfigurationError) return error.message;
  if (error instanceof Error) return error.message.slice(0, 500);
  return "AI generation failed. Please try again.";
}
