# Conversation-mismatch Read-only View

## Sequence

- Epic: 07-sharing-loading
- Order: 4
- Depends on: Extension URL Loader

## Goal

Render shared sessions in a read-only mode when the recipient is not on the matching ChatGPT conversation or cannot access the live messages.

## Scope

- Detect mismatch from the current URL or from missing live message containers for the snapshot's message IDs.
- Render annotations inline with captured message text snapshots in the side panel.
- No pins placed on the live page in mismatch mode.
- Offer a deep link to the snapshot's `chatgpt_conversation_url` even though it may not be reachable by the recipient.

## Acceptance Criteria

- Loading a shared session on the matching live conversation renders pins.
- Loading on a different conversation renders read-only with captured text inline.
- Loading on a non-`chatgpt.com` host renders the read-only view and the deep-link affordance.
