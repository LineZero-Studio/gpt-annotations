# Fork on Edit

## Sequence

- Epic: 07-sharing-loading
- Order: 5
- Depends on: Extension URL Loader, Fork Session API

## Goal

When the user attempts a persisted change on a loaded shared session, ask for fork confirmation and create a new immutable version on confirm.

## Scope

- Detect fork-triggering changes: save new compression, save regenerated compression, delete annotation.
- Confirmation dialog with copy from `human/copy.ts`.
- On confirm, build a full snapshot from the loaded session with the change applied and POST to `/v1/sessions/:publicSlug/forks`.
- Make the new version the active shared version.

## Acceptance Criteria

- Each documented action triggers the dialog when working on a loaded shared session.
- Confirm produces a new slug and updates the side panel's view of "current version".
- Cancel leaves the loaded session and local draft untouched.
- The original published version remains unchanged.
