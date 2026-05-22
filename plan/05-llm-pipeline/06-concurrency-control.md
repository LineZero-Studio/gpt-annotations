# Concurrency Control

## Sequence

- Epic: 05-llm-pipeline
- Order: 6
- Depends on: Streaming and Cancellation

## Goal

Enforce one in-flight LLM request per session with a small queue and a clear UI affordance on overflow.

## Scope

- Per-session in-flight tracking inside the service worker.
- A bounded queue with size from `human/ui-defaults.ts`.
- Behaviors: duplicate Alt-click on the in-flight span is a no-op; Alt-click on a different span queues; queue-full clicks are rejected with a brief UI affordance.
- Cancellation paths drain queue items for the same conversation when needed.

## Acceptance Criteria

- Two rapid Alt-clicks on different spans process sequentially.
- Three rapid Alt-clicks beyond the queue cap reject the overflow with a visible affordance.
- Switching conversations drains the queue for the prior conversation.
