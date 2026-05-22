# Service Worker Anthropic Client

## Sequence

- Epic: 05-llm-pipeline
- Order: 1
- Depends on: Options Page, Content Script to Service Worker Keep-Alive Port

## Goal

Implement the service-worker-side Anthropic client that reads the API key, selects the model, and exposes a streaming compression function.

## Scope

- Read API key and model from `chrome.storage.local`.
- Use `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true` in the worker.
- Accept a compression request shape: `{ requestId, conversationId, contextPayload }`.
- Refuse to call Anthropic when the key is missing, emitting a `missing-key` error event.
- Map SDK stream chunks to `chunk` events with text deltas.
- Emit `complete` with the final compression text and metadata, `error` with classification.

## Acceptance Criteria

- A test stub that returns canned chunks proves end-to-end stream → port → consumer behavior.
- With key unset, no network call fires.
- Switching model selection in storage takes effect on the next request without reloading the worker.
