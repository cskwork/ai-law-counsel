'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Disclaimer } from './Disclaimer';
import { useFontSize } from '@/app/hooks/useFontSize';
import { useTheme } from '@/app/hooks/useTheme';

type Section = 'ask' | 'deadlines';

const SECTIONS: readonly { id: Section; href: string; label: string }[] = [
  { id: 'ask', href: '/', label: '질문하기' },
  { id: 'deadlines', href: '/deadlines', label: '기한 계산' },
];

export const HEADER_CONTROL_CLASS =
  // 글자를 키워도 머리글이 답변 자리를 빼앗지 않도록 크기를 px로 고정한다
  'grid h-[44px] min-w-[44px] shrink-0 place-items-center rounded-chip px-1 sm:px-2 text-sign-ink-2 transition-colors hover:bg-sign-ink/10 hover:text-sign-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent';

interface SiteHeaderProps {
  current: Section;
  /** 사이트 이름을 페이지 제목(h1)으로 쓸지 여부 */
  nameAsHeading?: boolean;
  leading?: ReactNode;
  status?: ReactNode;
}

// 고지문과 사인 밴드: 이름, 창구 이동, 상태 전광판, 보기 설정
export function SiteHeader({ current, nameAsHeading = false, leading, status }: SiteHeaderProps) {
  const { canIncrease, canDecrease, increase, decrease } = useFontSize();
  const { theme, toggle } = useTheme();
  const themeLabel = theme === 'dark' ? '주간 화면으로 전환' : '야간 화면으로 전환';
  const Name = nameAsHeading ? 'h1' : 'p';

  const renderNav = (className: string, linkClassName: string) => (
    <nav aria-label="창구" className={`gap-1 ${className}`}>
      {SECTIONS.map((section) => {
        const active = section.id === current;
        return (
          <Link
            key={section.id}
            href={section.href}
            aria-current={active ? 'page' : undefined}
            className={`flex h-11 items-center justify-center rounded-chip px-3.5 font-sign text-sm font-bold transition-colors ${linkClassName} ${
              active ? 'bg-sign-ink/15 text-sign-ink' : 'text-sign-ink-2 hover:bg-sign-ink/10 hover:text-sign-ink'
            }`}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* 넓은 화면은 고지와 머리글을 함께 고정한다. 휴대폰은 머리글 한 줄만 고정하고 거기에 고지를 줄여 적는다 */}
      <div className="contents sm:sticky sm:top-0 sm:z-20 sm:block print:contents">
        <Disclaimer />
        <header className="sticky top-0 z-20 bg-sign text-sign-ink sm:static print:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-x-1.5 px-2 py-1 sm:gap-x-3 sm:px-5 sm:py-2">
            {leading}
            <div className={leading ? undefined : 'pl-1.5 sm:pl-0'}>
              <Name className="whitespace-nowrap font-sign text-[18px] font-extrabold leading-tight tracking-[-0.02em] sm:text-xl">
                법률 정보 AI
              </Name>
              <p className="whitespace-nowrap text-[12px] leading-tight text-sign-ink-2 sm:hidden">법률 자문이 아닙니다</p>
            </div>

            {renderNav('ml-3 hidden sm:flex', '')}

            <div className="ml-auto flex items-center gap-0.5 sm:order-last" role="group" aria-label="보기 설정">
              <button type="button" onClick={decrease} disabled={!canDecrease} className={`${HEADER_CONTROL_CLASS} font-sign text-[14px] font-bold`} title="글자 크기 줄이기" aria-label="글자 크기 줄이기">
                A-
              </button>
              <button type="button" onClick={increase} disabled={!canIncrease} className={`${HEADER_CONTROL_CLASS} font-sign text-[18px] font-bold`} title="글자 크기 키우기" aria-label="글자 크기 키우기">
                A+
              </button>
              <button type="button" onClick={toggle} className={HEADER_CONTROL_CLASS} title={themeLabel} aria-label={themeLabel}>
                {theme === 'dark' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-[18px] w-[18px]" aria-hidden="true">
                    <circle cx="10" cy="10" r="3.5" />
                    <path strokeLinecap="round" d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-[18px] w-[18px]" aria-hidden="true">
                    <path strokeLinejoin="round" d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z" />
                  </svg>
                )}
              </button>
            </div>
            {status}
          </div>
        </header>
      </div>
      {renderNav('flex bg-sign px-3 pb-1.5 sm:hidden print:hidden', 'flex-1')}
    </>
  );
}
