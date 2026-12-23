import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmergencyContacts } from '@/app/components/common/EmergencyContacts';
import { findDeadlineRule, type DeadlineRule } from '@/lib/deadline/rules';

const QUESTION_GROUPS = [
  {
    title: '법률 질문',
    questions: [
      '전세 보증금을 돌려받지 못하면 어떻게 해야 하나요?',
      '교통사고 합의금 적정 금액은 어떻게 산정하나요?',
      '직장에서 부당해고를 당했을 때 대처 방법은?',
      '온라인 쇼핑 환불 거부 시 소비자 권리는?',
      '층간소음 분쟁 해결 방법과 관련 법률은?',
    ],
  },
  {
    title: '문서 작성',
    questions: [
      '임대차 계약서 작성해줘',
      '근로계약서 만들어줘',
      '내용증명 작성을 도와주세요',
      '위임장 작성해줘',
      '비밀유지계약서(NDA) 만들어줘',
    ],
  },
] as const;

/** 첫 화면에서 바로 여는 기한 계산 */
const FEATURED_DEADLINES = ['unfair-dismissal', 'lease-renewal', 'online-refund', 'payment-order', 'inheritance']
  .map(findDeadlineRule)
  .filter((rule): rule is DeadlineRule => rule !== undefined);

/** 안내선 범례: 답변 근거의 세 갈래 */
const WAY_LEGEND = [
  { label: '법령', className: 'bg-way-law' },
  { label: '판례', className: 'bg-way-precedent' },
  { label: '행정규칙', className: 'bg-way-admin' },
] as const;

function Chevron() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-sign" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

interface CounterPanelProps {
  number: number;
  title: string;
  children: ReactNode;
  className?: string;
}

/** 번호가 붙은 창구 하나 */
function CounterPanel({ number, title, children, className = '' }: CounterPanelProps) {
  return (
    <section aria-label={title} className={`overflow-hidden rounded-[4px] bg-paper shadow-paper ${className}`}>
      <div className="flex items-center gap-2.5 bg-sign px-3.5 py-2.5 text-sign-ink">
        <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-chip bg-sign-ink font-sign text-sm font-extrabold text-sign">
          {number}
        </span>
        <h3 className="font-sign text-[0.95rem] font-bold tracking-[-0.01em]">{title}</h3>
      </div>
      {children}
    </section>
  );
}

interface EmptyStateProps {
  onPick: (question: string) => void;
  disabled: boolean;
}

// 첫 화면: 창구 세 곳(법률 질문, 문서 작성, 기한 계산) + 긴급 연락처 + 민원실 그림
export function EmptyState({ onPick, disabled }: EmptyStateProps) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-3 pb-10 pt-7 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-10 lg:pt-10">
      <section aria-labelledby="empty-title" className="min-w-0">
        <h2 id="empty-title" className="font-sign text-[1.65rem] font-extrabold leading-tight tracking-[-0.03em] text-ink [text-wrap:balance] sm:text-[2.25rem]">
          내 상황에 맞는 법을 근거와 함께 찾아 드립니다
        </h2>
        <p className="mt-2.5 max-w-[38rem] text-[0.95rem] leading-relaxed text-ink-2">
          질문하면 국가법령정보센터에서 법령과 판례를 찾아 답합니다. 답변에 인용한 조문은 눌러서 원문과 바로 비교할 수 있습니다.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {QUESTION_GROUPS.map((group, index) => (
            <CounterPanel key={group.title} number={index + 1} title={group.title}>
              <ul className="divide-y divide-rule">
                {group.questions.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      onClick={() => onPick(question)}
                      disabled={disabled}
                      className="group flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left text-[0.93rem] leading-snug text-ink transition-colors hover:bg-paper-2 disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1">{question}</span>
                      <Chevron />
                    </button>
                  </li>
                ))}
              </ul>
            </CounterPanel>
          ))}

          <CounterPanel number={3} title="기한 계산" className="md:col-span-2">
            <p className="px-3.5 pt-3 text-xs leading-relaxed text-ink-2">
              신청과 소송에는 법이 정한 기한이 있습니다. 날짜를 넣으면 마지막 날과 근거 조문을 바로 확인할 수 있습니다.
            </p>
            <ul className="flex flex-wrap gap-2 p-3.5">
              {FEATURED_DEADLINES.map((rule) => (
                <li key={rule.id}>
                  <Link
                    href={`/deadlines?rule=${rule.id}`}
                    className="flex min-h-11 items-center rounded-chip border border-rule-strong px-3 text-sm text-ink transition-colors hover:border-ink-3 hover:bg-paper-2"
                  >
                    {rule.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/deadlines" className="group flex min-h-11 items-center gap-1.5 rounded-chip px-3 font-sign text-sm font-bold text-ink underline-offset-4 hover:underline">
                  전체 기한 보기
                  <Chevron />
                </Link>
              </li>
            </ul>
          </CounterPanel>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-2">
          <span className="font-medium text-ink">답변 근거는 색으로 구분됩니다</span>
          {WAY_LEGEND.map((item) => (
            <span key={item.label} className="flex items-center gap-2">
              <span aria-hidden="true" className={`h-1.5 w-7 rounded-full ${item.className}`} />
              {item.label}
            </span>
          ))}
        </div>
      </section>

      <aside className="flex min-w-0 flex-col gap-4" aria-label="도움 받을 곳">
        <figure className="hidden overflow-hidden rounded-[4px] bg-paper shadow-paper lg:block">
          <Image
            src="/images/counter-hall-768.webp"
            unoptimized
            width={768}
            height={512}
            alt="비어 있는 민원실 창구 세 곳과 번호표 발급기, 창구로 이어지는 파랑·초록·노랑 바닥 안내선"
            className="block aspect-[3/2] w-full object-cover"
          />
        </figure>
        <EmergencyContacts />
      </aside>
    </div>
  );
}
