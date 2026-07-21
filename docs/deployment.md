# Deployment

The included standalone Next.js build is appropriate for a stateful Node deployment with a persistent filesystem. For production, use PostgreSQL, object storage with signed URLs, a durable job runner, a production identity provider, rate limiting, and secret management.

Run `npm run build` and start with `npm start`. Configure the variables documented in `.env.example`.
