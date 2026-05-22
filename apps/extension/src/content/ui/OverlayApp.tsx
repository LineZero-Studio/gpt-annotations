import { useEffect } from "react";
import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import type { AnnotationStore } from "../annotation-store";
import { Bubble } from "./Bubble";
import { PinLayer } from "./PinLayer";

interface OverlayAppProps {
  store: AnnotationStore;
  onCloseBubble: () => void;
  onCancel: (requestId: string) => void;
  onOpenAnnotation: (annotation: AnnotationDTO, x: number, y: number) => void;
  onRegenerate?: (requestId: string) => void;
  onDelete?: (requestId: string) => void;
  onRetry?: (requestId: string) => void;
}

/**
 * The single React root rendered into the Shadow DOM overlay. Composes
 * the bubble (06-04) and pin layer (06-05). Owns the page-level
 * "outside click closes the bubble" and "Esc closes" behaviors.
 */
export function OverlayApp(props: OverlayAppProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onCloseBubble();
    };
    const onMouseDown = (e: MouseEvent) => {
      // Outside-click close: only fires when the mousedown is NOT inside
      // the bubble (the bubble stops propagation in its own handler).
      if (e.altKey) return; // Alt-click opens a new bubble; don't fight it.
      props.onCloseBubble();
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onMouseDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onMouseDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <PinLayer
        store={props.store}
        onPinClick={(annotation, ev) =>
          props.onOpenAnnotation(annotation, ev.clientX, ev.clientY)
        }
      />
      <Bubble
        store={props.store}
        onClose={props.onCloseBubble}
        onCancel={props.onCancel}
        {...(props.onRegenerate ? { onRegenerate: props.onRegenerate } : {})}
        {...(props.onDelete ? { onDelete: props.onDelete } : {})}
        {...(props.onRetry ? { onRetry: props.onRetry } : {})}
      />
    </>
  );
}
