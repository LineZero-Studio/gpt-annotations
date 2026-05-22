import {
  forkResponseDTOSchema,
  loadResponseDTOSchema,
  publishResponseDTOSchema,
  type ForkResponseDTO,
  type LoadResponseDTO,
  type PublishResponseDTO,
  type SessionSnapshotDTO,
} from "@chatgpt-compress/api-contract";
import { readApiBaseUrl } from "../storage/api-config";

/**
 * Tiny typed client for the publish/load/fork endpoints. The backend lives
 * in apps/api; this file is the extension's only wire-format consumer.
 *
 * Errors:
 *   - ApiUnreachableError  : the request never got a response (offline, CORS, etc.)
 *   - ApiNotFoundError     : 404 on load/fork
 *   - ApiPayloadTooLargeError : 413
 *   - ApiRateLimitedError  : 429 (carries retry-after when present)
 *   - ApiValidationError   : 400 with Zod issues from the server
 *   - ApiResponseShapeError: response parsed JSON but didn't match the schema
 *   - ApiServerError       : 5xx
 *   - ApiUnknownError      : everything else
 *
 * The pipeline / UI maps these onto user-facing surfaces.
 */

export interface ApiClient {
  publish(snapshot: SessionSnapshotDTO): Promise<PublishResponseDTO>;
  load(publicSlug: string): Promise<LoadResponseDTO>;
  fork(
    parentSlug: string,
    snapshot: SessionSnapshotDTO,
  ): Promise<ForkResponseDTO>;
}

export interface CreateApiClientOptions {
  readBaseUrl?: () => Promise<string>;
  fetchImpl?: typeof fetch;
}

export function createApiClient(
  options: CreateApiClientOptions = {},
): ApiClient {
  const getBase = options.readBaseUrl ?? readApiBaseUrl;
  const fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);

  async function request<T>(
    path: string,
    init: RequestInit,
    schema: { parse(input: unknown): T },
  ): Promise<T> {
    const base = await getBase();
    const url = `${base}${path}`;
    let response: Response;
    try {
      response = await fetchImpl(url, {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(init.headers ?? {}),
        },
      });
    } catch (cause) {
      throw new ApiUnreachableError(
        `Couldn't reach the share backend at ${url}`,
        cause,
      );
    }
    if (!response.ok) {
      await throwForStatus(response);
    }
    const body = await response.json().catch((cause) => {
      throw new ApiResponseShapeError(
        "Response was not valid JSON",
        cause,
      );
    });
    try {
      return schema.parse(body);
    } catch (cause) {
      throw new ApiResponseShapeError(
        "Response didn't match the expected schema",
        cause,
      );
    }
  }

  return {
    publish: (snapshot) =>
      request(
        "/v1/sessions",
        { method: "POST", body: JSON.stringify({ snapshot }) },
        publishResponseDTOSchema,
      ),
    load: (publicSlug) =>
      request(
        `/v1/sessions/${encodeURIComponent(publicSlug)}`,
        { method: "GET" },
        loadResponseDTOSchema,
      ),
    fork: (parentSlug, snapshot) =>
      request(
        `/v1/sessions/${encodeURIComponent(parentSlug)}/forks`,
        { method: "POST", body: JSON.stringify({ snapshot }) },
        forkResponseDTOSchema,
      ),
  };
}

async function throwForStatus(response: Response): Promise<never> {
  const status = response.status;
  let bodyText = "";
  try {
    bodyText = await response.text();
  } catch {
    // ignore
  }
  let parsedBody: unknown = null;
  try {
    parsedBody = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    // body wasn't JSON; leave parsedBody null
  }
  if (status === 404) {
    throw new ApiNotFoundError("Session not found", parsedBody);
  }
  if (status === 413) {
    throw new ApiPayloadTooLargeError(
      "Snapshot is larger than the backend's per-payload cap",
      parsedBody,
    );
  }
  if (status === 429) {
    const retryAfter = response.headers.get("retry-after");
    const retryAfterSeconds =
      retryAfter != null ? Number.parseInt(retryAfter, 10) : NaN;
    const error = new ApiRateLimitedError(
      "Share backend rate-limited the request",
      parsedBody,
    );
    if (Number.isFinite(retryAfterSeconds)) {
      error.retryAfterMs = Math.max(1000, retryAfterSeconds * 1000);
    }
    throw error;
  }
  if (status === 400) {
    throw new ApiValidationError(
      "Share backend rejected the request as invalid",
      parsedBody,
    );
  }
  if (status >= 500) {
    throw new ApiServerError(
      `Share backend returned ${status}`,
      parsedBody,
    );
  }
  throw new ApiUnknownError(`Share backend returned ${status}`, parsedBody);
}

export class ApiError extends Error {
  readonly body: unknown;
  constructor(message: string, body: unknown) {
    super(message);
    this.name = new.target.name;
    this.body = body;
  }
}

export class ApiUnreachableError extends ApiError {
  override readonly cause: unknown;
  constructor(message: string, cause: unknown) {
    super(message, null);
    this.cause = cause;
  }
}

export class ApiNotFoundError extends ApiError {}
export class ApiPayloadTooLargeError extends ApiError {}
export class ApiRateLimitedError extends ApiError {
  retryAfterMs?: number;
}
export class ApiValidationError extends ApiError {}
export class ApiResponseShapeError extends ApiError {
  override readonly cause: unknown;
  constructor(message: string, cause: unknown) {
    super(message, null);
    this.cause = cause;
  }
}
export class ApiServerError extends ApiError {}
export class ApiUnknownError extends ApiError {}
