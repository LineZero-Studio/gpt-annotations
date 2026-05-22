import type { SessionSnapshotDTO } from "@chatgpt-compress/api-contract";
import type {
  LoadedRecord,
  PublishInput,
  PublishedRecord,
  Repository,
  SlugGenerator,
} from "./types";

interface VersionRow {
  id: string;
  revisionRootId: string;
  parentSessionVersionId: string | null;
  publicSlug: string;
  snapshot: SessionSnapshotDTO;
  createdAt: string;
}

interface RevisionRootRow {
  id: string;
  latestSessionVersionId: string;
}

/**
 * Fully in-memory implementation used for unit tests. Stores versions
 * indexed by slug and id; revision roots indexed by id. Slug generation
 * comes from the injected SlugGenerator so tests can be deterministic.
 */
export function createInMemoryRepository(
  slugGenerator: SlugGenerator,
  options: { now?: () => Date } = {},
): Repository {
  const versionsBySlug = new Map<string, VersionRow>();
  const versionsById = new Map<string, VersionRow>();
  const revisionRoots = new Map<string, RevisionRootRow>();
  const now = options.now ?? (() => new Date());
  let idCounter = 0;
  const nextId = () => `v${++idCounter}`;
  const nextRootId = () => `r${++idCounter}`;

  function insertVersion(row: VersionRow): void {
    versionsBySlug.set(row.publicSlug, row);
    versionsById.set(row.id, row);
  }

  function canonForVersion(version: VersionRow): string | null {
    const root = revisionRoots.get(version.revisionRootId);
    if (!root) return null;
    if (root.latestSessionVersionId === version.id) return null;
    const latest = versionsById.get(root.latestSessionVersionId);
    return latest ? latest.publicSlug : null;
  }

  return {
    async publishNew(input: PublishInput): Promise<PublishedRecord> {
      const rootId = nextRootId();
      const versionId = nextId();
      const slug = slugGenerator.next();
      const row: VersionRow = {
        id: versionId,
        revisionRootId: rootId,
        parentSessionVersionId: null,
        publicSlug: slug,
        snapshot: input.snapshot,
        createdAt: now().toISOString(),
      };
      insertVersion(row);
      revisionRoots.set(rootId, {
        id: rootId,
        latestSessionVersionId: versionId,
      });
      return {
        publicSlug: row.publicSlug,
        snapshot: row.snapshot,
        canonSessionId: null,
        createdAt: row.createdAt,
      };
    },

    async load(publicSlug: string): Promise<LoadedRecord | null> {
      const row = versionsBySlug.get(publicSlug);
      if (!row) return null;
      return {
        publicSlug: row.publicSlug,
        snapshot: row.snapshot,
        canonSessionId: canonForVersion(row),
        createdAt: row.createdAt,
      };
    },

    async fork(
      parentSlug: string,
      input: PublishInput,
    ): Promise<PublishedRecord | null> {
      const parent = versionsBySlug.get(parentSlug);
      if (!parent) return null;
      const versionId = nextId();
      const slug = slugGenerator.next();
      const row: VersionRow = {
        id: versionId,
        revisionRootId: parent.revisionRootId,
        parentSessionVersionId: parent.id,
        publicSlug: slug,
        snapshot: input.snapshot,
        createdAt: now().toISOString(),
      };
      insertVersion(row);
      const root = revisionRoots.get(parent.revisionRootId);
      if (root) root.latestSessionVersionId = versionId;
      return {
        publicSlug: row.publicSlug,
        snapshot: row.snapshot,
        canonSessionId: null,
        createdAt: row.createdAt,
      };
    },
  };
}
