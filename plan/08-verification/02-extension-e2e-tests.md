# Extension E2E Tests

## Sequence

- Epic: 08-verification
- Order: 2
- Depends on: All annotation-flow and sharing-loading stories

## Goal

Cover the documented E2E test targets with Playwright against the built unpacked extension.

## Scope

- Side panel auto-creates a session on a chatgpt.com conversation.
- Side panel shows the not-on-chatgpt empty state on other hosts.
- Alt-hover highlights only assistant-message subregions.
- Alt-click triggers an LLM call (mocked Anthropic endpoint); bubble streams text; annotation saves.
- Alt-click on an existing annotation opens the existing bubble.
- Regenerate replaces the existing compression.
- Delete confirmation behavior.
- Closing the side panel mid-stream still completes and persists the annotation.
- Switching ChatGPT conversations swaps the active session and cancels in-flight streams.
- Local Save and restore prompt.
- Share publishes session and returns slug/link/fallbacks after the captured-context preview is confirmed.
- Load shared session on matching ChatGPT conversation.
- Load shared session in read-only mode when the conversation does not match or is not accessible.
- Fork confirmation and immediate fork save.
- New-version indicator when loading an older session.
- Missing-API-key error state.
- Rate-limit error state (mocked 429).

## Acceptance Criteria

- Each scenario has a Playwright spec.
- Specs run against the built unpacked extension and pass deterministically.
- Anthropic and our backend are mocked at the network layer; no real keys or production endpoints are used.
