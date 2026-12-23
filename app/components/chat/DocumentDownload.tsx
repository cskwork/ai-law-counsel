'use client';

import { useCopy } from '@/app/hooks/useCopy';
import { formatAnswerText } from '@/lib/chat/answer-text';
import { downloadText } from '@/lib/utils/download';

interface DocumentDownloadProps {
  content: string;
  fileName?: string;
}

// 작성된 문서 초안의 다운로드 + 클립보드 복사
export function DocumentDownload({ content, fileName = '법률문서.txt' }: DocumentDownloadProps) {
  const text = formatAnswerText(content);
  const { state, copy } = useCopy(text);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-rule pt-3 print:hidden">
      <button
        onClick={() => downloadText(fileName, text)}
        type="button"
        className="flex min-h-11 items-center rounded-[3px] border border-sign px-3.5 py-1.5 font-sign text-sm font-bold text-ink transition-colors hover:bg-paper-2"
      >
        초안 다운로드
      </button>
      <button
        onClick={copy}
        type="button"
        className="flex min-h-11 items-center rounded-[3px] px-3 py-1.5 text-sm text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
      >
        초안 복사
      </button>
      <span role="status" className={`text-xs ${state === 'failed' ? 'text-error' : 'text-ink-2'}`}>
        {state === 'copied' && '복사했습니다'}
        {state === 'failed' && '복사하지 못했습니다. 다운로드를 이용하세요.'}
      </span>
    </div>
  );
}
