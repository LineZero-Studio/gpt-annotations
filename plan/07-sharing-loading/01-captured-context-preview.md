# Share-time Captured-context Preview

## Sequence

- Epic: 07-sharing-loading
- Order: 1
- Depends on: Sidebar List and Selection

## Goal

Show a clear preview of every captured assistant- and user-message text snapshot that will leave the user's account at share time, and require explicit confirmation.

## Scope

- Modal dialog opens when the user clicks Share on a draft with at least one annotation.
- Lists every annotation and its captured assistant-message snapshot, preceding-user-message snapshot, and compression text.
- Provides a coarse total character count.
- Confirm proceeds to publish; cancel aborts without any network call.

## Acceptance Criteria

- Share never publishes without the user confirming this dialog.
- All captured text shown to the user matches what will be sent to the backend.
- Cancel produces no API call.
