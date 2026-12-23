import type { DocumentContext } from '@/lib/document/context';

interface AttachedDocumentProps {
  document: DocumentContext;
  onRemove: () => void;
}

// 입력창 위에 붙는 첨부 문서 표
export function AttachedDocument({ document, onRemove }: AttachedDocumentProps) {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-chip border border-way-law/40 bg-way-law-tint px-3 py-1.5 text-xs text-ink">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-3.5 w-3.5 shrink-0 text-way-law" aria-hidden="true">
        <path strokeLinejoin="round" d="M4 1.75h5.5L12.5 4.75v9.5h-8.5z M9.5 1.75v3h3" />
      </svg>
      <span className="truncate font-medium">{document.fileName}</span>
      <span className="tabular shrink-0 text-ink-2">({document.extractedTextLength.toLocaleString()}자)</span>
      <span className="hidden shrink-0 text-ink-2 md:inline">떼어 낼 때까지 질문과 함께 보냅니다</span>
      <button
        type="button"
        onClick={onRemove}
        className="-my-2.5 ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-chip text-ink-3 transition-colors hover:bg-paper hover:text-error"
        title="문서 제거"
        aria-label="첨부 문서 제거"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5" aria-hidden="true">
          <path strokeLinecap="round" d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}
