# Conversation Switch Detection

## Sequence

- Epic: 04-chatgpt-dom-adapter
- Order: 4
- Depends on: ChatGPT DOM Adapter Module, Content Script to Service Worker Keep-Alive Port

## Goal

Detect SPA conversation switches inside ChatGPT and notify the side panel so the active session can swap.

## Scope

- Patch or wrap `history.pushState` and `history.replaceState`; listen to `popstate`.
- On each detected change, recompute the conversation ID and compare with the previous one.
- On change, send `active-conversation-changed` to the side panel.
- Cancel any in-flight LLM streams belonging to the previous conversation.

## Acceptance Criteria

- Navigating between two existing ChatGPT conversations updates the active session within one event-loop tick.
- A stream started in conversation A is canceled when the user switches to conversation B mid-stream.
- Navigating to the new-chat root (no conversation ID) puts the side panel into its empty state and disables annotation actions.
