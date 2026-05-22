# Fixtures

Captured snapshots of the ChatGPT messages tree from real conversations, used as input to adapter unit tests in `plan/04-chatgpt-dom-adapter/02-adapter-module.md`.

## Capture

In a `chatgpt.com` tab with the spike harness installed:

```js
__compress.downloadFixture("short-convo")
```

The file lands in your default Downloads folder. Move it into this directory and commit.

## Naming

`<descriptor>.json`. Examples:

- `short-plaintext.json` — a few turns, no code.
- `long-virtualized.json` — 50+ turns so we have an example with off-screen messages.
- `code-and-tables.json` — assistant messages containing fenced code blocks, tables, and lists.

Aim for at least three fixtures covering distinct shapes.

## Shape

Each file contains:

```json
{
  "name": "short-plaintext",
  "capturedAt": "ISO timestamp",
  "url": "https://chatgpt.com/c/…",
  "conversationId": "…",
  "scrollContainerSelector": "…",
  "messageCount": 7,
  "html": "<div data-fixture-root=\"true\">…</div>"
}
```

The `html` field is the entire serialized messages container. Do not edit it by hand — recapture instead.
