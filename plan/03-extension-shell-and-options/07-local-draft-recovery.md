# Local Draft Recovery

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 7
- Depends on: Side Panel Shell

## Goal

Debounced persistence of in-memory drafts to `chrome.storage.local`, keyed by ChatGPT conversation ID, with auto-restore on side-panel open.

## Scope

- Debounce timing from `human/ui-defaults.ts`.
- Storage layout: one record per conversation ID; capped total record count with LRU eviction.
- On side-panel open for a conversation, hydrate the draft from storage if present.
- Surface a small "draft restored" indicator the first time a restore happens.

## Acceptance Criteria

- Creating and then closing the side panel preserves the draft.
- Reopening on the same conversation loads the prior draft.
- Storage eviction prevents unbounded growth (verified with a cap-of-N test).
