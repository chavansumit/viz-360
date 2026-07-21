# Data model

Core relational tables are `users`, `workspaces`, `workspaceMembers`, `projects`, `scripts`, `storyboards`, `shots`, `layers`, `characters`, `backgrounds`, `variants`, `jobs`, and `activities`.

Ordering is explicit with `orderIndex`. Shots and layers have lock, visibility, status, timing, and settings fields. Variants store provider/model metadata, prompt, parent relationships, and immutable input snapshots. Jobs store lifecycle, progress, retry count, normalized errors, input snapshot, and output asset.

Flexible JSON is limited to provider settings, layer payloads, drawing documents, and immutable snapshots.
