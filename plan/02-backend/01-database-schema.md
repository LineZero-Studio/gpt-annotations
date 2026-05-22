# Database Schema

## Sequence

- Epic: 02-backend
- Order: 1
- Depends on: Repo Workspace

## Goal

Create the Drizzle schema and Neon migration for `revision_roots` and `session_versions`.

## Scope

- `revision_roots`: `id`, `latest_session_version_id`, `created_at`, `updated_at`.
- `session_versions`: `id`, `revision_root_id`, `parent_session_version_id`, `public_slug`, `chatgpt_conversation_id`, `chatgpt_conversation_url`, `page_title`, `metadata_json`, `annotations_json`, `created_at`.
- Drizzle config and the first migration file.
- A `pnpm db:migrate` script wired to Neon.
- Public-slug column uses a unique index.

## Acceptance Criteria

- Migration runs cleanly against a fresh Neon database.
- Unique constraint on `public_slug` is enforced.
- `annotations_json` accepts the `SessionSnapshotDTO.annotations` shape from `api-contract`.
- No user accounts or session-text columns leak in — only the documented columns.
