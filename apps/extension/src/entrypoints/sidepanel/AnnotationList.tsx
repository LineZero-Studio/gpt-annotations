import type { AnnotationDTO } from "@chatgpt-compress/api-contract";

interface AnnotationListProps {
  annotations: AnnotationDTO[];
  emptyHint: string;
  onSelect: (annotationId: string) => void;
}

/**
 * Annotation list rendered in the side panel. Items are pre-sorted by the
 * content script in document order. Click selects an annotation — the
 * SP↔CS port carries the request to the content script which scrolls to
 * the anchor and re-opens the bubble (story 06-06).
 */
export function AnnotationList({
  annotations,
  emptyHint,
  onSelect,
}: AnnotationListProps) {
  if (annotations.length === 0) {
    return <p className="annotation-list__empty">{emptyHint}</p>;
  }
  return (
    <ol className="annotation-list">
      {annotations.map((a, i) => {
        const id = annotationKey(a);
        return (
          <li key={id} className="annotation-list__item">
            <button
              type="button"
              className="annotation-list__btn"
              onClick={() => onSelect(id)}
              title={a.capturedParentMessageText.slice(0, 200)}
            >
              <span className="annotation-list__num">{i + 1}</span>
              <span className="annotation-list__text">{a.compressionText}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function annotationKey(a: AnnotationDTO): string {
  return `${a.messageId}#${a.span.source}:${a.span.offsetStart}-${a.span.offsetEnd}`;
}
