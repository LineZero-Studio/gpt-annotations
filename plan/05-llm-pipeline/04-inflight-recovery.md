# In-flight Recovery

## Sequence

- Epic: 05-llm-pipeline
- Order: 4
- Depends on: Streaming and Cancellation

## Goal

Persist in-flight LLM request state and final results to `chrome.storage.local` so closing the side panel mid-stream still completes and persists the annotation.

## Scope

- On stream start, write `{ requestId, status: "in-flight", conversationId, anchor }`.
- On each chunk, optionally update a debounced progress record.
- On complete, write `{ status: "complete", text, metadata }`.
- On error, write `{ status: "error", classification }`.
- Side panel queries pending records on open and reconciles with the annotation list.
- Records are pruned after a successful pickup or after a TTL.

## Acceptance Criteria

- Closing the side panel mid-stream and reopening shows the completed annotation.
- An error mid-stream surfaces the error state on side-panel reopen.
- Pruned records do not accumulate over time.
