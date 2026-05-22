# Manual QA Checklist

## Sequence

- Epic: 08-verification
- Order: 3
- Depends on: Extension E2E Tests

## Goal

Maintain a manual QA checklist for behaviors that are hard to automate.

## Scope

- Visual overlay isolation from ChatGPT's CSS.
- Pin hitbox feel.
- Draggable pin placement.
- Bubble viewport clamping on small screens.
- Highlight quality on dense assistant messages (long paragraphs, lists, code blocks, tables, math).
- Scroll-to-mount behavior on long virtualized conversations.
- Behavior re-checked after each observed ChatGPT UI release (run `adapterHealthCheck()` first).

## Acceptance Criteria

- Checklist is committed under `manual-qa/` and updated each MVP-blocking change.
- Each item has a written "expected behavior" line so future testers know the bar.
