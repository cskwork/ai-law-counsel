import type { Metadata } from 'next';
import { DeadlineCalculator } from '@/app/components/deadline/DeadlineCalculator';
import { Disclaimer } from '@/app/components/common/Disclaimer';
import { SiteHeader } from '@/app/components/common/SiteHeader';
import { findDeadlineRule } from '@/lib/deadline/rules';

const TITLE = '법정 기한 계산 | 법률 정보 AI';
const DESCRIPTION = '부당해고 구제신청, 전월세 계약갱신 요구, 지급명령 이의신청처럼 법이 정한 기한의 마지막 날을 근거 조문과 함께 계산합니다.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/deadlines', images: ['/og.png'] },
};

interface DeadlinesPageProps {
  searchParams: { rule?: string | string[] };
}

export default function DeadlinesPage({ searchParams }: DeadlinesPageProps) {
  const rule = typeof searchParams.rule === 'string' ? findDeadlineRule(searchParams.rule) : undefined;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-ground">
      <Disclaimer />
      <SiteHeader current="deadlines" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-14 pt-7 sm:px-5 lg:pt-10">
        <h1 className="font-sign text-[1.65rem] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2.25rem]">
          법정 기한 계산
        </h1>
        <p className="mt-2.5 max-w-[38rem] text-[0.95rem] leading-relaxed text-ink-2">
          상황과 날짜를 고르면 조문에 적힌 기간으로 마지막 날을 계산합니다. 넣은 날짜는 서버로 보내지 않습니다.
        </p>
        <DeadlineCalculator initialRuleId={rule?.id} />
      </main>
    </div>
  );
}
