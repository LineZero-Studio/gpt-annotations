import type { SessionSnapshotDTO } from "@chatgpt-compress/api-contract";

/**
 * Minimal data-access surface the route handlers depend on. Real
 * implementation wraps Drizzle (see ./drizzle-repository.ts). Tests pass
 * an in-memory implementation (see ./in-memory-repository.ts).
 */
export interface Repository {
  publishNew(input: PublishInput): Promise<PublishedRecord>;
  load(publicSlug: string): Promise<LoadedRecord | null>;
  fork(parentSlug: string, input: PublishInput): Promise<PublishedRecord | null>;
}

export interface PublishInput {
  snapshot: SessionSnapshotDTO;
}

export interface PublishedRecord {
  publicSlug: string;
  snapshot: SessionSnapshotDTO;
  canonSessionId: string | null;
  createdAt: string;
}

export interface LoadedRecord {
  publicSlug: string;
  snapshot: SessionSnapshotDTO;
  canonSessionId: string | null;
  createdAt: string;
}

export interface SlugGenerator {
  next(): string;
}
