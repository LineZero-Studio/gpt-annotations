# Publish Session API

## Sequence

- Epic: 02-backend
- Order: 3
- Depends on: Hono on Vercel API Runtime

## Goal

Implement `POST /v1/sessions` to publish a new immutable session snapshot from a local draft.

## Scope

- Validate the request against the `PublishRequestDTO` schema.
- Create a new `revision_roots` row.
- Create a `session_versions` row with a generated `cmp_`-prefixed high-entropy public slug.
- Return the public slug, the canonical session ID (null because it is the newest), and the persisted snapshot.

## Acceptance Criteria

- Valid payload returns 201 with slug + snapshot.
- Invalid payload returns 400 with Zod error details.
- Slug uniqueness is guaranteed (test by simulating collision via mocked random source).
- `latest_session_version_id` on the new revision root points at the created session version.
