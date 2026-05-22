# Shadow DOM Overlay Root

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 3
- Depends on: WXT Extension Shell

## Goal

Inject a single Shadow DOM overlay root from the content script and prepare layers for pins, bubbles, and highlight shapes.

## Scope

- Idempotent injection on content-script load.
- A `<style>` tag inside the shadow root pulling overlay-only CSS variables from `human/theme.css`.
- HTML layer container for pins and bubbles.
- Optional SVG layer container for highlight shapes.
- Radix portal container inside the shadow root.

## Acceptance Criteria

- Overlay injects once per page, regardless of reload-of-content-script timing.
- Page CSS does not bleed into overlay content (test by injecting on a page with aggressive global selectors).
- A trivial pin element placed in the HTML layer renders at a known viewport coordinate.
