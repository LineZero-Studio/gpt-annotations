import { z } from "zod";
import { limits } from "./limits";

// ---------- Primitive shapes ----------

export const publicSlugSchema = z
  .string()
  .regex(
    new RegExp(
      `^${limits.publicSlugPrefix}[A-Za-z0-9_-]{${limits.publicSlugMinTokenChars},${limits.publicSlugMaxTokenChars}}$`,
    ),
    `must be ${limits.publicSlugPrefix}<token>`,
  );

export const anchorSourceSchema = z.enum(["markdown", "plain"]);

export const anchorSpanSchema = z.object({
  offsetStart: z.number().int().nonnegative(),
  offsetEnd: z.number().int().nonnegative(),
  text: z.string().max(limits.clickedSpanTextMaxChars),
  source: anchorSourceSchema,
}).refine((s) => s.offsetEnd >= s.offsetStart, {
  message: "offsetEnd must be >= offsetStart",
  path: ["offsetEnd"],
});

export type AnchorSpan = z.infer<typeof anchorSpanSchema>;
export type AnchorSource = z.infer<typeof anchorSourceSchema>;

export const pinPlacementSchema = z.object({
  dx: z.number().min(-limits.pinOffsetMaxAbs).max(limits.pinOffsetMaxAbs),
  dy: z.number().min(-limits.pinOffsetMaxAbs).max(limits.pinOffsetMaxAbs),
});

// ---------- Annotation ----------

export const annotationDTOSchema = z.object({
  messageId: z.string().min(1).max(limits.messageIdMaxChars),
  span: anchorSpanSchema,
  capturedParentMessageText: z
    .string()
    .max(limits.parentMessageSnapshotMaxChars),
  capturedPrecedingUserMessageText: z
    .string()
    .max(limits.precedingUserMessageSnapshotMaxChars)
    .nullable(),
  compressionText: z.string().min(1).max(limits.compressionTextMaxChars),
  model: z.string().min(1).max(limits.modelIdentifierMaxChars),
  promptVersion: z.string().min(1).max(limits.promptVersionMaxChars),
  generatedAt: z.string().datetime(),
  pinPlacementOverride: pinPlacementSchema.nullable().optional(),
});

export type AnnotationDTO = z.infer<typeof annotationDTOSchema>;

// ---------- Session metadata ----------

export const sessionMetadataDTOSchema = z.object({
  chatgptConversationId: z.string().min(1),
  chatgptConversationUrl: z
    .string()
    .url()
    .max(limits.chatgptConversationUrlMaxChars),
  pageTitle: z.string().max(limits.pageTitleMaxChars),
  viewportWidth: z.number().int().positive(),
  viewportHeight: z.number().int().positive(),
  devicePixelRatio: z.number().positive(),
  extensionVersion: z.string().max(limits.extensionVersionMaxChars),
  capturedAt: z.string().datetime(),
  browserInfo: z.string().max(limits.browserInfoMaxChars).optional(),
  osInfo: z.string().max(limits.osInfoMaxChars).optional(),
});

export type SessionMetadataDTO = z.infer<typeof sessionMetadataDTOSchema>;

// ---------- Snapshot ----------

export const sessionSnapshotDTOSchema = z.object({
  metadata: sessionMetadataDTOSchema,
  annotations: z
    .array(annotationDTOSchema)
    .min(1)
    .max(limits.maxAnnotationsPerSession),
});

export type SessionSnapshotDTO = z.infer<typeof sessionSnapshotDTOSchema>;

// ---------- Request / response ----------

export const publishRequestDTOSchema = z.object({
  snapshot: sessionSnapshotDTOSchema,
});

export type PublishRequestDTO = z.infer<typeof publishRequestDTOSchema>;

export const forkRequestDTOSchema = z.object({
  snapshot: sessionSnapshotDTOSchema,
});

export type ForkRequestDTO = z.infer<typeof forkRequestDTOSchema>;

export const loadResponseDTOSchema = z.object({
  publicSlug: publicSlugSchema,
  snapshot: sessionSnapshotDTOSchema,
  canonSessionId: publicSlugSchema.nullable(),
  createdAt: z.string().datetime(),
});

export type LoadResponseDTO = z.infer<typeof loadResponseDTOSchema>;

export const publishResponseDTOSchema = z.object({
  publicSlug: publicSlugSchema,
  snapshot: sessionSnapshotDTOSchema,
  canonSessionId: publicSlugSchema.nullable(),
  createdAt: z.string().datetime(),
});

export type PublishResponseDTO = z.infer<typeof publishResponseDTOSchema>;

export const forkResponseDTOSchema = publishResponseDTOSchema;
export type ForkResponseDTO = z.infer<typeof forkResponseDTOSchema>;

export const healthResponseDTOSchema = z.object({
  status: z.literal("ok"),
});

export type HealthResponseDTO = z.infer<typeof healthResponseDTOSchema>;
