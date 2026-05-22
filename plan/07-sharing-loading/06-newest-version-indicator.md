# Newest-version Indicator

## Sequence

- Epic: 07-sharing-loading
- Order: 6
- Depends on: Load Session API, Extension URL Loader

## Goal

Surface a non-blocking, dismissable indicator in the side panel when the loaded shared session is not the latest version of its revision root.

## Scope

- Read `canon_session_id` from the load response.
- If non-null, render a small indicator with the latest slug and a "Load latest version" action.
- The indicator does not block any other interactions.

## Acceptance Criteria

- Loading the latest version renders no indicator.
- Loading an older version renders the indicator and the action loads the latest slug.
- The indicator is dismissable and reappears the next time an older version is loaded.
