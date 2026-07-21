# Background jobs

Local mock jobs are persisted in SQLite and advance when project state is polled. This makes the demo restart-safe and testable without a queue service or API key.

Production deployment should replace the advancement function with a durable queue worker while retaining job IDs, idempotent input snapshots, progress, retries, cancellation, normalized errors, logs, and output links.
