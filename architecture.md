# ChatGPT Compress Chrome Extension Architecture Spec

## Status

This spec is based on the approved product baseline in `project.md` and the architecture decisions made collaboratively after product approval.

## System Overview

The MVP is a Chrome Manifest V3 extension scoped to `chatgpt.com`, backed by a custom API for shared snapshots and using Claude (via Anthropic's API) for compression generation. Anthropic calls are made directly from the extension's service worker using the user's own API key. Our backend never sees the API key and is not in the LLM request path.

The extension owns the page review experience, the in-flight LLM streams, and local drafts. The custom API owns published immutable session snapshots, public share slugs, and fork/version metadata.

## Repository Architecture

Use a `pnpm` monorepo.

Top-level structure:

```txt
apps/
  extension/
  api/
packages/
  api-contract/
```

Responsibilities:

- `apps/extension`: WXT React TypeScript Chrome extension, scoped to `chatgpt.com`.
- `apps/api`: Hono API deployed on Vercel, owning shared snapshots only.
- `packages/api-contract`: shared REST DTO types and Zod schemas only.

The shared contract package must not contain extension internals, API internals, database models, UI state types, or Anthropic request/response shapes (those are extension-internal).

## Extension Stack

Use WXT with React and TypeScript.

WXT manages the Manifest V3 extension structure, including:

- Side panel entry.
- Content script entry restricted to `https://chatgpt.com/*`.
- Background service worker entry.
- Options page entry for API key and model configuration.
- Manifest generation.
- Build outputs.

## Extension Components

### Side Panel

The Chrome side panel is the primary sidebar UI.

The side panel owns:

- Current conversation session state (auto-keyed to the active ChatGPT conversation ID).
- Annotation list state.
- Save/share/load flows.
- Fork confirmation flow.
- Share-time captured-context preview.
- User-facing warnings and confirmations.
- A clear empty/disabled state when the active tab is not on `chatgpt.com`.

### Content Script

The content script runs only on `https://chatgpt.com/*`.

The content script owns:

- Detecting assistant-message DOM regions and their message IDs.
- Detecting the active conversation ID from the URL.
- Alt-key hover highlighting scoped to assistant messages.
- Alt-click capture inside assistant messages.
- Anchor extraction (message ID plus within-message span).
- Anchor matching when a session loads.
- Scroll-to-mount logic for virtualized off-screen messages.
- Shadow DOM overlay creation, pin placement, and bubble rendering.
- Holding the long-lived port to the service worker that keeps in-flight LLM streams alive.

### Shadow DOM Overlay

Injected UI lives inside a single Shadow DOM overlay root so extension UI is isolated from ChatGPT's CSS and React tree.

The overlay contains:

- HTML pins.
- HTML annotation bubbles.
- Optional SVG layer for highlight shapes.

Rendering is hybrid:

- Direct DOM/lightweight imperative rendering for high-frequency hover highlights and pin measurements.
- React where it materially simplifies lower-frequency UI such as the annotation bubble and its streaming text view.

### Background Service Worker

The service worker is the LLM client.

The service worker owns:

- Reading the Anthropic API key from `chrome.storage.local`.
- Making streaming calls to Anthropic with prompt caching applied to the fixed system prompt and extraction-format framing.
- Routing token chunks back to the content script via the long-lived port for live rendering.
- Persisting in-flight request state and the final result to `chrome.storage.local` keyed by request ID, so a closed side panel does not lose results.
- Backend persistence calls (publish, fork, load shared session) when routed through the worker.
- Setup messages and tab/navigation coordination when needed.

The service worker must never expose the Anthropic API key to the content script, the side panel, or the page.

### Options Page

A dedicated options page owns:

- Pasting and storing the Anthropic API key.
- Selecting the Claude model (default Haiku 4.5).
- Optional debug toggles (verbose logging, raw context inspection).

The options page writes to `chrome.storage.local` and never sends the key elsewhere.

## Runtime State Ownership

State ownership is split by boundary:

- Side panel owns conversation session state and annotation UI state.
- Content script owns page geometry, the overlay, and the keep-alive port.
- Service worker owns API key access, in-flight LLM streams, and backend persistence.

Active session scope is active-tab only and scoped to one ChatGPT conversation. Switching conversations requires the side panel to re-sync with the content script before showing or mutating session state.

## Messaging Architecture

Use two messaging paths:

- A long-lived `chrome.runtime.connect` Port between the **content script** and the service worker. This port keeps the worker awake during LLM streams and survives the user closing the side panel.
- A separate, shorter-lived port between the side panel and the content script for session-state synchronization.
- One-shot messages for setup, persistence coordination, tab lookup, options updates, and backend tasks.

The content-script ↔ service-worker port carries:

- LLM stream start/chunk/end events.
- Cancellation requests.
- In-flight status queries (so the side panel can show "generating…" if it opens during a stream).

The side-panel ↔ content-script port carries:

- Active conversation ID changes.
- Annotation create/update/delete events.
- Sidebar selection requests.
- Anchor matching results.

One-shot messages cover:

- Injecting or initializing content scripts.
- Looking up active tab information.
- Share/load/fork API calls.
- Options-page updates to the stored API key or model selection.

## LLM Request Architecture

All LLM requests originate in the service worker. Two providers run behind a `CompressionProvider` selection layer:

- **Anthropic Claude** (primary). Uses the user-supplied API key read from `chrome.storage.local`. Higher-quality compressions; cost goes to the user's Anthropic account. Network call to `api.anthropic.com`.
- **Chrome built-in on-device model** (free fallback). Uses `globalThis.LanguageModel` (Gemini Nano), available in Chrome 138+ when the on-device model component is installed. Runs entirely on-device — no network, no key, no account. Lower quality than Claude.

Provider selection is driven by a user preference (`auto` / `anthropic` / `builtin`) stored in `chrome.storage.local` under `compress.providerPreference`:

- `auto` (default): use Anthropic when a key is set, otherwise the built-in model.
- `anthropic`: use Anthropic; surface a missing-key error if no key is set.
- `builtin`: use the built-in model; surface a not-available error if Chrome lacks support.

The same compression system prompt and user-content framing serve both providers — see `human/compression-prompt.ts`. Each provider streams chunks through a shared async-generator interface (`StreamEvent`) so the pipeline, error path, in-flight recovery, and concurrency control are provider-agnostic.

Request shape (Anthropic):

- A constant system prompt (the compression instruction set) plus the per-call user content block.
- A per-call user content block containing the captured context payload from the content script (clicked-text span, parent assistant message text and ID, preceding user message text and ID, conversation ID).
- Streaming response, parsed for the compression text.

Prompt caching (Anthropic only):

- The system prompt is marked for caching.
- Anthropic's 5-minute cache TTL fits an active click-fest session well. Cold-start cost is paid once per idle gap.
- The built-in model has no prompt-caching equivalent; cache hints are silently ignored.

Concurrency:

- One in-flight LLM request per session at a time. Additional Alt-clicks during an in-flight request queue or are rejected with a clear UI affordance.
- Cancellation: clicking a pin or closing the bubble cancels the in-flight stream cleanly.

Error handling surfaces to the bubble:

- No provider available (no Anthropic key AND no on-device model) → bubble shows a clear "Add your Anthropic key in extension options" affordance and never fires a request.
- Preference-anthropic without key → bubble points the user at either adding a key or switching to auto mode.
- Preference-builtin without browser support → bubble explains the requirement and points the user at chrome://components or switching to auto mode.
- Rate-limited (429, Anthropic only) → bubble shows wait/retry with backoff.
- Network/other errors → bubble shows error state with retry.

The service worker should bound the captured-context payload size before sending. If the context exceeds a defined token budget after the extractor's own trimming, the worker truncates and notes the truncation in the bubble.

## API Key Storage

The Anthropic API key is stored in `chrome.storage.local`.

- Only the service worker reads the key.
- The key is never logged.
- The key is never sent to the content script, side panel, page, or our backend API.
- `chrome.storage.sync` is not used so the key does not propagate to the user's Google account sync surface.

## Permissions

Use a chatgpt.com-scoped permission posture.

Manifest permissions:

- `host_permissions`: `["https://chatgpt.com/*", "https://api.anthropic.com/*"]`.
- `permissions`: `["storage", "sidePanel", "scripting", "tabs"]` at minimum. `tabs` is required so the side panel can read the active tab's URL across tab switches to decide between not-on-chatgpt empty state and active-session state.
- Content script `matches`: `["https://chatgpt.com/*"]`.

Optional host permissions are not required for the MVP.

## Modifier Key

The compression-creation modifier key is fixed to Alt in the MVP. Configurability is deferred to the roadmap.

## Page Interaction Architecture

There is no Comment Mode.

Normal ChatGPT page interactions continue to work.

The content script intercepts:

- Clicks on existing compression pins, with a forgiving hitbox.
- Alt-clicks inside assistant-message DOM regions only.

Alt-clicks outside assistant messages, including on user messages, the input box, the conversation header, and ChatGPT's own UI chrome, are not intercepted.

If an Alt-click targets a span that already has a compression, the existing annotation opens instead of creating a duplicate.

Only one compression is allowed per anchored span.

## ChatGPT DOM Adapter

All assumptions about ChatGPT's DOM structure live in a single file inside `apps/extension`. This is the only place that knows how to:

- Find assistant message containers.
- Read message IDs.
- Identify the conversation ID from the URL.
- Walk from a clicked element up to its parent assistant message.
- Extract the within-message span for an Alt-click.
- Find the preceding user message for a given assistant message.

The adapter must fail loudly. If the structure is no longer recognized, the bubble shows "Couldn't read this ChatGPT message — the extension may need an update" and the failure is logged via the debug toggle.

The adapter is the maintenance surface for ChatGPT UI changes.

## Navigation And Conversation Switching

ChatGPT is a single-page app. The content script must observe `history.pushState`/`replaceState`/`popstate` to detect conversation switches and notify the side panel.

There is no navigation-warning architecture. ChatGPT does not have traditional navigation away from `chatgpt.com` during normal use, and annotations are tied to conversation IDs rather than page URL, so leaving and returning to a conversation does not lose state.

## Virtualized Message Handling

Long ChatGPT conversations virtualize older messages out of the DOM.

When the content script attempts to render a pin for an annotation whose message ID is not currently in the DOM:

- It enqueues the annotation for later render.
- On any DOM mutation (observed via `MutationObserver` scoped to ChatGPT's conversation container), it re-checks queued annotations.
- When a sidebar click targets an unmounted message, the content script scrolls the conversation container to the approximate position of that message (best effort), then waits for the mount and renders the bubble.
- If the message never appears within a bounded timeout, the annotation is surfaced as Needs attention with the captured message text inline in the sidebar.

## Local Draft And Recovery Storage

Draft session state is primarily in memory in the side panel.

Use debounced `chrome.storage.local` writes for recovery, keyed by ChatGPT conversation ID.

The service worker uses `chrome.storage.local` to record in-flight LLM request state and final results, keyed by request ID, so closing and reopening the side panel mid-stream recovers the result.

`chrome.storage.local` also holds short-lived pending shared-session load records for when a shared link is opened.

Save Session is local-only in the MVP. It writes the current mutable draft to local recovery storage and does not create a backend session.

Share Session is the first backend publish point for a session.

IndexedDB is deferred to the roadmap.

## Backend Stack

Use a custom API built with Hono and deployed on Vercel.

Use Neon Postgres as the database.

Use Drizzle for database access and migrations.

Use REST plus Zod for the API contract.

The extension and API share DTO schemas through `packages/api-contract`.

The backend has no role in the LLM request path. It only ingests and serves shared session snapshots.

## Backend Security Model

There are no user accounts in the MVP.

Published shared sessions are public by unguessable ID.

Use separate internal database IDs and public share slugs. Public slugs are high-entropy and URL-safe.

API protection for the MVP:

- Validate all requests with Zod schemas.
- Use high-entropy public slugs for access.
- Enforce a per-snapshot maximum payload size to bound the cost of an abusive client.
- Add CORS rules appropriate for the extension origin and development origins.
- Use in-memory rate limiting for local/MVP development only.

Production-grade distributed rate limiting is deferred.

## Data Storage Model

Use a hybrid storage model.

Store relational metadata for:

- Revision roots.
- Session versions.
- Parent/fork relationships.
- Public share slugs.
- Created/saved timestamps.
- ChatGPT conversation ID metadata (the URL key the snapshot was captured from).

Store annotations and captured message context as JSON documents inside published session versions.

Each annotation JSON document includes:

- The clicked-text span and its within-message offset.
- The anchored ChatGPT message ID.
- The full text snapshot of the parent assistant message at capture time.
- The text snapshot of the preceding user message at capture time.
- The compression text returned by Claude.
- The Claude model identifier and prompt version used.
- The generation timestamp.
- The pin placement override if the user dragged it.

The API response computes `canon_session_id` from the revision root. If the loaded session is not the latest version, `canon_session_id` is non-null and points to the latest canonical session version.

The extension uses a non-blocking, dismissable indicator when `canon_session_id` is present to tell the user a newer version exists.

## Fork And Version Architecture

Published shared sessions are immutable.

Unshared drafts are local-only and mutable.

Clicking Share publishes the current local draft as an immutable public snapshot.

When a user loads a published shared session, it remains read-only until they attempt to persist a change.

Persisted changes that trigger fork confirmation:

- Saving a new compression.
- Saving a regenerated compression that replaces an existing one.
- Deleting an annotation.

Fork model:

- A fork is a full snapshot copied from the parent session.
- The fork belongs to the same revision root as the parent.
- The revision root identifies the newest canonical session version.
- Older versions receive a computed `canon_session_id` in API responses.

After a creator shares a session, continued edits in that same browser create a local draft fork rather than mutate the published version.

## Anchor Architecture

Anchors are identity-bound to ChatGPT message IDs. The qa-extension layered selector + re-anchor strategy is intentionally not used here because message IDs are stable identifiers issued by ChatGPT.

Anchor data per annotation:

- ChatGPT message ID (required).
- Within-message text span: the clicked text and its character offset in the message's plain-text rendering.
- A bounded text snapshot of the clicked region for visual reference in the sidebar when the message is unmounted or unavailable.

Matching procedure when a session loads:

- For each annotation, look up the live DOM node for its message ID.
- If found, place the pin using the within-message offset.
- If not found, queue for virtualization mount or mark Needs attention if it never appears.

There is no re-anchor flow. Annotations cannot be moved to a different message. If the original message is gone, the user deletes the annotation.

## Pin Placement Architecture

Initial pin placement chooses the nearest visible edge of the anchored span inside its assistant message container.

Pins are draggable. The dragged offset is stored per-annotation and travels with shared snapshots.

When ChatGPT re-renders messages (which can happen on streaming-in-progress or on conversation re-fetches), pins must reposition to match the current layout of their anchored span.

## Highlight Architecture

The hover highlight outlines the assistant-message subregion under the cursor while Alt is held. Highlighting outside assistant messages is suppressed.

The implementation is a Shadow-DOM-overlay approximation, not Chrome-DevTools parity. Because the highlight is constrained to known assistant-message DOM regions, the original qa-extension highlight feasibility spike is not needed.

Subregion granularity (paragraph, list item, sentence, character range) is settled during the DOM extractor spike.

## Share And Load Architecture

MVP share output includes:

- Extension URL containing the public session slug.
- Copyable session ID fallback.
- Copyable ChatGPT conversation URL the snapshot was captured from.

Use a fixed extension key in development so extension URLs remain stable across local builds.

Do not include a hosted install/share page in the MVP.

When sharing a new local draft:

- Validate that the session has at least one annotation.
- Show the share-time captured-context preview and require user confirmation.
- Publish the current local draft to the backend.
- Receive a public session slug.
- Generate extension URL plus copyable fallback session ID and ChatGPT conversation URL.

When loading a shared session:

- Fetch session data by public slug.
- Compare current ChatGPT conversation ID against the snapshot's conversation ID.
- If the IDs match and the messages are accessible in the live page, render pins and annotations inline.
- If the IDs differ or the live page is not accessible, render annotations in read-only mode using the captured message text snapshots stored on the snapshot.
- Store pending load state in `chrome.storage.local` if any redirect or tab change is required.

## Captured Browser And Conversation Metadata

Store per session version:

- ChatGPT conversation ID.
- Viewport size.
- Device pixel ratio.
- Extension version.
- Captured timestamp.
- Coarse parsed browser info.
- Coarse parsed OS info.

Do not store the raw user agent unless the debugging toggle is enabled.

Do not store the user's Anthropic API key in session snapshots under any condition.

## Roadmap Items Explicitly Deferred

- Configurable modifier key.
- Multiple compression modes (critique, rephrase, trace).
- Support for other LLM providers.
- IndexedDB draft storage.
- Hosted share/redirect/install-detection page.
- Production-grade distributed rate limiting.
- Rich web read-only share page.
- Accounts, teams, permissions, billing, integrations.

## Architecture Risks

- ChatGPT's DOM is undocumented and changes regularly. The ChatGPT DOM adapter is the maintenance hotspot and must fail loudly.
- ChatGPT virtualizes long conversations. Off-screen annotation rendering depends on best-effort scroll-to-mount.
- The Anthropic API call uses the user's key. Rate limits, quota errors, and key revocation must surface cleanly in the bubble.
- Service worker MV3 lifecycle requires the content-script-held port (not the side-panel-held port) to keep in-flight streams alive. Closing the side panel mid-stream must still complete and persist the result.
- Sharing publishes private ChatGPT conversation content to our backend. The share-time preview is the only safeguard; users must visibly understand what they are publishing.
- In-memory rate limiting is not production-safe on Vercel serverless infrastructure.
- Extension URLs depend on a stable extension ID; development uses a fixed extension key.
