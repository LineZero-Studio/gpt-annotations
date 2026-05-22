# Repo Workspace

## Sequence

- Epic: 01-foundation
- Order: 1
- Depends on: none

## Goal

Create the pnpm monorepo foundation for the extension, API, shared contract package, and human-editable DX files.

## Scope

- Create root workspace files (`package.json`, `pnpm-workspace.yaml`, `.gitignore`, `README.md`).
- Add `apps/extension`, `apps/api`, `packages/api-contract`, and `human` directories.
- Add shared TypeScript base config.
- Add root scripts for dev, build, lint, typecheck, unit tests, and E2E tests.

## Acceptance Criteria

- `pnpm install` succeeds.
- Workspace packages are discoverable by pnpm.
- Root scripts exist, even if some delegate to placeholder package scripts initially.
- No application behavior is implemented before the workspace can build/typecheck in a minimal state.
