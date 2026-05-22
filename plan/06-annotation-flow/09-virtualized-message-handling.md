# Virtualized Message Handling

## Sequence

- Epic: 06-annotation-flow
- Order: 9
- Depends on: Pin Rendering and Dragging, Sidebar List and Selection

## Goal

Place pins for off-screen virtualized messages when they mount, and scroll-to-mount when a sidebar selection targets one.

## Scope

- `MutationObserver` scoped to the conversation container; on each batch, re-check queued annotations.
- Sidebar selection that targets an unmounted message scrolls the conversation toward the approximate position and waits up to a configured timeout.
- If the message does not mount within the timeout, surface the annotation as Needs attention.

## Acceptance Criteria

- Scrolling a long conversation mounts messages and triggers pin placement automatically.
- Sidebar selection targeting an off-screen message scrolls it into view and opens the bubble.
- A message that cannot be brought back is downgraded to Needs attention with captured-context preview.
