# Test Infrastructure

## Sequence

- Epic: 01-foundation
- Order: 4
- Depends on: Repo Workspace

## Goal

Establish Vitest unit testing across all packages and Playwright + WXT E2E testing for the extension.

## Scope

- Vitest configuration in `apps/extension`, `apps/api`, and `packages/api-contract`.
- Playwright configuration in `apps/extension/e2e`.
- WXT build target for unpacked-extension Playwright runs.
- Root `pnpm test` and `pnpm test:e2e` scripts that fan out to each package.
- A trivial example test per package that proves the infrastructure runs end-to-end.

## Acceptance Criteria

- `pnpm test` runs and passes from a clean clone.
- `pnpm test:e2e` runs a placeholder Playwright spec against the built extension.
- Failing tests fail the CI script with a non-zero exit code.
