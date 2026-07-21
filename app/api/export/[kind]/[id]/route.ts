import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getExportComposition, getKeyframe, getMediaAsset } from "@/lib/db";

export const runtime = "nodejs";
const execFileAsync = promisify(execFile);

function clean(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/\r/g, "").trim();
}

function xml(value: string) {
  return clean(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wrap(value: string, length: number) {
  const words = clean(value).split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (`${line} ${word}`.trim().length > length && line) {
      lines.push(line);
      line = word;
    } else line = `${line} ${word}`.trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 8);
}

function frameSvg(width: number, height: number, title: string, description: string, index: number, count: number) {
  const lines = wrap(description, width > height ? 66 : 38);
  const bodyStart = height / 2 - ((lines.length - 1) * 24) / 2;
  const centerX = width / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><radialGradient id="g" cx="50%" cy="22%" r="72%"><stop offset="0" stop-color="#292452"/><stop offset="1" stop-color="#090b11"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/><rect x="${width * .06}" y="${height * .07}" width="${width * .88}" height="${height * .86}" rx="14" fill="none" stroke="#ffffff" stroke-opacity=".08"/>
    <text x="${centerX}" y="${height * .25}" text-anchor="middle" fill="#9d93ff" font-family="Arial, sans-serif" font-size="${Math.max(16, height * .025)}" font-weight="700" letter-spacing="2">VIZ360 TEXT PREVIEW · ${index + 1}/${count}</text>
    <text x="${centerX}" y="${height * .36}" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="${Math.max(30, height * .055)}" font-weight="700">${xml(title)}</text>
    ${lines.map((line, lineIndex) => `<text x="${centerX}" y="${bodyStart + lineIndex * 30}" text-anchor="middle" fill="#d8dde7" font-family="Menlo, monospace" font-size="${Math.max(17, height * .026)}">${xml(line)}</text>`).join("\n")}
    <text x="${centerX}" y="${height * .82}" text-anchor="middle" fill="#8791a5" font-family="Arial, sans-serif" font-size="${Math.max(14, height * .02)}">Media can replace this text without changing the edit.</text>
  </svg>`;
}

function blankSvg(width: number, height: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#05060a"/></svg>`;
}

function extensionForMime(mimeType: string) {
  if (mimeType.includes("png")) return ".png";
  if (mimeType.includes("webp")) return ".webp";
  if (mimeType.includes("gif")) return ".gif";
  if (mimeType.includes("quicktime")) return ".mov";
  if (mimeType.includes("webm")) return ".webm";
  if (mimeType.startsWith("video/")) return ".mp4";
  return ".jpg";
}

type MaterializedSource = { path: string; video: boolean; sourceOffset: number };

async function materializeSource(
  value: { source: string; sourceOffset: number },
  temporary: string,
  index: number,
): Promise<MaterializedSource | null> {
  const mediaMatch = value.source.match(/^\/api\/media\/([^/?#]+)/);
  if (mediaMatch) {
    const asset = getMediaAsset(decodeURIComponent(mediaMatch[1]));
    return asset ? { path: asset.filePath, video: asset.mimeType.startsWith("video/"), sourceOffset: value.sourceOffset } : null;
  }
  const keyframeMatch = value.source.match(/^\/api\/keyframes\/([^/?#]+)/);
  if (keyframeMatch) {
    const keyframe = getKeyframe(decodeURIComponent(keyframeMatch[1]));
    return keyframe ? { path: keyframe.filePath, video: keyframe.mimeType.startsWith("video/"), sourceOffset: value.sourceOffset } : null;
  }
  if (value.source.startsWith("/media/")) {
    const publicRoot = path.resolve(process.cwd(), "public");
    const filePath = path.resolve(publicRoot, value.source.slice(1));
    if (!filePath.startsWith(`${publicRoot}${path.sep}`)) return null;
    try {
      await fs.access(filePath);
      return { path: filePath, video: /\.(mp4|mov|webm)$/i.test(filePath), sourceOffset: value.sourceOffset };
    } catch {
      return null;
    }
  }
  const dataMatch = value.source.match(/^data:([^;,]+);base64,(.+)$/);
  if (dataMatch) {
    const filePath = path.join(temporary, `source-${index}${extensionForMime(dataMatch[1])}`);
    await fs.writeFile(filePath, Buffer.from(dataMatch[2], "base64"));
    return { path: filePath, video: dataMatch[1].startsWith("video/"), sourceOffset: value.sourceOffset };
  }
  if (/^https?:\/\//i.test(value.source)) {
    const response = await fetch(value.source);
    if (!response.ok) return null;
    const mimeType = response.headers.get("content-type") || "image/jpeg";
    const filePath = path.join(temporary, `source-${index}${extensionForMime(mimeType)}`);
    await fs.writeFile(filePath, Buffer.from(await response.arrayBuffer()));
    return { path: filePath, video: mimeType.startsWith("video/"), sourceOffset: value.sourceOffset };
  }
  return null;
}

async function renderCompositionFrame(
  item: { title: string; description: string; showText: boolean; imageSources: Array<{ source: string; sourceOffset: number }> },
  index: number,
  count: number,
  width: number,
  height: number,
  temporary: string,
) {
  const png = path.join(temporary, `frame-${String(index).padStart(3, "0")}.png`);
  const sources = (await Promise.all(item.imageSources.map((source, sourceIndex) =>
    materializeSource(source, temporary, index * 100 + sourceIndex),
  ))).filter((source): source is MaterializedSource => Boolean(source));

  if (!sources.length) {
    const svg = path.join(temporary, `frame-${String(index).padStart(3, "0")}.svg`);
    await fs.writeFile(svg, item.showText
      ? frameSvg(width, height, item.title, item.description, index, count)
      : blankSvg(width, height), "utf8");
    await execFileAsync("sips", ["-s", "format", "png", svg, "--out", png]);
    return png;
  }

  const inputArgs: string[] = [];
  for (const source of sources) {
    if (source.video && source.sourceOffset > 0) inputArgs.push("-ss", String(source.sourceOffset));
    inputArgs.push("-i", source.path);
  }
  const filters: string[] = [];
  sources.forEach((_, sourceIndex) => {
    const background = sourceIndex === 0 ? "black" : "black@0";
    filters.push(`[${sourceIndex}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,format=rgba,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${background}[layer${sourceIndex}]`);
  });
  let currentLabel = "layer0";
  for (let sourceIndex = 1; sourceIndex < sources.length; sourceIndex += 1) {
    filters.push(`[${currentLabel}][layer${sourceIndex}]overlay=0:0:format=auto[stack${sourceIndex}]`);
    currentLabel = `stack${sourceIndex}`;
  }
  await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", [
    "-y", ...inputArgs, "-filter_complex", filters.join(";"), "-map", `[${currentLabel}]`,
    "-frames:v", "1", "-update", "1", png,
  ]);
  return png;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  if (!await getSession()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { kind, id } = await context.params;
  if (!(["scene", "shot", "keyframe"] as const).includes(kind as "scene" | "shot" | "keyframe"))
    return NextResponse.json({ error: "Invalid export type" }, { status: 400 });
  let composition;
  try { composition = getExportComposition(kind as "scene" | "shot" | "keyframe", id); }
  catch { return NextResponse.json({ error: "Timeline item not found" }, { status: 404 }); }
  const dimensions: Record<string, [number, number]> = {
    "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [960, 960], "4:5": [864, 1080],
  };
  const [width, height] = dimensions[composition.project.ratio] || dimensions["16:9"];
  const minimumFrameDuration = 1 / Math.max(1, composition.project.fps);
  const elapsed = composition.items.reduce((total, item) => total + Math.max(minimumFrameDuration, item.duration || minimumFrameDuration), 0);
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "viz360-export-"));
  const output = path.join(temporary, "preview.mp4");
  try {
    const frames: Array<{ path: string; duration: number }> = [];
    for (const [index, item] of composition.items.entries()) {
      const png = await renderCompositionFrame(item, index, composition.items.length, width, height, temporary);
      frames.push({ path: png, duration: Math.max(minimumFrameDuration, item.duration || minimumFrameDuration) });
    }
    const concat = path.join(temporary, "frames.txt");
    const concatBody = frames.map((frame) => `file '${frame.path}'\nduration ${frame.duration}`).join("\n") + `\nfile '${frames.at(-1)!.path}'\n`;
    await fs.writeFile(concat, concatBody, "utf8");
    await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", concat,
      "-t", String(Math.max(.5, elapsed)), "-r", String(composition.project.fps),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output,
    ]);
    const bytes = await fs.readFile(output);
    const filename = `${composition.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || kind}.mp4`;
    return new Response(bytes, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to render the MP4." }, { status: 500 });
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}
