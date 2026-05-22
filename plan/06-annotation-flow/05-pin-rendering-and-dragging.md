# Pin Rendering and Dragging

## Sequence

- Epic: 06-annotation-flow
- Order: 5
- Depends on: Anchor Model and Matching

## Goal

Render numbered, draggable pins anchored to assistant-message spans, with re-layout on ChatGPT re-renders.

## Scope

- Pin component as a lightweight custom element inside the HTML overlay layer.
- Initial placement at the nearest visible edge of the anchored span.
- Forgiving hitbox from `human/ui-defaults.ts`.
- Drag handler that persists per-annotation pin offset.
- `MutationObserver` scoped to the conversation container to re-layout pins on re-render.

## Acceptance Criteria

- Pins render at the expected spot for visible annotations.
- Dragging persists across reloads (verified via local recovery storage).
- ChatGPT re-rendering a message (e.g., streaming-in-progress) does not orphan pins.
- Pins are renumbered in creation order after deletion.
