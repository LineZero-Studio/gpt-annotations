CREATE TABLE "revision_roots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"latest_session_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"revision_root_id" uuid NOT NULL,
	"parent_session_version_id" uuid,
	"public_slug" text NOT NULL,
	"chatgpt_conversation_id" text NOT NULL,
	"chatgpt_conversation_url" text NOT NULL,
	"page_title" text NOT NULL,
	"metadata_json" jsonb NOT NULL,
	"annotations_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_versions" ADD CONSTRAINT "session_versions_revision_root_id_revision_roots_id_fk" FOREIGN KEY ("revision_root_id") REFERENCES "public"."revision_roots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "session_versions_public_slug_idx" ON "session_versions" USING btree ("public_slug");