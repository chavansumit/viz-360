# Timeline architecture

The seeded editor uses time in seconds as the canonical timeline unit and converts frames using the project FPS. Layers own start, duration, order, lock, visibility, mute state, type, color, and an editable payload.

Native canvas drawing is stored as structured strokes containing tool, color, size, opacity, and points. The app does not flatten drawings into screenshots. Timeline operations update layer records through the authorized editor API. A production compositor can translate the same domain data into proxy previews and final render graphs.

## Compositing contract

Preview and MP4 export use the same shot compositor. It splits a shot at every visible visual/text layer boundary and keyframe boundary, then evaluates the active stack for each segment. Playback advances at the project frame rate while export repeats each composed segment for its exact frame duration.

- Layer intervals are half-open: `start <= time < start + duration`.
- Hidden layers are removed before source and active-version resolution. A media-group or version fallback must never make a hidden layer visible again.
- Visual layers are composed from lower to higher `orderIndex`; later layers are drawn over earlier layers.
- When an upper layer ends or is hidden, the next visible layer below it becomes the rendered result immediately.
- Empty authored intervals render blank. Text fallback is only used when the timeline has no authored visual or text layers, or when a visible text layer is active.
