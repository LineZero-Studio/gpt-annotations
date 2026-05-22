# Bubble and Streamed Text

## Sequence

- Epic: 06-annotation-flow
- Order: 4
- Depends on: Alt-click to LLM Request, Error Classification and Bubble Surfaces

## Goal

Render the annotation bubble with a typing-cursor stream UI, viewport clamping, and post-stream actions.

## Scope

- React bubble inside the Shadow DOM overlay, anchored to the click point.
- Viewport clamping using `human/ui-defaults.ts`.
- Typing-cursor view while stream is active.
- Post-stream: Regenerate and Delete actions visible.
- Close on outside-click or Escape; closing cancels in-flight stream.

## Acceptance Criteria

- Bubble appears within one frame of Alt-click.
- Bubble repositions to stay on-screen near viewport edges.
- Close while streaming cancels the SW request.
- Stream complete reveals Regenerate and Delete actions.
