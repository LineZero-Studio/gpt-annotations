// Builds synthetic replacements for the captured fixtures.
//
// The repo's adapter tests load these fixtures by name; we replace the
// originals (which contained real personal ChatGPT conversation content)
// with toy networking explanations that preserve the exact HTML shape
// the adapter cares about: data-message-id + data-message-author-role
// containers, assistant <p data-start data-end> paragraphs, a <table>
// with data-start, and <li> items with data-start.
//
// Run via:  node spike/fixtures/_build-synthetic.mjs
// Writes:   spike/fixtures/{short-convo,code-and-tables}.json
// Also copies into apps/extension/src/lib/chatgpt-dom/__fixtures__/

import { writeFileSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const apiContractMirror = join(
  here,
  "..",
  "..",
  "apps",
  "extension",
  "src",
  "lib",
  "chatgpt-dom",
  "__fixtures__",
);

// ---------------------------------------------------------------------------
// Helpers — render a ChatGPT-shaped message container.
// ---------------------------------------------------------------------------

function userMessage(id, text) {
  return `<div data-message-author-role="user" data-message-id="${id}" dir="auto" class="min-h-8 text-message"><div><div class="user-message-bubble-color"><div class="max-w-full min-w-0 whitespace-pre-wrap">${escape(text)}</div></div></div></div>`;
}

function assistantMessage(id, paragraphs) {
  // `paragraphs` is an array of HTML fragments (with data-start/data-end).
  // Each is wrapped inside the markdown prose container.
  return `<div data-message-author-role="assistant" data-message-id="${id}" dir="auto" data-message-model-slug="gpt-toy" class="min-h-8 text-message"><div><div class="markdown prose dark:prose-invert wrap-break-word w-full dark markdown-new-styling">${paragraphs.join("\n")}</div></div></div>`;
}

function paragraph(start, end, text, opts = {}) {
  const attrs = [`data-start="${start}"`, `data-end="${end}"`];
  if (opts.isLastNode) attrs.push(`data-is-last-node=""`);
  if (opts.isOnlyNode) attrs.push(`data-is-only-node=""`);
  return `<p ${attrs.join(" ")}>${escape(text)}</p>`;
}

function list(items, baseOffset) {
  // Produces an <ol> with <li data-start data-end> children. Offsets are
  // synthetic but unique (so the markdown-anchor lookup can round-trip).
  let offset = baseOffset;
  const rendered = items.map((text) => {
    const start = offset;
    const end = offset + text.length;
    offset = end + 2;
    return `<li data-start="${start}" data-end="${end}">${escape(text)}</li>`;
  });
  const start = baseOffset - 4;
  const end = offset;
  return {
    html: `<ol data-start="${start}" data-end="${end}">${rendered.join("")}</ol>`,
    end,
  };
}

function table(rows, baseOffset) {
  // 2-column table. First row is the header, subsequent rows are data.
  // Each <td>/<th> gets data-start/data-end too — mirrors the real
  // ChatGPT markdown renderer.
  let offset = baseOffset;
  const cell = (tag, text) => {
    const start = offset;
    const end = offset + text.length;
    offset = end + 2;
    return `<${tag} data-start="${start}" data-end="${end}">${escape(text)}</${tag}>`;
  };
  const header = rows[0];
  const headerHtml = `<thead><tr>${header.map((c) => cell("th", c)).join("")}</tr></thead>`;
  const body = rows
    .slice(1)
    .map((row) => `<tr>${row.map((c) => cell("td", c)).join("")}</tr>`)
    .join("");
  const bodyHtml = `<tbody>${body}</tbody>`;
  const start = baseOffset - 4;
  const end = offset;
  return {
    html: `<table data-start="${start}" data-end="${end}">${headerHtml}${bodyHtml}</table>`,
    end,
  };
}

function escape(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function wrap(messages, conversationId) {
  return {
    capturedAt: "2026-01-01T00:00:00.000Z",
    url: `https://chatgpt.com/c/${conversationId}`,
    conversationId,
    scrollContainerSelector: "div",
    messageCount: messages.length,
    html: `<div data-fixture-root="true">${messages.join("")}</div>`,
  };
}

// ---------------------------------------------------------------------------
// short-convo: toy networking Q&A. 3 messages (user, assistant, assistant).
// ---------------------------------------------------------------------------

const shortConvo = wrap(
  [
    userMessage(
      "10000000-0000-4000-8000-000000000001",
      "What is TCP and why does the internet rely on it?",
    ),
    assistantMessage("10000000-0000-4000-8000-000000000002", [
      paragraph(
        0,
        118,
        "TCP is the transport-layer protocol that turns the internet's unreliable packet network into something applications can treat as a stream.",
      ),
      paragraph(
        120,
        220,
        "Each connection has a three-way handshake, sequence numbers, acknowledgements, and retransmission of lost packets.",
      ),
      paragraph(
        222,
        320,
        "On top of that it adds flow control so a fast sender does not overwhelm a slow receiver.",
      ),
    ]),
    assistantMessage("10000000-0000-4000-8000-000000000003", [
      paragraph(
        0,
        90,
        "If you do not need ordered delivery you can use UDP, which trades reliability for lower latency.",
        { isLastNode: true, isOnlyNode: true },
      ),
    ]),
  ],
  "00000000-0000-4000-8000-100000000000",
);

writeFileSync(
  join(here, "short-convo.json"),
  JSON.stringify(shortConvo, null, 2) + "\n",
);
copyFileSync(
  join(here, "short-convo.json"),
  join(apiContractMirror, "short-convo.json"),
);

// ---------------------------------------------------------------------------
// code-and-tables: same toy topic, but the assistant response includes a
// <table> and an <ol> with <li> items so the adapter tests for
// table-as-subregion and per-li subregion fire.
// ---------------------------------------------------------------------------

const tableBlock = table(
  [
    ["Protocol", "Use case"],
    ["TCP", "Web pages, file transfers, anywhere lost data is unacceptable"],
    ["UDP", "Voice and video calls, online games, where latency matters more"],
    ["QUIC", "Modern web; built on UDP but adds reliability and encryption"],
  ],
  200,
);

const listBlock = list(
  [
    "Reliable, ordered byte stream",
    "Connection setup with a three-way handshake",
    "Flow control and congestion control",
    "Higher overhead than UDP",
  ],
  tableBlock.end + 40,
);

const codeAndTables = wrap(
  [
    userMessage(
      "20000000-0000-4000-8000-000000000001",
      "Compare TCP, UDP, and QUIC in a table and list TCP's key properties.",
    ),
    assistantMessage("20000000-0000-4000-8000-000000000002", [
      paragraph(
        0,
        80,
        "Each protocol covers a different point in the latency-versus-reliability tradeoff.",
      ),
      tableBlock.html,
      paragraph(
        tableBlock.end + 2,
        tableBlock.end + 38,
        "Key properties of TCP:",
      ),
      listBlock.html,
      paragraph(
        listBlock.end + 2,
        listBlock.end + 120,
        "Pick TCP when correctness matters more than tail latency, and UDP or QUIC when you can tolerate occasional loss.",
        { isLastNode: true },
      ),
    ]),
  ],
  "00000000-0000-4000-8000-200000000000",
);

writeFileSync(
  join(here, "code-and-tables.json"),
  JSON.stringify(codeAndTables, null, 2) + "\n",
);
copyFileSync(
  join(here, "code-and-tables.json"),
  join(apiContractMirror, "code-and-tables.json"),
);

console.log("wrote:");
console.log("  spike/fixtures/short-convo.json");
console.log("  spike/fixtures/code-and-tables.json");
console.log("  apps/extension/src/lib/chatgpt-dom/__fixtures__/short-convo.json");
console.log("  apps/extension/src/lib/chatgpt-dom/__fixtures__/code-and-tables.json");
