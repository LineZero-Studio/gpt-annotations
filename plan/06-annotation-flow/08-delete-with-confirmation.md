# Delete with Confirmation

## Sequence

- Epic: 06-annotation-flow
- Order: 8
- Depends on: Sidebar List and Selection, Bubble and Streamed Text

## Goal

Implement delete from sidebar, from the bubble, and via the Delete key on a focused annotation, all with confirmation.

## Scope

- Delete action on each sidebar item.
- Delete action inside the bubble.
- Delete key while a sidebar item or bubble is focused triggers confirmation.
- Use browser `confirm()` for MVP.
- On a loaded shared session, delete triggers fork confirmation before persisting.
- Removes the pin, removes the annotation from the draft, and renumbers remaining pins by creation order.

## Acceptance Criteria

- All three entry points (sidebar action, bubble action, Delete key) confirm and remove.
- Cancellation in confirm() leaves the annotation untouched.
- Pin numbering remains consistent (creation order) after deletion.
