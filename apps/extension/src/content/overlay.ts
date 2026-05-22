import overlayCss from "../../../../human/theme.css?inline";

/**
 * Shadow DOM overlay root injected by the content script. All extension
 * UI rendered on the page (pins, annotation bubbles, hover highlights)
 * lives inside this shadow tree so page CSS cannot bleed in.
 *
 * Layout (host > shadowRoot):
 *   <style>          : theme variables + reset
 *   <div class="html-layer">  : pins + bubbles (React + lightweight DOM)
 *   <svg class="svg-layer">   : highlight shapes
 *   <div class="portal">      : Radix portal container
 */

const HOST_ID = "compress-overlay-host";
const HOST_ATTR = "data-compress-overlay";

export interface OverlayRoot {
  host: HTMLElement;
  shadowRoot: ShadowRoot;
  htmlLayer: HTMLDivElement;
  svgLayer: SVGSVGElement;
  portalContainer: HTMLDivElement;
}

/**
 * Idempotent: returns the existing overlay if one is already attached to
 * the document, otherwise injects a new one. Safe to call multiple times
 * across content-script reloads.
 */
export function ensureOverlay(doc: Document = document): OverlayRoot {
  const existing = doc.getElementById(HOST_ID);
  if (existing && existing.shadowRoot) {
    return readLayers(existing as HTMLElement, existing.shadowRoot);
  }

  const host = doc.createElement("div");
  host.id = HOST_ID;
  host.setAttribute(HOST_ATTR, "");
  Object.assign(host.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "2147483600",
  } satisfies Partial<CSSStyleDeclaration>);

  const shadowRoot = host.attachShadow({ mode: "open" });

  const style = doc.createElement("style");
  style.textContent = overlayBaseCss + "\n" + overlayCss;
  shadowRoot.appendChild(style);

  const svgLayer = doc.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg",
  ) as SVGSVGElement;
  svgLayer.setAttribute("class", "svg-layer");
  svgLayer.setAttribute("aria-hidden", "true");
  shadowRoot.appendChild(svgLayer);

  const htmlLayer = doc.createElement("div");
  htmlLayer.className = "html-layer";
  shadowRoot.appendChild(htmlLayer);

  const portalContainer = doc.createElement("div");
  portalContainer.className = "portal";
  shadowRoot.appendChild(portalContainer);

  (doc.body ?? doc.documentElement).appendChild(host);

  return { host, shadowRoot, htmlLayer, svgLayer, portalContainer };
}

/**
 * Remove the overlay if present. Used by tests; in production the overlay
 * lives for the page's lifetime.
 */
export function removeOverlay(doc: Document = document): void {
  doc.getElementById(HOST_ID)?.remove();
}

function readLayers(host: HTMLElement, shadowRoot: ShadowRoot): OverlayRoot {
  const htmlLayer = shadowRoot.querySelector<HTMLDivElement>(".html-layer");
  const svgLayer = shadowRoot.querySelector<SVGSVGElement>(".svg-layer");
  const portalContainer = shadowRoot.querySelector<HTMLDivElement>(".portal");
  if (!htmlLayer || !svgLayer || !portalContainer) {
    throw new Error("compress.overlay: existing host is missing expected layers");
  }
  return { host, shadowRoot, htmlLayer, svgLayer, portalContainer };
}

/**
 * Reset rules applied inside the shadow root. Page CSS cannot reach here,
 * but the user-agent default styles for elements like <p> still apply, so
 * we keep an explicit baseline.
 */
const overlayBaseCss = `
:host {
  all: initial;
  contain: layout style;
}
.html-layer,
.portal {
  position: fixed;
  inset: 0;
  pointer-events: none;
}
.svg-layer {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
`.trim();
