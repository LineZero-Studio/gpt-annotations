# Adapter Health Check

## Sequence

- Epic: 04-chatgpt-dom-adapter
- Order: 3
- Depends on: ChatGPT DOM Adapter Module

## Goal

Detect at content-script startup whether the adapter can still recognize the live ChatGPT DOM, and surface a non-blocking warning to the user if not.

## Scope

- An `adapterHealthCheck()` function that probes each documented anchor point.
- Run on content-script load and re-run on conversation switch.
- On failure, send a `health-check-failed` message to the side panel.
- Side panel renders a non-blocking banner: "Extension may need an update — ChatGPT layout changed."

## Acceptance Criteria

- Mocking a broken adapter triggers the side-panel banner.
- A healthy adapter does not produce false positives.
- Banner can be dismissed and is re-shown on the next failed check (no permanent suppression).
