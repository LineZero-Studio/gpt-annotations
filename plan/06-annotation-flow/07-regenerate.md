# Regenerate

## Sequence

- Epic: 06-annotation-flow
- Order: 7
- Depends on: Bubble and Streamed Text, Alt-click to LLM Request

## Goal

Implement Regenerate from the bubble: refire the LLM with the same captured context and replace the existing compression.

## Scope

- Regenerate action in the bubble after stream completes.
- New request reuses the stored captured context, not a freshly extracted one.
- Replaces the existing annotation's compression text and metadata.
- On a loaded shared session, Regenerate triggers fork confirmation before firing.

## Acceptance Criteria

- Regenerate replaces text in place; no new annotation is created.
- Captured-context payload is identical to the original request.
- Fork confirmation appears on shared-session Regenerate and is required to proceed.
