# Content Script to Service Worker Keep-Alive Port

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 6
- Depends on: Shadow DOM Overlay Root

## Goal

Establish a long-lived port between the content script and the service worker. This port keeps the worker awake during LLM streams and survives the user closing the side panel.

## Scope

- Content script connects to the SW on load.
- SW tracks the port per tab.
- Message vocabulary: `start-compression`, `cancel-compression`, `chunk`, `complete`, `error`, `inflight-status-query`.
- Reconnect on either side without losing tracked in-flight state (state is in `chrome.storage.local`, keyed by request ID).

## Acceptance Criteria

- A simulated long-running message stream from the SW reaches the content script chunk-by-chunk.
- Closing the side panel does not interrupt the stream (verified by reopening the side panel and seeing the completed result).
- Cancellation from the content script stops further `chunk` events.
