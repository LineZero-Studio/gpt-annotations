import { sql } from "drizzle-orm";
import {
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  AnnotationDTO,
  SessionMetadataDTO,
} from "@chatgpt-compress/api-contract";

export const revisionRoots = pgTable("revision_roots", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  latestSessionVersionId: uuid("latest_session_version_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessionVersions = pgTable(
  "session_versions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    revisionRootId: uuid("revision_root_id")
      .notNull()
      .references(() => revisionRoots.id, { onDelete: "cascade" }),
    parentSessionVersionId: uuid("parent_session_version_id"),
    publicSlug: text("public_slug").notNull(),
    chatgptConversationId: text("chatgpt_conversation_id").notNull(),
    chatgptConversationUrl: text("chatgpt_conversation_url").notNull(),
    pageTitle: text("page_title").notNull(),
    metadataJson: jsonb("metadata_json")
      .notNull()
      .$type<SessionMetadataDTO>(),
    annotationsJson: jsonb("annotations_json")
      .notNull()
      .$type<AnnotationDTO[]>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    publicSlugIdx: uniqueIndex("session_versions_public_slug_idx").on(
      t.publicSlug,
    ),
  }),
);

export type RevisionRoot = typeof revisionRoots.$inferSelect;
export type SessionVersion = typeof sessionVersions.$inferSelect;
export type NewRevisionRoot = typeof revisionRoots.$inferInsert;
export type NewSessionVersion = typeof sessionVersions.$inferInsert;
