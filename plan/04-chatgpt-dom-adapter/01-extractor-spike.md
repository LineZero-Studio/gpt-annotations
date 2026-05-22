# ChatGPT DOM Extractor Spike

## Sequence

- Epic: 04-chatgpt-dom-adapter
- Order: 1
- Depends on: none

## Goal

Determine, against the live `chatgpt.com` DOM, the shape of the extractor: how to find assistant messages, message IDs, conversation IDs, and how to capture a click's within-message text span.

## Scope

- Run as a standalone TypeScript module with a tiny DevTools-console harness, not inside the WXT extension.
- Cover several conversation shapes: short conversation, long virtualized conversation, conversation containing code blocks, tables, lists, math, citations.
- Settle the subregion granularity for highlighting (paragraph, list item, sentence, character range, or hybrid).
- Capture HTML fixtures into `apps/extension/src/lib/chatgpt-dom/__fixtures__/` for use by adapter unit tests later.
- Document: the selectors and attribute names found, the failure modes observed, and the chosen granularity.

## Acceptance Criteria

- A short written report under `docs/chatgpt-dom-extractor-spike.md` recording findings.
- At least three HTML fixtures captured from live conversations.
- A working harness function that, given a click target inside `chatgpt.com`, returns the documented anchor payload.
- An explicit decision on subregion granularity, recorded in the report.
