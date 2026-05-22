import { eq } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "../db/schema";
import type {
  LoadedRecord,
  PublishInput,
  PublishedRecord,
  Repository,
  SlugGenerator,
} from "./types";

export type Db = NeonHttpDatabase<typeof schema>;

/**
 * Production repository backed by Drizzle + Neon. Each operation runs in
 * a single round-trip where possible. The two-step latest-pointer update
 * (insert version, then update revision_roots.latest_session_version_id)
 * is acceptable here because publishes are single-author per session;
 * concurrent fork-of-same-parent operations are rare and the last-writer-
 * wins resolution is fine for the MVP.
 */
export function createDrizzleRepository(
  db: Db,
  slugGenerator: SlugGenerator,
): Repository {
  return {
    async publishNew({ snapshot }): Promise<PublishedRecord> {
      const [root] = await db
        .insert(schema.revisionRoots)
        .values({})
        .returning();
      if (!root) throw new Error("failed to create revision root");

      const publicSlug = slugGenerator.next();
      const [version] = await db
        .insert(schema.sessionVersions)
        .values({
          revisionRootId: root.id,
          parentSessionVersionId: null,
          publicSlug,
          chatgptConversationId: snapshot.metadata.chatgptConversationId,
          chatgptConversationUrl: snapshot.metadata.chatgptConversationUrl,
          pageTitle: snapshot.metadata.pageTitle,
          metadataJson: snapshot.metadata,
          annotationsJson: snapshot.annotations,
        })
        .returning();
      if (!version) throw new Error("failed to insert session version");

      await db
        .update(schema.revisionRoots)
        .set({ latestSessionVersionId: version.id, updatedAt: new Date() })
        .where(eq(schema.revisionRoots.id, root.id));

      return {
        publicSlug,
        snapshot,
        canonSessionId: null,
        createdAt: version.createdAt.toISOString(),
      };
    },

    async load(publicSlug): Promise<LoadedRecord | null> {
      const rows = await db
        .select()
        .from(schema.sessionVersions)
        .where(eq(schema.sessionVersions.publicSlug, publicSlug))
        .limit(1);
      const version = rows[0];
      if (!version) return null;

      const [root] = await db
        .select()
        .from(schema.revisionRoots)
        .where(eq(schema.revisionRoots.id, version.revisionRootId))
        .limit(1);

      let canonSessionId: string | null = null;
      if (root && root.latestSessionVersionId && root.latestSessionVersionId !== version.id) {
        const latestRows = await db
          .select({ publicSlug: schema.sessionVersions.publicSlug })
          .from(schema.sessionVersions)
          .where(eq(schema.sessionVersions.id, root.latestSessionVersionId))
          .limit(1);
        canonSessionId = latestRows[0]?.publicSlug ?? null;
      }

      const snapshot = {
        metadata: version.metadataJson,
        annotations: version.annotationsJson,
      };

      return {
        publicSlug: version.publicSlug,
        snapshot,
        canonSessionId,
        createdAt: version.createdAt.toISOString(),
      };
    },

    async fork(parentSlug, { snapshot }): Promise<PublishedRecord | null> {
      const parentRows = await db
        .select()
        .from(schema.sessionVersions)
        .where(eq(schema.sessionVersions.publicSlug, parentSlug))
        .limit(1);
      const parent = parentRows[0];
      if (!parent) return null;

      const publicSlug = slugGenerator.next();
      const [version] = await db
        .insert(schema.sessionVersions)
        .values({
          revisionRootId: parent.revisionRootId,
          parentSessionVersionId: parent.id,
          publicSlug,
          chatgptConversationId: snapshot.metadata.chatgptConversationId,
          chatgptConversationUrl: snapshot.metadata.chatgptConversationUrl,
          pageTitle: snapshot.metadata.pageTitle,
          metadataJson: snapshot.metadata,
          annotationsJson: snapshot.annotations,
        })
        .returning();
      if (!version) throw new Error("failed to insert fork session version");

      await db
        .update(schema.revisionRoots)
        .set({ latestSessionVersionId: version.id, updatedAt: new Date() })
        .where(eq(schema.revisionRoots.id, parent.revisionRootId));

      return {
        publicSlug,
        snapshot,
        canonSessionId: null,
        createdAt: version.createdAt.toISOString(),
      };
    },
  };
}
