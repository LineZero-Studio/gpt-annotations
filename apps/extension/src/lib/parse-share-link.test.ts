import { describe, expect, it } from "vitest";
import { parseShareLink } from "./parse-share-link";

describe("parseShareLink", () => {
  it("returns the slug verbatim for a bare slug", () => {
    expect(parseShareLink("cmp_abcdefghijklmnopqrst")).toBe(
      "cmp_abcdefghijklmnopqrst",
    );
  });

  it("trims whitespace before parsing", () => {
    expect(parseShareLink("  cmp_abcdefghijklmnopqrst  ")).toBe(
      "cmp_abcdefghijklmnopqrst",
    );
  });

  it("extracts a slug from a chrome-extension URL hash", () => {
    expect(
      parseShareLink(
        "chrome-extension://abcdef/sidepanel.html#share=cmp_abcdefghijklmnopqrst",
      ),
    ).toBe("cmp_abcdefghijklmnopqrst");
  });

  it("extracts a slug from an arbitrary URL substring", () => {
    expect(
      parseShareLink(
        "https://example.com/share/cmp_abcdefghijklmnopqrst?foo=bar",
      ),
    ).toBe("cmp_abcdefghijklmnopqrst");
  });

  it("returns null for empty input", () => {
    expect(parseShareLink("")).toBeNull();
    expect(parseShareLink("   ")).toBeNull();
  });

  it("returns null when no slug-shaped substring is present", () => {
    expect(parseShareLink("no slug here")).toBeNull();
    expect(parseShareLink("https://example.com/")).toBeNull();
  });

  it("rejects slugs shorter than the minimum token length", () => {
    expect(parseShareLink("cmp_short")).toBeNull();
  });
});
