# Viz 360

Viz 360 is an AI-assisted visual storytelling and animatic production workspace. It covers the complete seeded path from project idea and script through storyboards, a multilayer shot editor, reviewable AI variants, render validation, and export.

The core rule is: **human directs, AI assists on demand**. Generated work is traceable and non-destructive.

## Stack

- Next.js App Router, React, and strict TypeScript
- SQLite persistence through `better-sqlite3`
- Zod-validated server APIs and HTTP-only demo sessions
- Native structured-stroke canvas and time-based timeline
- OpenAI-powered script generation and visual setup from a screenplay plus one reference clip
- Vitest domain tests and Playwright critical-flow tests

## Start locally

```bash
npm install
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Continue as Sumit**; no paid API key is required.

## Verify

```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run test:e2e
```

## Mock provider mode

## Configure AI generation

Create `.env.local` from `.env.example`, then add your OpenAI API key:

```bash
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-5.4
FFMPEG_PATH=ffmpeg
```

Restart the development server after changing environment variables. In the Script workspace, enter a story prompt to create an editable screenplay. Then upload one JPG, PNG, WebP, MP4, MOV, or WebM reference. Video uploads are converted into a representative still with FFmpeg, and that still plus the saved script is sent to OpenAI to create continuity-ready characters and backgrounds. The app surfaces a configuration error instead of faking results when no key is present.

## Multiple model providers

Viz 360 exposes a provider and model selector in the Script workspace. Keys never reach the browser; add cloud credentials only in `.env.local`:

```bash
# OpenAI
OPENAI_API_KEY=your_key
OPENAI_MODEL=gpt-5.4

# Google Gemini
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-2.5-flash

# Local Ollama (no API key)
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Ollama is auto-detected. On this Mac, the installed vision-capable local model is `hf.co/google/gemma-4-12B-it-qat-q4_0-gguf:Q4_0`; use it for character/background analysis. `qwen3:8b` is a good local text-only script option. Cloud models can be typed into the model field if the provider account grants access.

For OpenAI Build Week, keep a verifiable GPT-5.6 path: if your OpenAI API account has the model, set `OPENAI_MODEL=gpt-5.6` (or select/type that model in the app), exercise it in the submitted workflow, and document that usage alongside your Codex session evidence. Do not claim GPT-5.6 API usage unless the request actually succeeds.

The older storyboard, render, and variant queue demos remain local mock workflows; screenplay and creative-setup generation use the selected real provider.

## Storyboard to animatic workflow

Open **Storyboards** and use **Generate all drafts**. Viz 360 turns the current saved screenplay into a persisted set of text-first storyboard shots. Every frame includes:

- the exact script coverage for that frame;
- shot framing, movement, lens, and duration; and
- a copyable image-generation prompt.

Generate an image with your preferred tool, open that shot, and either paste the image into the editor or use **Upload image or paste anywhere**. Viz 360 adds it as a visual keyframe layer on the timeline. The existing **Generate animatic** step then uses that shot context as the next iteration toward the final cut.

## Add a real provider

Implement the capability adapter described in [docs/ai-provider-system.md](docs/ai-provider-system.md), persist outputs through an object-storage adapter, and move job execution to a durable worker. Do not call a provider from an ordinary page request or expose provider credentials to the browser.

## Documentation

- [Implementation plan](docs/implementation-plan.md)
- [Product architecture](docs/product-architecture.md)
- [Data model](docs/data-model.md)
- [AI provider system](docs/ai-provider-system.md)
- [Timeline architecture](docs/timeline-architecture.md)
- [Background jobs](docs/background-jobs.md)
- [Local development](docs/local-development.md)
- [Deployment](docs/deployment.md)

The accepted implementation concept is saved at `docs/accepted-editor-concept.png`. The generated cinematic production asset is saved at `public/media/last-explorer.png`.
