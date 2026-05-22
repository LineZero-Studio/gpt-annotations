# Side Panel Shell

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 2
- Depends on: WXT Extension Shell

## Goal

Build the side panel React shell that detects the active tab's host, renders the empty/not-on-chatgpt state, and holds an annotation list placeholder.

## Scope

- React app entrypoint with routing for: not-on-chatgpt, active-session, and load-shared-session views.
- Active-tab detection that polls or subscribes to tab change events.
- Empty state with copy from `human/copy.ts` when the active tab is not `chatgpt.com`.
- Annotation list placeholder component receiving an empty session by default.

## Acceptance Criteria

- Side panel renders the not-on-chatgpt empty state when opened on any non-chatgpt tab.
- Side panel renders an empty annotation list when opened on a chatgpt tab without an existing draft.
- Switching tabs updates the side-panel view without a manual reload.
