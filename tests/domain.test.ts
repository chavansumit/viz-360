import { describe, expect, it } from "vitest";
import { canRender, canTransitionJob, fitMedia, frameToSeconds, resolveSetting, splitClip } from "../lib/domain";
import { scenePrimaryThumbnail, shotTimelineThumbnails } from "../lib/thumbnails";
import { composeShotTimeline } from "../lib/timeline-compositor";
import type { StudioData } from "../lib/types";

describe("settings inheritance", () => {
  it("prefers shot, then storyboard, then project", () => {
    expect(resolveSetting("16:9", "1:1", "9:16")).toEqual({ scope: "shot", value: "9:16" });
    expect(resolveSetting("16:9", "1:1", null)).toEqual({ scope: "storyboard", value: "1:1" });
    expect(resolveSetting("16:9", null, null)).toEqual({ scope: "project", value: "16:9" });
  });
});

describe("media fitting", () => {
  it("preserves the source aspect ratio", () => {
    expect(fitMedia(1080, 1920, 1920, 1080, "fit")).toMatchObject({ width: 608, height: 1080 });
    expect(fitMedia(1080, 1920, 1920, 1080, "fill")).toMatchObject({ width: 1920, height: 3413 });
  });
});

describe("generation lifecycle", () => {
  it("permits only safe state transitions", () => {
    expect(canTransitionJob("queued", "preparing")).toBe(true);
    expect(canTransitionJob("generating", "completed")).toBe(false);
    expect(canTransitionJob("failed", "queued")).toBe(true);
  });
});

describe("render eligibility", () => {
  it("requires every visible shot to be locked", () => {
    expect(canRender([{ locked: 1, hidden: 0 }, { locked: 0, hidden: 1 }])).toBe(true);
    expect(canRender([{ locked: 1, hidden: 0 }, { locked: 0, hidden: 0 }])).toBe(false);
  });
});

describe("timeline calculations", () => {
  it("converts frames and splits clips without losing duration", () => {
    expect(frameToSeconds(48, 24)).toBe(2);
    const parts = splitClip(1, 5, 3.25);
    expect(parts).toEqual([{ start: 1, duration: 2.25 }, { start: 3.25, duration: 2.75 }]);
  });
});

describe("shot timeline compositing", () => {
  it("never lets a hidden upper layer or its active version cover a visible lower layer", () => {
    const data = {
      layers: [
        { id: "bottom", shotId: "shot", name: "Bottom", type: "image", start: 0, duration: 2, orderIndex: 0, hidden: 0, payload: JSON.stringify({ source: "/bottom" }) },
        { id: "top", shotId: "shot", name: "Top", type: "ai_image", start: 0, duration: 2, orderIndex: 10, hidden: 1, payload: JSON.stringify({ source: "/top", keyframeId: "frame" }) },
      ],
      shotKeyframes: [{ id: "frame", shotId: "shot", title: "Frame", description: "Frame", time: 0, duration: 2, orderIndex: 0 }],
      entityVersions: [{ entityType: "keyframe", entityId: "frame", isActive: 1, kind: "image", source: "/active-top" }],
    } as unknown as StudioData;

    expect(composeShotTimeline(data, "shot", 2)[0].visuals.map((visual) => visual.source)).toEqual(["/bottom"]);
  });

  it("creates segments for layer changes between keyframes and restores the lower layer afterward", () => {
    const data = {
      layers: [
        { id: "bottom", shotId: "shot", name: "Bottom", type: "image", start: 0, duration: 4, orderIndex: 0, hidden: 0, payload: JSON.stringify({ source: "/bottom" }) },
        { id: "top", shotId: "shot", name: "Top", type: "image", start: 1, duration: 1, orderIndex: 1, hidden: 0, payload: JSON.stringify({ source: "/top" }) },
      ],
      shotKeyframes: [{ id: "frame", shotId: "shot", title: "Frame", description: "Frame", time: 0, duration: 4, orderIndex: 0 }],
      entityVersions: [],
    } as unknown as StudioData;

    const segments = composeShotTimeline(data, "shot", 4);
    expect(segments.map((segment) => [segment.start, segment.duration])).toEqual([[0, 1], [1, 1], [2, 2]]);
    expect(segments.map((segment) => segment.visuals.map((visual) => visual.source))).toEqual([
      ["/bottom"],
      ["/bottom", "/top"],
      ["/bottom"],
    ]);
  });

  it("uses half-open intervals so an ended clip cannot cover the next clip at a shared boundary", () => {
    const data = {
      layers: [
        { id: "old", shotId: "shot", name: "Old", type: "image", start: 0, duration: 1, orderIndex: 5, hidden: 0, payload: JSON.stringify({ source: "/old" }) },
        { id: "next", shotId: "shot", name: "Next", type: "image", start: 1, duration: 1, orderIndex: 0, hidden: 0, payload: JSON.stringify({ source: "/next" }) },
      ],
      shotKeyframes: [],
      entityVersions: [],
    } as unknown as StudioData;

    const segments = composeShotTimeline(data, "shot", 2);
    expect(segments[1].start).toBe(1);
    expect(segments[1].visuals.map((visual) => visual.source)).toEqual(["/next"]);
  });
});

describe("hierarchical thumbnails", () => {
  it("orders every keyframe image and falls forward to the first shot that has media", () => {
    const data = {
      scenes: [{ id: "scene", orderIndex: 0, hidden: 0 }],
      shots: [
        { id: "empty", storyboardId: "scene", orderIndex: 0, hidden: 0 },
        { id: "shot", storyboardId: "scene", orderIndex: 1, hidden: 0 },
      ],
      shotKeyframes: [],
      layers: [],
      mediaGroups: [{
        id: "group", shotId: "shot", name: "Shot images", duration: 4, createdAt: "", updatedAt: "",
        items: [
          { mediaAssetId: "two", keyframeId: "kf2", start: 2, duration: 1, orderIndex: 1, previewUrl: "/two", name: "Two" },
          { mediaAssetId: "one", keyframeId: "kf1", start: 0, duration: 1, orderIndex: 0, previewUrl: "/one", name: "One" },
        ],
      }],
    } as unknown as StudioData;
    expect(shotTimelineThumbnails(data, "shot").map((item) => item.src)).toEqual(["/one", "/two"]);
    expect(scenePrimaryThumbnail(data, "scene")?.src).toBe("/one");
  });
});
