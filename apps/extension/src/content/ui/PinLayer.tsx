import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { AnnotationDTO } from "@chatgpt-compress/api-contract";
import { uiDefaults } from "../../../../../human/ui-defaults";
import { findScrollContainer } from "../../lib/chatgpt-dom";
import { computePinPosition } from "../pin-positioning";
import { anchorKey, type AnnotationStore } from "../annotation-store";

interface PinLayerProps {
  store: AnnotationStore;
  onPinClick: (annotation: AnnotationDTO, ev: ReactMouseEvent) => void;
}

/**
 * Renders numbered pins for every saved annotation in the current
 * conversation. Pin positions are recomputed on:
 *
 *   - store changes (annotations added/removed)
 *   - window resize
 *   - scroll inside ChatGPT's conversation container
 *   - any DOM mutation under that container (covers ChatGPT re-renders
 *     during streaming)
 *
 * Recomputes are bumped via a tick counter to keep the React tree small.
 */
export function PinLayer({ store, onPinClick }: PinLayerProps) {
  const state = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getState(),
  );
  const [tick, setTick] = useState(0);
  const rafRef = useRef<number | null>(null);

  // Throttle DOM-driven recomputes to one per animation frame.
  const scheduleRecompute = () => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setTick((t) => t + 1);
    });
  };

  useEffect(() => {
    const onResize = () => scheduleRecompute();
    const onScroll = () => scheduleRecompute();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });

    const scrollContainer = findScrollContainer();
    if (scrollContainer && scrollContainer !== document.documentElement) {
      scrollContainer.addEventListener("scroll", onScroll, { passive: true });
    }

    const observer = new MutationObserver(() => scheduleRecompute());
    const observed = scrollContainer ?? document.body;
    observer.observe(observed, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
      if (scrollContainer) scrollContainer.removeEventListener("scroll", onScroll);
      observer.disconnect();
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stable creation-order list (insertion order in the annotations map).
  const annotations = Object.values(state.annotations);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _depend = tick; // force recompute on tick change

  return (
    <>
      {annotations.map((annotation, index) => {
        const position = computePinPosition(
          annotation,
          uiDefaults.pin.edgeOffset,
          uiDefaults.pin.size,
          annotation.pinPlacementOverride ?? null,
        );
        if (!position || !position.visible) return null;
        return (
          <Pin
            key={anchorKey({
              messageId: annotation.messageId,
              span: annotation.span,
            })}
            number={index + 1}
            left={position.left}
            top={position.top}
            onClick={(ev) => onPinClick(annotation, ev)}
          />
        );
      })}
    </>
  );
}

interface PinProps {
  number: number;
  left: number;
  top: number;
  onClick: (ev: ReactMouseEvent) => void;
}

function Pin({ number, left, top, onClick }: PinProps) {
  const style: CSSProperties = { left: `${left}px`, top: `${top}px` };
  return (
    <button
      type="button"
      className="compress-pin"
      style={style}
      onClick={(ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onClick(ev);
      }}
      aria-label={`Open compression ${number}`}
    >
      {number}
    </button>
  );
}
