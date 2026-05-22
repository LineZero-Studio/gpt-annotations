# Human-editable DX Defaults

## Sequence

- Epic: 01-foundation
- Order: 2
- Depends on: Repo Workspace

## Goal

Create the `/human` folder with editable copy, layout defaults, theme variables, and the compression prompt + version.

## Scope

- `human/copy.ts` with labels, warnings, confirmations, options-page text, share-preview text, LLM error messages.
- `human/ui-defaults.ts` with bubble sizing, pin sizing, animation durations, debounce timings, scroll-to-mount timeout, per-session in-flight cap.
- `human/theme.css` with pin colors, highlight colors, overlay z-index, bubble sizing variables, motion durations.
- `human/compression-prompt.ts` exporting the constant compression system prompt and its version string.
- A small validator run at build or startup that fails fast on invalid values.

## Acceptance Criteria

- All four files exist and are importable from the extension app.
- The validator catches missing required keys.
- Bumping the compression prompt forces a version bump (enforced by the validator or a unit test).
