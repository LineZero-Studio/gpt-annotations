# Alt-click to LLM Request

## Sequence

- Epic: 06-annotation-flow
- Order: 2
- Depends on: Alt-key State and Assistant-message Highlight, Service Worker Anthropic Client

## Goal

Wire Alt-click inside an assistant message to the extractor and then to the LLM pipeline, opening an empty bubble that begins streaming.

## Scope

- Capture Alt-click only when `isInsideAssistantMessage` is true; otherwise leave the click for the page.
- Call `extractAnchorForClick` to build the anchor and structured context payload.
- If the anchor matches an existing annotation, open the existing bubble instead of firing a new request.
- Otherwise, open an empty bubble at the click point and send `start-compression` to the SW.
- Stream chunks render into the bubble as they arrive.

## Acceptance Criteria

- Alt-click on a new span opens a bubble that progressively renders text.
- Alt-click on an existing annotated span re-opens its bubble.
- Alt-click on a user message does nothing for the extension and does not interfere with ChatGPT's own click behavior.
