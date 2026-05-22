# Sidebar List and Selection

## Sequence

- Epic: 06-annotation-flow
- Order: 6
- Depends on: Side Panel Shell, Pin Rendering and Dragging

## Goal

Render the annotation list in the side panel, sorted by conversation position then within-message offset, with selection that scrolls and opens the bubble.

## Scope

- List items show the pin number, compression text, and a short captured-context preview.
- Sorted by `messageId` order in the conversation, then by `offsetStart`.
- Selecting an item sends `sidebar-selection-request` to the content script.
- Content script scrolls to the message and opens the bubble with the configured animation.

## Acceptance Criteria

- List ordering matches the conversation order.
- Clicking an item scrolls the conversation to the message and opens the bubble.
- Selecting an unmounted-but-anchorable item triggers scroll-to-mount before opening.
- Permanently-missing items expand their captured context in place.
