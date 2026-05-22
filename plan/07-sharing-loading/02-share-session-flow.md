# Share Session Flow

## Sequence

- Epic: 07-sharing-loading
- Order: 2
- Depends on: Share-time Captured-context Preview, Publish Session API

## Goal

After the captured-context preview is confirmed, publish the snapshot to the backend and surface the resulting extension URL plus fallbacks.

## Scope

- Validate the draft against `SessionSnapshotDTO` before sending.
- POST to `/v1/sessions`.
- Surface the returned `cmp_`-prefixed slug, the extension URL containing the slug, and copyable fallbacks (session ID, ChatGPT conversation URL).
- After publish, keep the side panel in a local editable draft fork.

## Acceptance Criteria

- Publish round-trips a happy-path payload and renders the share UI.
- Backend validation errors surface clearly without losing the local draft.
- After publish, edits go to a draft fork; the published snapshot is unchanged.
