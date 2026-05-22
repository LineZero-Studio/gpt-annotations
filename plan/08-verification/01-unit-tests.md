# Unit Tests

## Sequence

- Epic: 08-verification
- Order: 1
- Depends on: API Contract Package, ChatGPT DOM Adapter Module, Anchor Model and Matching

## Goal

Cover the documented unit test targets with Vitest.

## Scope

- API contract validation (happy + boundary + invalid).
- ChatGPT DOM adapter against captured HTML fixtures.
- Anchor offset round-trip.
- Page-position sorting and pin renumbering.
- Session lifecycle reducers/helpers (including auto-detection of conversation ID).
- Fork snapshot creation helpers.
- LLM error classification helpers.
- API route handlers where practical.

## Acceptance Criteria

- All listed targets have at least one test apiece.
- A failed test fails CI.
- Coverage is measured but not gated in the MVP.
