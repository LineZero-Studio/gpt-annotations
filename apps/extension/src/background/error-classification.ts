import {
  APIConnectionError,
  APIError,
  AuthenticationError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import type { ErrorClassification } from "../messaging/cs-sw";

export interface ClassifiedError {
  classification: ErrorClassification;
  message: string;
  retryAfterMs?: number;
}

/**
 * Map an SDK or network error to one of the five user-facing categories
 * the bubble UI knows how to render. Distinguishes billing_error (quota)
 * from permission_error (other) by inspecting APIError.type (both map to
 * 403 at the HTTP layer). The 529 overloaded case lacks a dedicated
 * exception class in this SDK version, so it's detected via status code.
 */
export function classifyAnthropicError(error: unknown): ClassifiedError {
  if (error instanceof AuthenticationError) {
    return {
      classification: "missing-key",
      message:
        "Anthropic rejected the API key. Open extension options to re-paste it.",
    };
  }

  if (error instanceof RateLimitError) {
    const retryHeader = error.headers?.get("retry-after");
    const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : NaN;
    return {
      classification: "rate-limited",
      message: "Anthropic is rate-limiting requests. Try again in a moment.",
      ...(Number.isFinite(retryAfterSeconds)
        ? { retryAfterMs: Math.max(1000, retryAfterSeconds * 1000) }
        : {}),
    };
  }

  // APIConnectionError extends APIError, so check it before the generic
  // APIError branch — otherwise it'd be misclassified as "other".
  if (error instanceof APIConnectionError) {
    return {
      classification: "network",
      message: "Couldn't reach Anthropic. Check your connection and retry.",
    };
  }

  if (error instanceof APIError) {
    if (error.status === 529 || readErrorType(error) === "overloaded_error") {
      return {
        classification: "rate-limited",
        message: "Anthropic is temporarily overloaded. Retrying with backoff.",
        retryAfterMs: 2_000,
      };
    }
    if (isBillingError(error)) {
      return {
        classification: "quota",
        message:
          "Your Anthropic account is out of credit or has hit a billing limit.",
      };
    }
    return {
      classification: "other",
      message: error.message || `API error ${error.status ?? ""}`.trim(),
    };
  }

  if (isNetworkError(error)) {
    return {
      classification: "network",
      message: "Couldn't reach Anthropic. Check your connection and retry.",
    };
  }

  return {
    classification: "other",
    message:
      error instanceof Error && error.message ? error.message : "Unknown error",
  };
}

function readErrorType(error: APIError): string | undefined {
  // SDK 0.96 exposes `.type` directly when the response body carried one,
  // but the constructor only sets it when the caller passes it explicitly
  // (or via APIError.generate()). Fall back to the response body's
  // error.type when the prop is null/undefined.
  const direct = (error as unknown as { type?: unknown }).type;
  if (typeof direct === "string") return direct;
  const body = (error as unknown as { error?: { type?: unknown } }).error;
  if (body && typeof body.type === "string") return body.type;
  return undefined;
}

function isBillingError(error: APIError): boolean {
  const errorType = readErrorType(error);
  return (
    errorType === "billing_error" || errorType === "credit_exhausted_error"
  );
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof APIConnectionError) return true;
  if (error instanceof TypeError && /fetch/i.test(error.message)) return true;
  if (
    error instanceof Error &&
    /network|fetch failed|ENOTFOUND|ECONNREFUSED/i.test(error.message)
  ) {
    return true;
  }
  return false;
}
