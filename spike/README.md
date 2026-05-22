# ChatGPT DOM Extractor Spike

Goal of this spike: validate, on the live `chatgpt.com` DOM, the extractor functions that the future ChatGPT DOM Adapter (story `plan/04-chatgpt-dom-adapter/02-adapter-module.md`) will codify.

This directory is intentionally outside `apps/extension`. It is a throwaway harness, not a shippable artifact. When the spike settles, the functions in `src/extractor.ts` move into the WXT extension as the adapter module.

## What you get

- `src/extractor.ts` — the candidate adapter API: `getConversationIdFromUrl`, `findAllAssistantMessageContainers`, `getMessageIdFromContainer`, `getMessageRoleFromContainer`, `getMessagePlainText`, `findMessageContainerByMessageId`, `findPrecedingUserMessageContainer`, `extractContextForClick`, `isInsideAssistantMessage`, `walkSubregionForHighlight`, `adapterHealthCheck`, plus the offset round-trip helpers.
- `src/selectors.ts` — every assumption about ChatGPT's DOM lives in one file. Patch here when ChatGPT changes.
- `src/fixture-capture.ts` — capture and copy the current conversation's messages tree to clipboard for archiving under `fixtures/`.
- `src/harness.ts` — installs `window.__compress` with interactive functions for the DevTools console.

## Run it

Prereqs: Node 20+, `pnpm` (or `npm`).

```sh
cd spike
pnpm install
pnpm build      # produces dist/harness.js
```

Then in Chrome:

1. Open a `chatgpt.com` conversation.
2. Open DevTools → Console.
3. Paste the contents of `dist/harness.js` into the console.
4. Try the functions:

```js
__compress.health()           // probes every assumption, prints a checklist
__compress.list()             // { conversationId, messages, assistant }
__compress.conversationId()
__compress.scrollContainer()
__compress.highlightUnderCursor()   // turn on Alt-hover highlight
__compress.startAltListener()       // Alt-click any element; logs anchor + context
__compress.stopAltListener()
__compress.downloadFixture("short-convo")          // saves current convo as a JSON download
__compress.copyFixtureToClipboard("short-convo")   // alternative; fails from DevTools unless the page is focused
```

When you Alt-click on an assistant message subregion, you should see something like:

```js
anchor: { messageId: "abc-123...", span: { offsetStart: 412, offsetEnd: 587, text: "…" } }
context: { conversationId: "…", clickedSpan: {…}, parentMessage: {…}, precedingUserMessage: {…} }
```

If you Alt-click outside an assistant message, the harness logs `alt-click ignored — not inside an assistant message`.

## Capture fixtures

Capture at least three conversations covering:

- A short conversation (≤ 5 messages, plain text only).
- A long conversation that scrolls and virtualizes (50+ turns).
- A conversation with code blocks, lists, and tables in assistant messages.

For each, run:

```js
__compress.downloadFixture("descriptive-name")
```

This drops `descriptive-name.json` into your default Downloads folder. Move it into `spike/fixtures/` and commit. These become unit-test fixtures for `plan/04-chatgpt-dom-adapter/02-adapter-module.md`.

If you prefer the clipboard, you can use `__compress.copyFixtureToClipboard("name")`, but it requires the document to be focused (the DevTools console does not count as focus, so the clipboard call will throw `NotAllowedError`). Click on the page first if you go that route.

## Findings

The spike has been run on a live conversation and the findings are recorded in `docs/chatgpt-dom-extractor-spike.md`. That document is the source of truth for:

- Which selector hypotheses survived contact with the live DOM and which had to change.
- The subregion granularity decision.
- The hybrid anchor strategy (ChatGPT's `data-start`/`data-end` markdown offsets when present; plain-text Range offsets as fallback).
- Failure modes encountered and fixed during the spike.

Re-run the harness on a fresh ChatGPT conversation any time you suspect ChatGPT shipped a DOM change. If `__compress.health()` no longer returns `ok: true`, patch `src/selectors.ts`, rebuild, and update the report.

## Notes

- The harness uses a fixed Alt as the modifier; configurability is deferred per the implementation spec.
- The highlight overlay is intentionally crude — final visual lives in the WXT extension's Shadow DOM overlay layer.
- The harness does no network calls and stores nothing in `chrome.storage`.
- The harness intercepts and prevents the default click only when an Alt-click lands inside an assistant message. Other clicks are not touched.
