# Agent Plan

## Objective

Build the ChatGPT Compress Chrome Extension from the approved specs in `project.md`, `architecture.md`, and `implementation.md`. This repository was forked from `webapps/qa-extension` and re-specced; the qa-extension product baseline is no longer the target.

## Working Rules

- Treat `project.md`, `architecture.md`, and `implementation.md` as the source of truth.
- Treat `plan/` as the ordered task list to work through.
- Don't introduce features outside the approved specs without surfacing the change for review.
- Don't restore qa-extension-only behaviors (typed comments, layered selector + re-anchor, navigation warnings, multi-host scope, modifier-key configurability) without an explicit spec update.

## Spec Order

1. `project.md` — product spec (approved).
2. `architecture.md` — architecture spec (approved).
3. `implementation.md` — implementation spec (approved).
4. `plan/[epic]/[story].md` — ordered task specs.

## Epic Map

- `01-foundation` — repo workspace, human-editable defaults, shared contract, test infra.
- `02-backend` — DB schema, Hono runtime, publish/load/fork APIs.
- `03-extension-shell-and-options` — WXT entries, side panel, shadow DOM overlay, options page, side-panel ↔ CS port, CS ↔ SW keep-alive port, draft recovery.
- `04-chatgpt-dom-adapter` — extractor spike, adapter module, health check, conversation switch detection.
- `05-llm-pipeline` — Anthropic client, prompt + caching, streaming + cancellation, in-flight recovery, error classification, concurrency.
- `06-annotation-flow` — Alt-key highlight, Alt-click to LLM, anchor matching, bubble, pins, sidebar, regenerate, delete, virtualization.
- `07-sharing-loading` — captured-context preview, share, extension URL loader, conversation-mismatch view, fork-on-edit, newest-version indicator.
- `08-verification` — unit, E2E, manual QA.

## Current Status

- Forked from `webapps/qa-extension`.
- `project.md`, `architecture.md`, `implementation.md` rewritten for the ChatGPT-compress pivot.
- `plan/` epics re-authored to match.
- Next: start at `plan/04-chatgpt-dom-adapter/01-extractor-spike.md` to de-risk the load-bearing ChatGPT DOM assumptions before scaffolding the extension shell.
