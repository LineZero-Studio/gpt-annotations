import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import overlayCss from "./overlay-styles.css?inline";
import type { OverlayRoot } from "../overlay";
import type { AnnotationStore } from "../annotation-store";
import { OverlayApp } from "./OverlayApp";

interface MountOptions {
  store: AnnotationStore;
  onCloseBubble: () => void;
  onCancel: (requestId: string) => void;
  onOpenAnnotation: (annotation: AnnotationDTO, x: number, y: number) => void;
  onRegenerate?: (requestId: string) => void;
  onDelete?: (requestId: string) => void;
  onRetry?: (requestId: string) => void;
}

interface MountHandle {
  unmount(): void;
}

/**
 * Mount the React overlay into the shadow root. Adds overlay-styles.css
 * to the shadow's <style> tag so bubble/pin classes resolve.
 */
export function mountOverlayUi(
  overlay: OverlayRoot,
  options: MountOptions,
): MountHandle {
  // Layer overlay-specific styles on top of the existing :host theme
  // styles already present from ensureOverlay().
  const style = overlay.shadowRoot.ownerDocument!.createElement("style");
  style.setAttribute("data-overlay-styles", "");
  style.textContent = overlayCss;
  overlay.shadowRoot.appendChild(style);

  let root: Root | null = createRoot(overlay.htmlLayer);
  root.render(
    <StrictMode>
      <OverlayApp
        store={options.store}
        onCloseBubble={options.onCloseBubble}
        onCancel={options.onCancel}
        onOpenAnnotation={options.onOpenAnnotation}
        {...(options.onRegenerate ? { onRegenerate: options.onRegenerate } : {})}
        {...(options.onDelete ? { onDelete: options.onDelete } : {})}
        {...(options.onRetry ? { onRetry: options.onRetry } : {})}
      />
    </StrictMode>,
  );

  return {
    unmount(): void {
      root?.unmount();
      root = null;
      style.remove();
    },
  };
}
