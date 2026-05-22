# Load Session API

## Sequence

- Epic: 02-backend
- Order: 4
- Depends on: Publish Session API

## Goal

Implement `GET /v1/sessions/:publicSlug` to load a published session and compute `canon_session_id`.

## Scope

- Look up the session version by `public_slug`.
- Look up its revision root and the current latest session version.
- Return the snapshot plus `canon_session_id` (null if the loaded version is latest, else the latest's public slug).
- Return 404 for unknown slugs.

## Acceptance Criteria

- Latest version returns `canon_session_id: null`.
- An older version returns `canon_session_id` equal to the latest version's public slug.
- Unknown slug returns 404.
- Response shape matches the `LoadResponseDTO` schema.
