# ChatGPT DOM Extractor Spike — Report

Tracks the spike defined in `plan/04-chatgpt-dom-adapter/01-extractor-spike.md`. The spike validated, on the live `chatgpt.com` DOM, the extractor functions that the future ChatGPT DOM Adapter (story `plan/04-chatgpt-dom-adapter/02-adapter-module.md`) will codify.

## Status

- [x] Harness runs on `chatgpt.com` and `__compress.health()` returns `ok: true` on a fresh conversation.
- [x] Two fixtures captured under `spike/fixtures/`: `short-convo.json`, `code-and-tables.json`. A third "long virtualized" fixture is deferred to the virtualization story in epic 06; it is not required to lock the extractor design.
- [x] Subregion granularity decision recorded (see below).
- [x] Selector assumptions in `spike/src/selectors.ts` confirmed or patched.
- [x] Anchor strategy decided (hybrid; see below).

## Selectors Confirmed or Patched

| Assumption | Initial value | Observed value | Notes |
| --- | --- | --- | --- |
| Message container | `[data-message-id]` | `[data-message-id]` | Confirmed unchanged. Every assistant and user message carries the attribute. |
| Message role attr | `data-message-author-role` | `data-message-author-role` | Confirmed. Values seen: `user`, `assistant`. |
| Message id attr | `data-message-id` | `data-message-id` | Confirmed. UUID-shaped values. |
| Conversation URL pattern | `/^\/c\/([0-9a-f-]{8,})/i` | Matches `/c/<uuid>` | Confirmed on live conversations. |
| Conversation turn wrapper | `[data-testid^="conversation-turn-"]` | Not used directly | Wrapper may exist as an ancestor but was not needed to locate messages. The `[data-message-id]` selector finds messages directly. Removed from the extractor's hot path. |
| Scroll container candidates | `main [class*="conversation"]`, `main div[class*='scroll']`, `main` | All wrong | Initial hypothesis matched `div.cm-scroller` (the CodeMirror input box scroller), not the conversation scroller. **Replaced with behavior-based detection**: walk up from a real message container to the nearest ancestor that has `overflow-y: auto\|scroll` and `scrollHeight > clientHeight`. The class names on the live scroller (Tailwind arbitrary-value classes) would not have been guessable. |
| Subregion blocks | `p, li, pre, table, blockquote, h1-6, hr, figure` | Confirmed correct | Matches the assistant-message markdown renderer output. See granularity section below. |

## Big finding: ChatGPT exposes source-markdown offsets

Every assistant-message subelement carries `data-start` and `data-end` attributes corresponding to character offsets in the source markdown:

```html
<p data-start="0" data-end="213">I'll treat this as a product/agent-design question…</p>
<strong data-start="7" data-end="45">…</strong>
<pre data-start="3150" data-end="3539">…</pre>
<table data-start="728" data-end="1367">…</table>
<th data-start="728" data-end="746">…</th>
<td data-start="803" data-end="837">…</td>
<li data-start="383" data-end="454">…</li>
<h2 data-start="325" data-end="367">…</h2>
```

Notable properties:

- Present on every block-level and inline element inside an assistant message that came from the markdown renderer.
- Aligned to source markdown, not rendered plain text — they survive re-renders of the same source.
- Free to read; no TreeWalker/Range work needed.
- Not present inside CodeMirror code-block contents (offset attrs are on the outer `<pre>` only).
- Not present on user messages (those bypass the markdown renderer).

This was unexpected and motivated the hybrid anchor decision below.

## Subregion granularity decision

**Decision: block-level subregions via the `SELECTORS.subregionBlocks` set** (`p, li, pre, table, blockquote, h1-6, hr, figure`).

Tested on live conversations against:

- Paragraphs → highlight just the paragraph (correct).
- List items → per-`<li>` highlight (correct — useful for compressing one bullet at a time).
- Code blocks → whole `<pre>` highlight (correct — the user wants "summarize this code snippet," not one syntax-highlighted token).
- Tables → whole-table highlight (correct — "compress what this table says," not one cell).
- Headings → per-heading highlight (correct).

Rejected alternatives:

- **Sentence-level** — would require sentence segmentation, awkward on lists, code, math, citations. Adds segmentation as a fragility surface for no clear UX win.
- **Character range** — hostile to natural Alt-click (no selection). Maybe worth offering as an additional gesture later, but not the default.

## Anchor strategy decision

**Decision: hybrid.** Use ChatGPT's `data-start`/`data-end` source-markdown offsets when present on the clicked subregion; fall back to plain-text offsets computed via Range when not (e.g., user messages, or if ChatGPT removes the attributes in a future release).

Implementation lands in the adapter module story (`plan/04-chatgpt-dom-adapter/02-adapter-module.md`), not the spike. The spike already validated both halves of the hybrid independently: the data-start/data-end attributes are visible in both captured fixtures, and the plain-text offset round-trip works in the harness.

Per-annotation anchor shape (codified in the adapter module):

```ts
type Anchor = {
  messageId: string;
  span: {
    offsetStart: number;
    offsetEnd: number;
    text: string;
    source: "markdown" | "plain"; // which offset space the numbers live in
  };
};
```

Pin matching uses the same `source` discriminator to decide how to resolve the offsets back to a live Range.

## Failure modes observed and fixed

1. **Scroll-container false-positive** — initial selector candidates included `main [class*="conversation"]`, which matched `div.cm-scroller` (the CodeMirror input scroller). Replaced with behavior-based detection that walks up from a real message container to find a scrolling ancestor. The live conversation scroller has Tailwind arbitrary-value classes like `@w-sm/main:[scrollbar-gutter:var(--stage-scroll-gutter)]` which would not have been guessable.

2. **Range-endpoint offset null** — when `range.selectNodeContents(<p>)` is used to capture a clicked subregion, both endpoints reference the `<p>` element, not a text node. The first implementation of `textOffsetWithin` walked text nodes via TreeWalker and never matched the element endpoints, returning `null`. Fixed by replacing the walk with a measuring Range: `range.setStart(container, 0); range.setEnd(node, nodeOffset); return range.toString().length`. Works for both text-node and element-node boundary points.

3. **Empty `<p>` rejection (correct behavior)** — alt-clicks on the input box's empty placeholder `<p>` were initially confusing because the rejection looked like a bug. The placeholder has no `[data-message-id]` ancestor, so `extractContextForClick` correctly returns `null` and the harness logs "alt-click ignored — not inside an assistant message." No code change needed; documented here so the next reader doesn't misdiagnose.

4. **User messages don't use `<p>` markup** — the user-side message renderer wraps content in plain `<div>`s, not paragraphs. Doesn't affect us (we only anchor inside assistant messages), but worth noting so that future debugging doesn't expect symmetric markup between roles.

## Fixtures captured

- `spike/fixtures/short-convo.json` — 6 messages (2 user, 4 assistant), plain text only with citation pills. Captured from a real conversation about click-corpus datasets. Validates the basic extractor on simple assistant content.
- `spike/fixtures/code-and-tables.json` — 7 messages with multiple complex tables (multi-column with `<thead>`/`<tbody>`/`<td>` all carrying `data-start`/`data-end`) and multiple CodeMirror-rendered code blocks. Validates the extractor on rich markdown content.

A third "long virtualized" fixture is deferred to epic 06 (virtualized message handling). The two captured fixtures are sufficient to lock the extractor and anchor design.

## Open questions handed to the adapter module story

The spike does not resolve and explicitly defers:

- **Streaming-in-progress messages**: do `data-start`/`data-end` exist on partially-rendered messages while ChatGPT is still streaming the assistant response? Probably yes (same renderer), but the adapter module needs a test that hits a mid-stream snapshot.
- **Edit-message re-render**: when ChatGPT's "edit message" or regenerate flow rewrites a message, do offsets shift consistently? The current model treats those as full anchor invalidations (message content changed → annotation marked Needs attention). The adapter module story should confirm this is acceptable UX or add a softer recovery path.
- **Closed shadow roots**: not observed in either fixture but worth a manual check during the adapter module work.

## How to re-run the spike

```sh
cd spike
pnpm install
pnpm build
```

Paste `spike/dist/harness.js` into the DevTools console on a chatgpt.com conversation. Useful entry points:

```js
__compress.health()                        // verify selectors still hold
__compress.list()                          // counts
__compress.highlightUnderCursor()          // visual sanity check
__compress.startAltListener()              // capture anchors interactively
__compress.downloadFixture("name")         // archive a new fixture
```

When ChatGPT changes their DOM and the harness stops finding messages, the patch surface is `spike/src/selectors.ts`. The eventual adapter module in the WXT extension will own the same single-file assumption surface for shipped code.
