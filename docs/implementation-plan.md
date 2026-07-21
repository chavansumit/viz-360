# Viz 360 implementation plan

## Architecture decision

Viz 360 uses Next.js App Router with strict TypeScript, SQLite through `better-sqlite3`, Zod-validated route handlers, React client workspaces, and deterministic local mock providers. SQLite is the runnable local database; the repository/service boundary is intentionally small so PostgreSQL can replace it without changing the UI contracts.

The editor uses native canvas for structured strokes because this vertical slice needs frame-aware drawing, serialization, and undo-ready data—not a full scene graph. A future Konva adapter can add complex transform handles without changing stored drawing documents.

## Route map

- `/sign-in` — demo authentication
- `/studio` — authenticated application shell and all production workspaces
- `/api/auth` — session create/read/delete
- `/api/projects` — authorized project read/create
- `/api/projects/:id` — project settings and script autosave
- `/api/editor` — shot and layer mutations
- `/api/jobs` and `/api/jobs/:id` — async mock job creation, progress, retry, cancellation

## Component architecture

- `StudioApp` owns screen routing and server-state refresh.
- `AppShell` owns navigation, project context, and session actions.
- Dashboard and project screens own focused workflow surfaces.
- `ShotEditor` owns preview playback, canvas tools, timeline selection, and inspector mutations.
- Domain math stays in `lib/domain.ts`; persistence and access checks stay in `lib/db.ts`.

## Checklist

- [x] Authentication and workspace authorization
- [x] SQLite schema, migrations-on-start, and seeded project
- [x] Dashboard and new-project flow
- [x] Script autosave and reviewable mock script generation
- [x] Storyboard grid/list review
- [x] Shot playback, drawing canvas, timeline, tracks, and inspector
- [x] Character, background, style, asset, and audio libraries
- [x] Provider-independent mock jobs with progress, retry, and cancellation
- [x] Non-destructive variant comparison and provenance
- [x] Final-review and mock-render workflow
- [x] Unit and critical-journey Playwright coverage
- [ ] Production PostgreSQL, object storage, and real provider adapters
- [ ] Multi-user invitations and production OAuth
- [ ] High-resolution video composition worker
