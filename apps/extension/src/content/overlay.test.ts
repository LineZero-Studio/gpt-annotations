import { afterEach, describe, expect, it } from "vitest";
import { ensureOverlay, removeOverlay } from "./overlay";

afterEach(() => {
  removeOverlay();
});

describe("ensureOverlay", () => {
  it("injects a single shadow-rooted host with the three layers", () => {
    const overlay = ensureOverlay();
    expect(overlay.host.id).toBe("compress-overlay-host");
    expect(overlay.shadowRoot.mode).toBe("open");
    expect(overlay.shadowRoot.contains(overlay.htmlLayer)).toBe(true);
    expect(overlay.shadowRoot.contains(overlay.svgLayer)).toBe(true);
    expect(overlay.shadowRoot.contains(overlay.portalContainer)).toBe(true);
  });

  it("is idempotent across calls", () => {
    const a = ensureOverlay();
    const b = ensureOverlay();
    expect(b.host).toBe(a.host);
    expect(b.shadowRoot).toBe(a.shadowRoot);
    expect(document.querySelectorAll("#compress-overlay-host")).toHaveLength(1);
  });

  it("renders a child placed in the HTML layer", () => {
    const overlay = ensureOverlay();
    const pin = document.createElement("div");
    pin.setAttribute("data-testid", "test-pin");
    pin.textContent = "1";
    overlay.htmlLayer.appendChild(pin);

    const found = overlay.shadowRoot.querySelector('[data-testid="test-pin"]');
    expect(found?.textContent).toBe("1");
  });

  it("scopes a child's text from the document body", () => {
    const overlay = ensureOverlay();
    const inside = document.createElement("span");
    inside.textContent = "INSIDE_OVERLAY";
    overlay.htmlLayer.appendChild(inside);

    // querySelector against document should NOT find shadow DOM contents.
    expect(document.body.querySelector("span")).toBeNull();
  });
});
