# ChatGPT Compress

A Chrome extension that turns ChatGPT's long-winded answers into one-sentence compressions, anchored to the exact passage you Alt-clicked.

> **Status: prototype.** End-to-end flow works against a local backend; not on the Chrome Web Store yet. See [Status](#status) for the punch list.

## What it does

ChatGPT replies are often three screenfuls when one sentence would do. With the extension loaded on [chatgpt.com](https://chatgpt.com):

1. Hold **Alt** to highlight assistant-message paragraphs, list items, code blocks, or tables under the cursor.
2. **Alt-click** any subregion. A bubble opens at the click and streams a one-sentence compression of what that region actually said.
3. Numbered pins persist in the gutter; the side panel lists every compression for the current conversation; click a pin or sidebar item to re-open the bubble.
4. **Share** the annotated conversation as a public snapshot, or load someone else's share link to read their compressions inline.

The model writes one tight sentence by design — the system prompt is built to refuse padding, hedging, and "this section discusses..." preamble.

## How it works (the short version)

- **Two providers**, selected per request via a stored preference:
  - **Anthropic Claude** when you've pasted an API key into extension options. Uses your own key; cost goes to your Anthropic account. Streams via `@anthropic-ai/sdk` from the service worker.
  - **Chrome's on-device `LanguageModel`** (Gemini Nano) as a free fallback in Chrome 138+. Runs locally; no key, no network for the model itself.
- **DOM adapter** locates assistant messages via `[data-message-id]` + `[data-message-author-role]` and uses ChatGPT's own `data-start`/`data-end` markdown offsets as the primary anchor (with plain-text Range offsets as a fallback). All ChatGPT-specific assumptions live in a single file.
- **Annotations** persist in a content-script-side store and broadcast to the side panel via a long-lived `chrome.runtime.connect` port.
- **Share/load/fork** publishes immutable snapshots to a Hono + Drizzle + Neon Postgres backend included in the repo (`apps/api`).

## Install (developer mode)

```sh
pnpm install
pnpm --filter @chatgpt-compress/extension build
```

Then in Chrome:

1. Visit `chrome://extensions`.
2. Toggle **Developer mode** on.
3. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3/`.
4. Click the extension icon — the side panel opens.
5. Open the extension's options (`chrome://extensions` → Details → Extension options) and paste your Anthropic API key, or leave it blank to use Chrome's built-in model.

The first ChatGPT page reload after install picks up the content script.

## Develop

```sh
# Install once
pnpm install

# Hot-reloading WXT dev server (extension)
pnpm dev:extension

# Local API for share/load/fork (Hono on :8787)
pnpm dev:api

# Type-check the whole workspace
pnpm typecheck

# Unit tests (Vitest, fast)
pnpm test
```

### Project layout

```
apps/
  extension/     WXT + React + TypeScript Chrome extension
  api/           Hono + Drizzle + Neon Postgres (share backend)
packages/
  api-contract/  Zod DTO schemas shared by the extension and the API
human/           Editable copy, theme variables, system prompt + version
spike/           Standalone DOM-extractor harness for chatgpt.com
docs/            Spec docs + spike findings
plan/            Per-story task specs the project was built from
```

### Backend setup (optional, only for share/load/fork)

`apps/api` defaults to in-memory storage when no `DATABASE_URL` is set, which is sufficient for `pnpm test` and local share/load round-trips during one process lifetime. For a persistent backend you need:

1. A Neon Postgres project (or any Postgres reachable from Vercel).
2. `DATABASE_URL` set in the environment.
3. `pnpm --filter @chatgpt-compress/api db:migrate` to run the migration in `apps/api/drizzle/`.

The extension's options page has a "Share backend" field that points to the API base URL — defaults to `http://localhost:8787`, set to your deployed origin for production.

## Privacy

- **API key**: stored in `chrome.storage.local`, read only by the extension service worker. Never sent anywhere except `api.anthropic.com`.
- **Conversation content**: stays in your browser by default. Compressions and the surrounding captured message text leave your machine only when you click **Share session** in the side panel and confirm the explicit captured-context preview.
- **No telemetry, no analytics, no third-party tracking.**

## Status

Working today:

- ✅ Alt-key highlight, Alt-click capture, streaming compression bubble
- ✅ Annotation store, numbered pins, sidebar list with click-to-scroll
- ✅ Regenerate, delete, scroll-to-mount for virtualized messages
- ✅ Anthropic + Chrome on-device LanguageModel providers behind a preference
- ✅ Share / load / fork flow with captured-context preview and conversation-mismatch read-only view
- ✅ 144 extension + 18 API + 11 api-contract tests pass

Deferred:

- Pin dragging (positions render but aren't drag-relocatable yet)
- Fork-on-edit hooked to mid-bubble actions (the dialog exists; the bubble's regenerate/delete don't auto-route through it when viewing a loaded shared session)
- "Needs attention" UI for permanently-missing messages
- E2E tests against the built unpacked extension
- Real backend deployment (works against `pnpm dev:api`; no production URL wired)
- Chrome Web Store icons and listing

## Acknowledgements

Specs (`project.md`, `architecture.md`, `implementation.md`) and per-story task files (`plan/`) capture the design reasoning. The DOM extractor spike findings are in `docs/chatgpt-dom-extractor-spike.md`.

## License

MIT — see [`LICENSE`](./LICENSE).
