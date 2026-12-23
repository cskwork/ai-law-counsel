'use client';

import { useCopy, type CopyState } from '@/app/hooks/useCopy';

interface CopyButtonProps {
  content: string;
}

const LABEL: Record<CopyState, string> = {
  idle: '복사',
  copied: '복사됨',
  failed: '복사하지 못했습니다. 글을 직접 선택해 복사하세요',
};

const ICON: Record<CopyState, { path: string; className: string }> = {
  idle: { path: 'M6 5.5V3.25h7.25v8H11 M2.75 5.5H10v8H2.75z', className: '' },
  copied: { path: 'm3 8.5 3.25 3.25L13 4.5', className: 'text-ok' },
  failed: { path: 'M8 4.5v4.25M8 11.25v.5M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5Z', className: 'text-error' },
};

// 메시지 복사 버튼 (결과를 2초 동안 표시)
export function CopyButton({ content }: CopyButtonProps) {
  const { state, copy } = useCopy(content);
  const icon = ICON[state];

  return (
    <button
      type="button"
      onClick={copy}
      className="grid h-11 w-11 place-items-center rounded-chip text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink print:hidden"
      title={LABEL[state]}
      aria-label={LABEL[state]}
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 ${icon.className}`} aria-hidden="true">
        <path d={icon.path} />
      </svg>
      <span className="sr-only" role="status">{state === 'idle' ? '' : LABEL[state]}</span>
    </button>
  );
}
