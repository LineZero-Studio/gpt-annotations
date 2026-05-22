# Streaming and Cancellation

## Sequence

- Epic: 05-llm-pipeline
- Order: 3
- Depends on: Service Worker Anthropic Client

## Goal

Stream Anthropic chunks to the content script and support clean cancellation from the consumer side.

## Scope

- Each text delta from the SDK stream is forwarded as a `chunk` event over the keep-alive port.
- `cancel-compression` from the content script aborts the SDK stream and stops further `chunk` events.
- On stream end, emit `complete`; on SDK error, emit `error` with classification.

## Acceptance Criteria

- A consumer sees ordered chunks ending with `complete`.
- A consumer that sends `cancel-compression` mid-stream stops receiving chunks and the SDK request is aborted (verified via SDK abort signal).
- An aborted stream does not produce a saved annotation.
