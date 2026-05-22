import { describe, expect, it } from "vitest";
import { createApp } from "./app";

function makeApp(overrides: Partial<Parameters<typeof createApp>[0]> = {}) {
  return createApp({
    allowedOrigins: ["http://localhost:3000"],
    bodyCapBytes: 4 * 1024 * 1024,
    rateLimitPerMinute: 60,
    ...overrides,
  });
}

describe("GET /v1/health", () => {
  it("returns ok", async () => {
    const app = makeApp();
    const res = await app.request("/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});

describe("CORS", () => {
  it("allows configured origin", async () => {
    const app = makeApp({ allowedOrigins: ["https://example.test"] });
    const res = await app.request("/v1/health", {
      headers: { origin: "https://example.test" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://example.test",
    );
  });

  it("allows any chrome-extension:// origin", async () => {
    const app = makeApp();
    const res = await app.request("/v1/health", {
      headers: { origin: "chrome-extension://abcdef" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "chrome-extension://abcdef",
    );
  });

  it("rejects unknown origin", async () => {
    const app = makeApp({ allowedOrigins: ["https://example.test"] });
    const res = await app.request("/v1/health", {
      headers: { origin: "https://attacker.test" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("body-size cap", () => {
  it("returns 413 when Content-Length exceeds the cap", async () => {
    const app = makeApp({ bodyCapBytes: 100 });
    const res = await app.request("/v1/sessions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": "10000",
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(413);
  });
});

describe("rate limiting", () => {
  it("returns 429 after the configured per-minute cap", async () => {
    const app = makeApp({ rateLimitPerMinute: 2 });
    const headers = { "x-forwarded-for": "10.0.0.1" };
    expect((await app.request("/v1/health", { headers })).status).toBe(200);
    expect((await app.request("/v1/health", { headers })).status).toBe(200);
    const limited = await app.request("/v1/health", { headers });
    expect(limited.status).toBe(429);
    const body = await limited.json();
    expect(body).toMatchObject({ error: "rate_limited" });
    expect(limited.headers.get("retry-after")).not.toBeNull();
  });

  it("isolates clients by x-forwarded-for", async () => {
    const app = makeApp({ rateLimitPerMinute: 1 });
    expect(
      (await app.request("/v1/health", { headers: { "x-forwarded-for": "10.0.0.1" } })).status,
    ).toBe(200);
    expect(
      (await app.request("/v1/health", { headers: { "x-forwarded-for": "10.0.0.2" } })).status,
    ).toBe(200);
  });
});
