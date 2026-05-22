# Fork Session API

## Sequence

- Epic: 02-backend
- Order: 5
- Depends on: Load Session API

## Goal

Implement `POST /v1/sessions/:publicSlug/forks` to publish a new immutable snapshot fork from an existing session.

## Scope

- Validate the request against the `ForkRequestDTO` schema.
- Verify the parent session version exists.
- Create a new `session_versions` row in the parent's revision root, with `parent_session_version_id` set.
- Update the revision root's `latest_session_version_id` to the new version.
- Return the new slug + snapshot.

## Acceptance Criteria

- Valid fork returns 201 with the new slug + snapshot.
- Forking from an unknown parent returns 404.
- After a fork, `GET` on the parent slug returns `canon_session_id` equal to the new slug.
- Fork belongs to the same revision root as the parent.
