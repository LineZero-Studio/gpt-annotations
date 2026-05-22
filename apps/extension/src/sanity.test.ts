import { describe, expect, it } from "vitest";

// Placeholder test proving the vitest + happy-dom wiring runs end-to-end.
// Real test suites land with the adapter module, bubble, side panel, etc.
describe("extension sanity", () => {
  it("can manipulate DOM under happy-dom", () => {
    const el = document.createElement("div");
    el.textContent = "hello";
    expect(el.textContent).toBe("hello");
  });
});
