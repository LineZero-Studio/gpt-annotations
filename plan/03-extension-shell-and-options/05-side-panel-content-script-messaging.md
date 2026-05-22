# Side Panel to Content Script Messaging

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 5
- Depends on: Side Panel Shell, Shadow DOM Overlay Root

## Goal

Establish a long-lived port between the side panel and the content script for session-state synchronization.

## Scope

- Side panel opens a `chrome.runtime.connect` Port to the content script on the active tab.
- The content script accepts and tracks the port per tab.
- Message vocabulary: `active-conversation-changed`, `annotations-changed`, `sidebar-selection-request`, `anchor-matching-result`.
- Reconnect logic when the content script reloads (e.g., SPA route change re-init).

## Acceptance Criteria

- Sending an `active-conversation-changed` event from the content script updates the side-panel view.
- Sending a `sidebar-selection-request` from the side panel reaches the content script.
- Tab switches disconnect and reconnect the port cleanly.
