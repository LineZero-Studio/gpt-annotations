# Hono on Vercel API Runtime

## Sequence

- Epic: 02-backend
- Order: 2
- Depends on: Database Schema, API Contract Package

## Goal

Stand up the Hono application on Vercel Node serverless runtime with shared middleware.

## Scope

- Hono app entrypoint configured for Vercel.
- `GET /v1/health` returning `{ status: "ok" }`.
- Zod request validation middleware sourced from `packages/api-contract`.
- CORS configured for the extension origin (using the development fixed extension key) and for local dev origins.
- In-memory rate limiting (documented as non-production).
- Per-snapshot body-size cap enforced at the edge.

## Acceptance Criteria

- `pnpm dev:api` boots locally.
- Health endpoint returns 200 with the expected payload.
- A POST exceeding the body-size cap returns 413.
- CORS preflight from the extension origin succeeds.
