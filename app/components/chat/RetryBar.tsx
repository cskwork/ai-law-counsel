import type { UnfinishedReason } from '@/lib/chat/thread';

interface RetryBarProps {
  reason: UnfinishedReason;
  /** 연속 재시도 상한에 도달했는지 */
  exhausted: boolean;
  /** 문서와 함께 보낸 질문인데 문서가 남아 있지 않은지 */
  documentMissing: boolean;
  onRetry: () => void;
}

const REASON_TEXT: Record<UnfinishedReason, string> = {
  error: '요청을 처리하지 못했습니다.',
  interrupted: '마지막 질문의 답변을 끝까지 받지 못했습니다.',
};

// 답변을 다 받지 못한 질문을 다시 보내는 안내 줄
export function RetryBar({ reason, exhausted, documentMissing, onRetry }: RetryBarProps) {
  return (
    <div className="shrink-0 border-t border-rule bg-error-tint/60 px-4 py-2 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-2">
        {exhausted ? (
          <span>재시도 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.</span>
        ) : documentMissing ? (
          <span>{REASON_TEXT[reason]} 첨부 문서는 저장하지 않으므로, 문서를 다시 첨부하면 이어서 받을 수 있습니다.</span>
        ) : (
          <>
            <span>{REASON_TEXT[reason]}</span>
            <button
              type="button"
              onClick={onRetry}
              className="flex min-h-11 items-center gap-1.5 rounded-chip border border-rule-strong bg-paper px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:border-ink-3 hover:bg-paper-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                <path fillRule="evenodd" d="M13.836 2.477a.75.75 0 0 1 .75.75v3.182a.75.75 0 0 1-.75.75h-3.182a.75.75 0 0 1 0-1.5h1.37l-.84-.841a4.5 4.5 0 0 0-7.08.932.75.75 0 0 1-1.3-.75 6 6 0 0 1 9.44-1.242l.842.84V3.227a.75.75 0 0 1 .75-.75Zm-.911 7.5a.75.75 0 0 1 .288 1.022 6 6 0 0 1-9.44 1.241l-.84-.84v1.37a.75.75 0 0 1-1.5 0V9.591a.75.75 0 0 1 .75-.75h3.181a.75.75 0 0 1 0 1.5h-1.37l.841.84a4.5 4.5 0 0 0 7.08-.932.75.75 0 0 1 1.01-.289Z" clipRule="evenodd" />
              </svg>
              다시 시도
            </button>
          </>
        )}
      </div>
    </div>
  );
}
