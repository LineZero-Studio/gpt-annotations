import { describe, expect, it } from "vitest";
import {
  APIConnectionError,
  APIError,
  AuthenticationError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import { classifyAnthropicError } from "./error-classification";

describe("classifyAnthropicError", () => {
  it("maps AuthenticationError → missing-key", () => {
    const err = new AuthenticationError(
      401,
      { type: "authentication_error", message: "bad key" },
      "bad key",
      new Headers(),
    );
    expect(classifyAnthropicError(err).classification).toBe("missing-key");
  });

  it("maps RateLimitError → rate-limited with retry-after when header is present", () => {
    const headers = new Headers({ "retry-after": "5" });
    const err = new RateLimitError(
      429,
      { type: "rate_limit_error", message: "slow down" },
      "slow down",
      headers,
    );
    const result = classifyAnthropicError(err);
    expect(result.classification).toBe("rate-limited");
    expect(result.retryAfterMs).toBe(5000);
  });

  it("maps 529 overloaded → rate-limited with default backoff", () => {
    const err = new APIError(
      529,
      { type: "overloaded_error", message: "overloaded" },
      "overloaded",
      new Headers(),
    );
    const result = classifyAnthropicError(err);
    expect(result.classification).toBe("rate-limited");
    expect(result.retryAfterMs).toBe(2000);
  });

  it("maps billing_error type → quota", () => {
    const err = new APIError(
      403,
      { type: "billing_error", message: "out of credit" },
      "out of credit",
      new Headers(),
    );
    expect(classifyAnthropicError(err).classification).toBe("quota");
  });

  it("maps APIConnectionError → network", () => {
    const err = new APIConnectionError({ message: "ENOTFOUND api.anthropic.com" });
    expect(classifyAnthropicError(err).classification).toBe("network");
  });

  it("maps fetch-flavored TypeError → network", () => {
    const err = new TypeError("fetch failed");
    expect(classifyAnthropicError(err).classification).toBe("network");
  });

  it("falls through to other for unrecognized errors", () => {
    expect(classifyAnthropicError(new Error("???")).classification).toBe("other");
  });
});
