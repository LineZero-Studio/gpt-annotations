# ChatGPT Compress Chrome Extension Implementation Spec

## Status

This spec implements the approved product and architecture baselines from `project.md` and `architecture.md`.

## Implementation Summary

Build a `pnpm` monorepo with:

- `apps/extension`: WXT, React, TypeScript Chrome extension scoped to `chatgpt.com`. Includes a ChatGPT DOM adapter, a service-worker Anthropic LLM client, a side panel, and an options page.
- `apps/api`: Hono REST API deployed to Vercel Node serverless runtime, owning shared session snapshots only. Not in the LLM request path.
- `packages/api-contract`: shared Zod DTO schemas and exported TypeScript DTO types.
- `human`: human-editable DX files for copy and visual/behavior defaults.

The MVP has local-only mutable drafts auto-keyed to ChatGPT conversation IDs. Publishing happens when the user clicks Share. The user supplies their own Anthropic API key via the options page.

## Repository Setup

Create these root files:

```txt
package.json
pnpm-workspace.yaml
.gitignore
README.md
```

Workspace layout:

```txt
apps/
  extension/
  api/
packages/
  api-contract/
```

Root scripts should support:

- `pnpm dev:extension`
- `pnpm dev:api`
- `pnpm build`
- `pnpm test`
- `pnpm test:e2e`
- `pnpm lint`
- `pnpm typecheck`

## Human-editable DX Files

Create a root `/human` folder for files a human can edit easily during development.

This is for developer experience only. It is not a user-facing feature or runtime user configuration system.

Required files:

```txt
human/
  README.md
  copy.ts
  ui-defaults.ts
  theme.css
  compression-prompt.ts
```

`human/copy.ts` should contain editable labels, warnings, confirmation text, empty states, options-page text, share-preview text, and error messages for LLM failures.

`human/ui-defaults.ts` should contain behavior and layout constants, including:

- Bubble min/max dimensions.
- Bubble viewport clamp defaults.
- Pin size and forgiving hitbox defaults if not purely CSS-controlled.
- Animation durations if used by logic.
- Debounce timings for local draft recovery.
- Scroll-to-mount timeout for virtualized messages.
- Per-session in-flight LLM request cap.

`human/theme.css` should contain CSS variables for visual defaults, including:

- Pin colors.
- Highlight colors (one set for assistant-message subregion highlight).
- Overlay z-index.
- Bubble sizing variables.
- Motion durations.

`human/compression-prompt.ts` should export the constant compression system prompt and its version string. Bumping the prompt requires bumping the version. The version is stored with every annotation.

Validate human-editable config at build or startup. Invalid values should fail fast with clear errors instead of silently falling back.

## Extension Implementation

### WXT Entries

Create WXT entries for:

- Side panel React app.
- Content script scoped to `https://chatgpt.com/*`.
- Background service worker.
- Options page React app for API key + model + debug toggles.
- Extension load/share page for installed-extension links containing a session slug.

The extension should use a fixed extension key in development so extension URLs remain stable across local builds.

### Manifest

The manifest must include:

- `host_permissions`: `["https://chatgpt.com/*", "https://api.anthropic.com/*"]`.
- `permissions`: `["storage", "sidePanel", "scripting", "tabs"]`. `tabs` is required so the side panel can read the active tab URL when the user switches tabs without re-clicking the extension action.
- Content script `matches`: `["https://chatgpt.com/*"]`.
- `side_panel` default path pointing at the side panel HTML entry.
- `action` configured so clicking the extension icon opens the side panel on the active tab.
- `options_page` (or `options_ui`) pointing at the options page entry.

### Side Panel Responsibilities

The side panel owns:

- Detecting the active tab's `chatgpt.com` conversation ID and showing an active session for it (or an empty session if none exists yet).
- A clear empty/disabled state when the active tab is not on `chatgpt.com`.
- Annotation list rendering, sorted by message position then within-message offset.
- Sidebar selection requests (scroll-to-mount + open bubble in the content script).
- Local Save action.
- Share action, including the captured-context preview confirmation dialog.
- Manual Load Session action (by session ID).
- Fork confirmation flow for shared sessions.
- New-version-available indicator when `canon_session_id` is present.
- A small in-flight indicator when the service worker is mid-stream and the bubble is not visible.

### Content Script Responsibilities

The content script runs only on `https://chatgpt.com/*` and owns:

- Shadow DOM overlay creation.
- The ChatGPT DOM Adapter (see dedicated section).
- Alt-key state tracking and per-frame hover highlighting scoped to assistant-message subregions.
- Alt-click capture and dispatching to the LLM pipeline.
- Pin rendering, draggable placement, and re-layout on ChatGPT re-renders.
- Bubble rendering and streamed text display.
- `MutationObserver` for virtualized message mount/unmount and re-running queued pin renders.
- `history.pushState`/`replaceState`/`popstate` listening for conversation switches; notifies the side panel.
- Long-lived port to the service worker for stream events.
- Long-lived port to the side panel for session-state sync.

### Shadow DOM Overlay

The content script creates one Shadow DOM overlay root per page.

The overlay includes:

- A portal container for Radix portals used inside page overlay UI.
- An HTML layer for pins and bubbles.
- Optional SVG layer for highlight shapes.

Pins and high-frequency highlights are custom lightweight elements.

Bubbles use React and Radix primitives where useful.

Any Radix portal rendered from page overlay UI must target a container inside the Shadow DOM.

### Options Page

The options page owns:

- An Anthropic API key input (write-only after first save; show "set" or "not set" state, never the key value).
- A Claude model picker (default Haiku 4.5; Sonnet 4.6 also offered).
- A provider preference radio group (`auto` / `anthropic` / `builtin`). `auto` is the default. Each option carries an inline hint describing what happens.
- A live availability indicator for the built-in on-device model derived from `LanguageModel.availability()` (available / downloadable / unavailable / not supported by this Chrome build).
- Debug toggles: verbose logging, show captured context in bubble for inspection.
- Validation that an API key has the expected `sk-ant-` prefix shape; surface a soft warning if not.

The options page never sends the key anywhere. It only writes to `chrome.storage.local`.

### Styling

Use Radix primitives plus local CSS/CSS modules.

Use Radix for accessible dialogs, popovers, and menus.

Use custom lightweight overlay elements for pins and highlights.

Visual defaults are exposed through `/human/theme.css` CSS variables where practical.

## ChatGPT DOM Adapter

All ChatGPT DOM assumptions live in a single module inside `apps/extension`, e.g. `apps/extension/src/lib/chatgpt-dom/`.

The adapter exposes a focused API:

- `getConversationIdFromUrl(url): string | null`
- `findAllAssistantMessageContainers(root): HTMLElement[]`
- `getMessageIdFromContainer(el): string | null`
- `getMessageRoleFromContainer(el): "assistant" | "user" | "system" | null`
- `getMessagePlainText(el): string`
- `findMessageContainerByMessageId(root, id): HTMLElement | null`
- `findPrecedingUserMessageContainer(assistantContainer): HTMLElement | null`
- `extractAnchorForClick(event): { messageId: string, span: { offsetStart: number, offsetEnd: number, text: string } } | null`
- `isInsideAssistantMessage(node): boolean`
- `walkSubregionForHighlight(node): { box: DOMRect, range: Range } | null`

All functions must return `null` on failure rather than throwing. The caller surfaces the failure as a user-visible error.

Add an `adapterHealthCheck()` that runs on content-script startup and reports whether all anchor points are still findable. If it fails, log and surface a non-blocking banner in the side panel: "Extension may need an update — ChatGPT layout changed."

Adapter behavior must be unit-tested against captured HTML snapshots of representative ChatGPT message structures, kept under `apps/extension/src/lib/chatgpt-dom/__fixtures__/`.

## LLM Pipeline

### Service Worker LLM Client

The service worker is the only place the Anthropic API key is read.

Two providers ship behind a common streaming interface:

- **Anthropic provider** uses `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true` (the SDK runs in the worker, not on the page). Reads the API key + model from `chrome.storage.local`; throws `MissingApiKeyError` when no key is set.
- **Chrome built-in provider** uses `globalThis.LanguageModel` (Gemini Nano). Available in Chrome 138+; throws `BuiltinUnavailableError` with a reason (`no-api` / `unavailable` / `downloading` / `downloadable`) otherwise. No key required.

A `CompressionProvider` selector reads the user's preference from `compress.providerPreference` and chooses one of the two for each request:

- `auto` (default): use Anthropic if a key is set, else use the built-in model if `LanguageModel.availability()` returns `available`, else throw `NoProviderError`.
- `anthropic`: use Anthropic; throw `NoProviderError` when no key.
- `builtin`: use the built-in model; throw `NoProviderError` when unavailable.

Each compression request:

1. The selector resolves a provider. If no provider is usable, the pipeline emits a `missing-key` or `other` error event with a description specific to which preference is in play.
2. The chosen provider streams text chunks via an async generator (`StreamEvent`). The pipeline forwards each delta as a `chunk` event over the long-lived content-script port.
3. The captured-context payload is bounded by the same truncation logic for both providers (`human/ui-defaults` limits, symmetric truncation around the clicked span).
4. On stream end, writes the final compression text plus metadata (`model`, `prompt_version`, `generated_at`) to `chrome.storage.local` keyed by request ID, then emits a `complete` event. The built-in provider records `model: "chrome-builtin-language-model"` so annotations carry provenance.
5. On error, classifies via `error-classification.ts` and emits an `error` event with a user-friendly message. Network/rate-limit/quota errors only occur on the Anthropic path; `BuiltinUnavailableError` surfaces as a clear "switch providers or update Chrome" message.

### Prompt Caching

The system prompt + extraction format header are marked with Anthropic's prompt-cache hint. The variable per-call user content block is not cached. Anthropic's 5-minute cache TTL is acceptable for active sessions.

### Concurrency

Maintain at most one in-flight LLM request per session at any time. Additional Alt-clicks during an in-flight request:

- If they target the in-flight span, no-op.
- If they target a different span, queue them with a maximum queue size from `human/ui-defaults.ts`. If the queue is full, the new click is rejected with a brief UI affordance.

Cancellation:

- Closing the bubble cancels the in-flight stream.
- Switching ChatGPT conversations cancels in-flight streams belonging to the previous conversation.

### Error Surfaces

The bubble UI must render distinct states for:

- Missing key: "Add your Anthropic API key in extension options." Link to the options page.
- Rate limited (429): "Rate limited — retrying in N seconds." Show retry/backoff state.
- Quota exceeded: explanation plus a link to Anthropic billing docs.
- Network: "Couldn't reach Anthropic. Check your connection." with retry.
- Other: generic error with a retry action and a debug-info disclosure.

No partial output is saved as an annotation. Either the stream completes and saves, or the user sees an error and no annotation is created.

## Session Lifecycle

### Auto Session Detection

On every active-tab change or content-script `pushState`/`replaceState`/`popstate` event:

- Compute the conversation ID from the URL via the ChatGPT DOM adapter.
- If a local draft for that conversation ID exists, load it.
- If not, create an empty draft.
- Notify the side panel of the active session swap.

If the URL has no conversation ID (e.g., the new-chat root), show the side panel's empty state and disable annotation actions until the user creates a conversation.

### Captured Metadata

Per session draft:

- ChatGPT conversation ID.
- Conversation URL.
- Page title at capture time.
- Viewport width and height.
- Device pixel ratio.
- Extension version.
- Captured timestamp.
- Coarse parsed browser info.
- Coarse parsed OS info.

Do not store raw user agent unless the debug toggle is enabled.

### Local Save

Save Session is local-only.

Save Session should:

- Require at least one annotation.
- Write the current draft to `chrome.storage.local`.
- Keep the session editable.
- Not create a backend record.
- Not generate a public session slug.
- Not make the session read-only.

If the user attempts Save Session with zero annotations, show a validation message and do not save.

### Share

Share Session is the first backend publish point for a draft.

Share Session should:

- Require at least one annotation.
- Open a captured-context preview dialog listing every assistant-message text snapshot and the preceding user-message text snapshot that will be published.
- Require explicit user confirmation in that dialog before publishing.
- Validate the draft against shared contract schemas.
- POST the full session snapshot to the API.
- Receive a public slug with `cmp_` prefix.
- Display an extension URL containing the session slug.
- Display copyable fallback session ID and ChatGPT conversation URL.
- Keep the current side panel in an editable local draft fork after the shared snapshot is published.

The published snapshot is immutable.

### Load Shared Session

Load sources:

- Manual session ID input in the side panel.
- Installed-extension URL containing the session slug.

Flow:

1. Fetch shared session by public slug.
2. Compare current ChatGPT conversation ID with the snapshot's conversation ID.
3. If IDs match and live messages are accessible, send session data to the content script for anchor matching and rendering.
4. If IDs differ or the live page is not accessible, render annotations in read-only mode using the captured message text inline in the sidebar.
5. If the recipient is not on `chatgpt.com` at all, show a clear non-blocking banner and offer the deep link to the original conversation URL (which may not be reachable for them).

### Forking

Loaded shared sessions are read-only until a persisted change is attempted.

Fork-triggering persisted changes:

- Saving a new compression.
- Saving a regenerated compression that replaces an existing one.
- Deleting an annotation.

When a fork-triggering change is attempted:

1. Ask the user to confirm creating a new version.
2. If canceled, do not persist the change.
3. If confirmed, apply the change to a full snapshot of the loaded session.
4. POST the snapshot to the fork endpoint.
5. Receive the new public slug.
6. Treat the new version as the active shared version.

After the creator shares a new draft, continued edits happen in a local editable fork. The original published snapshot remains unchanged.

## Annotation Implementation

Limits:

- Maximum 200 annotations per session.
- Compression text is plain text only.
- Captured assistant-message snapshot is bounded at 16,000 characters; truncate symmetrically around the clicked span if exceeded.
- Captured preceding user-message snapshot is bounded at 4,000 characters.
- Compression-text maximum length is 1,000 characters (sized for one-sentence output with margin).

Bubble behavior:

- Open at the click point.
- Clamp position to viewport.
- Render streamed text live; show typing cursor until the stream completes.
- Show Regenerate and Delete actions after stream completes.
- Use `confirm()` for delete confirmation in the MVP.

Deletion:

- Each sidebar item has a delete action.
- Pressing Delete while an annotation is focused or selected triggers deletion confirmation.

Regenerate:

- Replaces the existing compression for the same anchor.
- Fires a new LLM request with the same captured context.
- On a loaded shared session, triggers fork confirmation before the request fires.

One-compression-per-span behavior:

- If Alt-click targets a span that already has an annotation, open the existing annotation instead of creating a duplicate.
- Spans are considered equal when they share a message ID and overlap by more than a configured offset threshold.

Pin numbering:

- Pins are numbered by annotation creation order in the session.
- Sidebar items are sorted by message position in the conversation, then within-message offset.
- Renumber after deletion.

## Pin And Sidebar Implementation

Pins:

- Render as custom lightweight HTML elements inside Shadow DOM.
- Use a forgiving hitbox larger than the visible pin.
- Initial placement uses the nearest visible edge of the anchored span inside its assistant message container.
- Pins are draggable.
- Persist per-annotation pin offset in the annotation JSON document.
- Re-layout pins when ChatGPT re-renders messages (observed via `MutationObserver` scoped to the conversation container).

Sidebar:

- Sort annotations by conversation message position, then by within-message offset.
- Show unmounted annotations under Needs attention with the captured message text snapshot.
- Clicking a mounted annotation scrolls to the message and opens the bubble with an animation.
- Clicking an unmounted-but-anchorable annotation triggers scroll-to-mount.
- Clicking a permanently-missing annotation expands its captured context in place.

## Anchor Implementation

Each annotation stores:

- ChatGPT message ID (required).
- Within-message text span: `{ offsetStart, offsetEnd, text, source }` where `source` is `"markdown"` when the offsets came from ChatGPT's own `data-start`/`data-end` source-markdown offsets on the clicked subregion, or `"plain"` when they were computed against the rendered plain text via Range. This hybrid is settled in `docs/chatgpt-dom-extractor-spike.md`.
- Captured snapshot of parent assistant message text (bounded).
- Captured snapshot of preceding user message text (bounded).
- Pin placement override if dragged.

Anchor capture (at click time):

1. Walk up from the click target to the nearest subregion block inside an assistant message.
2. If that subregion exposes `data-start` and `data-end`, capture those values and set `source: "markdown"`.
3. Otherwise, compute offsets against the message's plain-text rendering via a measuring Range and set `source: "plain"`.

Matching procedure on session load:

1. Look up the live DOM node for the message ID via the adapter.
2. If found, branch on `source`:
   - `"markdown"`: locate the descendant element whose `data-start`/`data-end` match the captured offsets and place the pin against it. If the source-markdown offsets are no longer present (e.g., ChatGPT removed the attribute), fall back to the plain-text resolver using `text` for a best-effort match.
   - `"plain"`: resolve a Range inside the message using the offsets against the rendered plain text.
3. If the message ID is present in the page's known conversation but the DOM node is not mounted (virtualization), queue for mount.
4. If the message ID is not in the conversation, mark Needs attention. No re-anchor.

## Highlight Implementation

The hover highlight outlines the assistant-message subregion under the cursor while Alt is held. Highlighting outside assistant messages is suppressed.

The implementation is a Shadow-DOM-overlay approximation. There is no Chrome-DevTools parity spike.

Subregion granularity (paragraph, list item, sentence, character range) is settled during the DOM extractor spike and codified in `walkSubregionForHighlight`.

## Conversation Switch Handling

The content script must:

- Patch or wrap `history.pushState`/`replaceState` to detect SPA navigation, in addition to `popstate`.
- On detected navigation, recompute the conversation ID and notify the side panel.
- Cancel in-flight LLM streams from the previous conversation.

No traditional navigation-warning architecture is implemented.

## API Implementation

### Runtime

Use Hono on Vercel Node serverless runtime.

Use Neon Postgres through the Neon HTTP driver with Drizzle.

Use in-memory rate limiting for MVP/local protection only. Document that this is not production-grade on Vercel serverless.

### Route Style

Use versioned resource REST routes under `/v1`.

Required routes:

```txt
GET  /v1/health
POST /v1/sessions
GET  /v1/sessions/:publicSlug
POST /v1/sessions/:publicSlug/forks
```

`POST /v1/sessions` publishes a new immutable session snapshot from a local draft.

`GET /v1/sessions/:publicSlug` loads a published session by public slug.

`POST /v1/sessions/:publicSlug/forks` publishes a new immutable snapshot fork from an existing published session.

### Public Slugs

Use separate internal database IDs and public share slugs.

Public slugs use `cmp_` prefix plus a high-entropy URL-safe random token.

The public slug is the user-facing session ID.

### Database Tables

Minimum tables:

```txt
revision_roots
session_versions
```

`revision_roots` fields:

- `id`
- `latest_session_version_id`
- `created_at`
- `updated_at`

`session_versions` fields:

- `id`
- `revision_root_id`
- `parent_session_version_id`
- `public_slug`
- `chatgpt_conversation_id`
- `chatgpt_conversation_url`
- `page_title`
- `metadata_json`
- `annotations_json`
- `created_at`

The API computes `canon_session_id` when loading a session. If the loaded session is not the latest version in its revision root, `canon_session_id` should contain the public slug for the latest version. If the loaded session is latest, `canon_session_id` should be null.

Enforce a per-snapshot maximum body size at the API edge to bound abusive payloads.

## API Contract Package

`packages/api-contract` should export:

- Zod schemas for requests.
- Zod schemas for responses.
- Inferred TypeScript DTO types.
- Shared constants for validation limits (annotation count, snapshot size bounds).

It should not export:

- Database models.
- Extension state types.
- API service internals.
- UI component types.
- Anthropic request/response shapes (extension-internal).

DTO highlights:

- `AnnotationDTO`: anchor (message ID + offset span), captured snapshots, compression text, model, prompt version, generated-at, pin placement override.
- `SessionSnapshotDTO`: conversation ID, conversation URL, metadata, annotations list.

## Testing

Use Vitest for unit tests.

Use WXT-recommended E2E setup first. Use Playwright with Chromium and the built unpacked extension where needed.

Unit test targets:

- API contract validation.
- ChatGPT DOM adapter against captured HTML fixtures.
- Anchor offset round-trip (compute offset, then look it up).
- Page-position sorting and pin renumbering.
- Session lifecycle reducers/helpers (including auto-detection of conversation ID).
- Fork snapshot creation helpers.
- LLM error classification helpers.
- API route handlers where practical.

E2E test targets:

- Side panel auto-creates a session on a chatgpt.com conversation.
- Side panel shows the not-on-chatgpt empty state on other hosts.
- Alt-hover highlights only assistant-message subregions.
- Alt-click triggers an LLM call; bubble streams text; annotation saves.
- Alt-click on an existing annotation opens the existing bubble.
- Regenerate replaces the existing compression.
- Delete confirmation behavior.
- Closing the side panel mid-stream still completes and persists the annotation.
- Switching ChatGPT conversations swaps the active session and cancels in-flight streams.
- Local Save and restore prompt.
- Share publishes session and returns slug/link/fallbacks, after the captured-context preview is confirmed.
- Load shared session on matching ChatGPT conversation.
- Load shared session in read-only mode when the conversation does not match or is not accessible.
- Fork confirmation and immediate fork save.
- New-version indicator when loading an older session.
- Missing-API-key error state.
- Rate-limit error state (mock Anthropic 429).

## Manual QA Checklist

Maintain a manual QA checklist for extension behaviors that are hard to automate, including:

- Visual overlay isolation from ChatGPT's CSS.
- Pin hitbox feel.
- Draggable pin placement.
- Bubble viewport clamping on small screens.
- Highlight quality on dense assistant messages (long paragraphs, lists, code blocks, tables).
- Scroll-to-mount behavior on long virtualized conversations.
- Behavior across ChatGPT UI updates (re-run the adapter health check after every observed ChatGPT release).

## Roadmap Deferred From Implementation

- Configurable modifier key.
- Multiple compression modes.
- Support for other LLM providers.
- Hosted share/install-detection page.
- IndexedDB draft storage.
- Production-grade distributed rate limiting.
- Read-only web session view.
- User accounts and permissions.
- Backend-proxied LLM calls (would let us ship a built-in key tier).
