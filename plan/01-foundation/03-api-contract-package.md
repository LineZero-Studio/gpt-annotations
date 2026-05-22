# API Contract Package

## Sequence

- Epic: 01-foundation
- Order: 3
- Depends on: Repo Workspace

## Goal

Set up `packages/api-contract` as the shared source of truth for REST DTO Zod schemas and inferred TypeScript types.

## Scope

- Package skeleton with build, lint, typecheck, and test scripts.
- Zod schemas and inferred types for: `AnnotationDTO`, `SessionMetadataDTO`, `SessionSnapshotDTO`, `PublishRequestDTO`, `ForkRequestDTO`, `LoadResponseDTO`.
- Shared validation-limit constants (max annotations, snapshot text bounds, slug shape).
- A clean `index.ts` exporting only what the extension and API need.

## Acceptance Criteria

- Schemas validate happy-path payloads.
- Schemas reject payloads that violate documented limits.
- Package builds and is consumable from both `apps/extension` and `apps/api`.
- No database models, extension state types, or Anthropic shapes leak into the package.
