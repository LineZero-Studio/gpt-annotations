import type {
  CompressionContextPayload,
  GenerationMetadata,
} from "../messaging/cs-sw";

export type StreamEvent =
  | { type: "chunk"; delta: string }
  | { type: "complete"; text: string; metadata: GenerationMetadata };

export interface StreamCompressionOptions {
  payload: CompressionContextPayload;
  signal: AbortSignal;
}
