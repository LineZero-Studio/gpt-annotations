# Alt-key State and Assistant-message Highlight

## Sequence

- Epic: 06-annotation-flow
- Order: 1
- Depends on: ChatGPT DOM Adapter Module, Shadow DOM Overlay Root

## Goal

While Alt is held, render a DevTools-like highlight on the assistant-message subregion under the cursor, and only on assistant-message subregions.

## Scope

- Track Alt key state via `keydown`/`keyup` listeners and window-blur fallback.
- On `mousemove` (throttled), call `walkSubregionForHighlight` and render the resulting box in the SVG layer.
- Suppress highlight entirely outside assistant messages.
- Clear highlight when Alt is released.

## Acceptance Criteria

- Holding Alt over a paragraph in an assistant message highlights it within one frame.
- Holding Alt over a user message renders no highlight.
- Releasing Alt clears the highlight immediately.
- Highlight does not impose measurable scroll jank on a long conversation.
