# Anchor Model and Matching

## Sequence

- Epic: 06-annotation-flow
- Order: 3
- Depends on: ChatGPT DOM Adapter Module

## Goal

Implement message-ID + within-message offset anchors and the matching procedure used on session load.

## Scope

- Anchor shape: `{ messageId, span: { offsetStart, offsetEnd, text } }`.
- Equality check: same `messageId` and overlap above a configured offset threshold.
- Matching procedure: look up live DOM node by message ID; if mounted, compute a Range from the offset span; if unmounted, queue for mount; if absent, mark Needs attention.
- Captured snapshots (parent assistant + preceding user) are stored alongside but are not used for matching.

## Acceptance Criteria

- Round-trip: extract a click anchor, then re-derive the Range from the offset, then verify it covers the same text.
- Overlap-based equality correctly merges near-duplicate clicks.
- Unit tests cover all three matching outcomes (mounted, virtualized, absent).
