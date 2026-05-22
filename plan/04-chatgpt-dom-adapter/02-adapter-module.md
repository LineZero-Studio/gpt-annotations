# ChatGPT DOM Adapter Module

## Sequence

- Epic: 04-chatgpt-dom-adapter
- Order: 2
- Depends on: ChatGPT DOM Extractor Spike, Shadow DOM Overlay Root

## Goal

Codify the spike findings as a single adapter module inside `apps/extension/src/lib/chatgpt-dom/`, with the full documented API and unit tests against captured fixtures.

## Scope

- Port the validated extractor from `spike/src/` into `apps/extension/src/lib/chatgpt-dom/`.
- Implement the adapter API from `implementation.md`: `getConversationIdFromUrl`, `findAllAssistantMessageContainers`, `getMessageIdFromContainer`, `getMessageRoleFromContainer`, `getMessagePlainText`, `findMessageContainerByMessageId`, `findPrecedingUserMessageContainer`, `extractAnchorForClick`, `isInsideAssistantMessage`, `walkSubregionForHighlight`.
- Implement the **hybrid anchor strategy** decided in the spike (see `docs/chatgpt-dom-extractor-spike.md`): when the clicked subregion exposes ChatGPT's `data-start`/`data-end` source-markdown offsets, capture those and tag `span.source = "markdown"`; otherwise fall back to plain-text offsets via Range and tag `span.source = "plain"`. The resolver that turns offsets back into a Range branches on `source`.
- Use the behavior-based scroll-container detector from the spike (walk up from a message container until an actually-scrolling ancestor is found). Do not reintroduce a class-name candidate list.
- Every function returns `null` on failure rather than throwing.
- Unit tests use the captured fixtures from `spike/fixtures/` (`short-convo.json`, `code-and-tables.json`).

## Acceptance Criteria

- All adapter functions documented in `implementation.md` exist and are tested.
- `extractAnchorForClick` round-trip test recovers the same text via offset re-resolution, for both `source: "markdown"` and `source: "plain"` paths.
- A test confirms `source: "markdown"` is preferred when `data-start`/`data-end` are present on the subregion, and `source: "plain"` is used when they are absent.
- Tests cover at least the short-convo and code-and-tables fixtures. A long-virtualized fixture is captured later in epic 06 and added when available.
- The adapter exposes a single `SELECTORS` module so all ChatGPT-DOM assumptions live in one file (matches the spike's pattern).
