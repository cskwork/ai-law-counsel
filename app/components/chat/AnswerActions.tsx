'use client';

import { CopyButton } from './CopyButton';
import { formatAnswerText } from '@/lib/chat/answer-text';
import { downloadText } from '@/lib/utils/download';
import type { SourceItem } from '@/lib/utils/sse';

interface AnswerActionsProps {
  content: string;
  sources?: readonly SourceItem[];
}

const BUTTON_CLASS =
  'grid h-11 w-11 place-items-center rounded-chip text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink';

// 답변 보관: 복사, 텍스트 저장, 인쇄 (모두 참조 출처와 면책 문구를 포함)
export function AnswerActions({ content, sources }: AnswerActionsProps) {
  const text = formatAnswerText(content, sources);

  return (
    <div className="flex print:hidden" role="group" aria-label="답변 보관">
      <CopyButton content={text} />
      <button type="button" className={BUTTON_CLASS} onClick={() => downloadText('법률정보-답변.txt', text)} title="텍스트 파일로 저장" aria-label="텍스트 파일로 저장">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <path d="M8 2.5v7.75M4.75 7.25 8 10.5l3.25-3.25M2.75 13.25h10.5" />
        </svg>
      </button>
      <button type="button" className={BUTTON_CLASS} onClick={() => window.print()} title="대화 인쇄 또는 PDF로 저장" aria-label="대화 인쇄 또는 PDF로 저장">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <path d="M4.5 6V2.5h7V6M4.5 11.5H2.75V6h10.5v5.5H11.5M4.5 9.5h7v4h-7z" />
        </svg>
      </button>
    </div>
  );
}
