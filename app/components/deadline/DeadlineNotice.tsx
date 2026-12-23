import Link from 'next/link';
import { CitationCard } from '@/app/components/chat/CitationCard';
import { formatKoreanDate, formatPeriod, type DeadlineResult, type IsoDate } from '@/lib/deadline/calculate';
import { buildDeadlineIcs } from '@/lib/deadline/ics';
import type { CountingLaw, DeadlineRule } from '@/lib/deadline/rules';
import { formatArticleLabel } from '@/lib/law/article-number';
import { downloadText } from '@/lib/utils/download';

interface DeadlineNoticeProps {
  rule: DeadlineRule;
  /** 날짜를 아직 넣지 않았으면 없음 */
  triggerDate?: IsoDate;
  result?: DeadlineResult;
}

interface Statute {
  readonly lawName: string;
  readonly article: string;
}

/** 기간을 세는 방법의 근거: 첫날 불산입, 달력 계산, 주말·공휴일 */
const COUNTING_STATUTES: Record<CountingLaw, readonly Statute[]> = {
  civil: ['157', '160', '161'].map((article) => ({ lawName: '민법', article })),
  criminal: [{ lawName: '형사소송법', article: '66' }],
};

function StatuteLink({ lawName, article }: Statute) {
  return <CitationCard citeUrl={`cite:statute/${lawName}/${article}`}>{`${lawName} ${formatArticleLabel(article)}`}</CitationCard>;
}

function remainingLabel(daysLeft: number): string {
  if (daysLeft > 0) return `D-${daysLeft.toLocaleString()}`;
  return daysLeft === 0 ? 'D-DAY' : `D+${Math.abs(daysLeft).toLocaleString()}`;
}

function remainingText(daysLeft: number): string {
  if (daysLeft > 0) return `${daysLeft.toLocaleString()}일 남았습니다`;
  return daysLeft === 0 ? '오늘이 마지막 날입니다' : `${Math.abs(daysLeft).toLocaleString()}일 지났습니다`;
}

/** 계산 과정: 어떤 날부터 세어 어떤 날에 끝났는지 */
function calculationSteps(rule: DeadlineRule, triggerDate: IsoDate, result: DeadlineResult): { label: string; date: IsoDate; note?: string }[] {
  if (rule.direction === 'after') {
    return [
      { label: rule.triggerLabel, date: triggerDate, note: '첫날은 세지 않습니다' },
      { label: '세기 시작하는 날', date: result.countFrom ?? triggerDate },
      { label: '마지막 날', date: result.lastDay },
    ];
  }
  return [
    ...(result.opensOn ? [{ label: '요구할 수 있는 첫날', date: result.opensOn }] : []),
    { label: '마지막 날', date: result.lastDay, note: `${rule.closesMonthsBefore}개월 전 되는 날의 전날로 여유 있게 잡았습니다` },
    { label: rule.triggerLabel, date: triggerDate },
  ];
}

/** 마지막 날 위에 붙는 설명 */
function dueLabel(rule: DeadlineRule, expired: boolean): string {
  if (expired) return '계산상 지난 날짜입니다';
  return rule.owedBy ? `${rule.owedBy} 이날까지 지급해야 합니다` : '이날까지 해야 합니다';
}

// 기한 안내서: 마지막 날, 계산 과정, 근거 조문, 다음 행동
export function DeadlineNotice({ rule, triggerDate, result }: DeadlineNoticeProps) {
  const articleLabel = formatArticleLabel(rule.article);
  const expired = result !== undefined && result.daysLeft < 0;
  const question = `${rule.title}의 기한과 절차를 ${rule.lawName} ${articleLabel}를 근거로 알려 주세요.`;

  return (
    <article aria-labelledby="deadline-title" className="rounded-[4px] bg-paper shadow-paper">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-rule px-4 py-3 sm:px-6">
        <h2 id="deadline-title" className="font-sign text-[1.05rem] font-extrabold tracking-[-0.01em] text-ink">{rule.title}</h2>
        <p className="text-xs text-ink-2">{formatPeriod(rule)}</p>
      </header>

      <div className="px-4 pb-6 pt-5 sm:px-6">
        <div aria-live="polite">
          {result && triggerDate ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                  <p className="text-sm text-ink-2">{dueLabel(rule, expired)}</p>
                  <p className="tabular mt-0.5 font-sign text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2.25rem]">
                    {formatKoreanDate(result.lastDay)}
                  </p>
                </div>
                <p className="led-board rounded-chip px-3.5 py-2.5">
                  <span aria-hidden="true" className="led-text tabular text-[1.6rem] leading-none">{remainingLabel(result.daysLeft)}</span>
                  <span className="sr-only">{remainingText(result.daysLeft)}</span>
                </p>
              </div>

              {expired && (
                <p className="mt-4 rounded-[4px] border border-warn/50 bg-warn-tint px-3.5 py-3 text-sm leading-relaxed text-ink">
                  {rule.owedBy
                    ? `${rule.owedBy} 지급해야 할 날이 지난 것으로 계산됩니다. 합의로 지급일을 늦췄거나 예외가 있을 수 있습니다. `
                    : '기한이 지났다고 단정하지 마세요. 날짜를 세기 시작하는 날이 다르거나 예외가 있을 수 있습니다. '}
                  대한법률구조공단(
                  <a href="tel:132" className="font-bold underline underline-offset-4">국번 없이 132</a>
                  )이나 관할 기관에 바로 확인하세요.
                </p>
              )}
              {result.weekend && !expired && rule.direction === 'after' && (
                <p className="mt-4 rounded-[4px] border border-rule bg-paper-2 px-3.5 py-3 text-sm leading-relaxed text-ink-2">
                  마지막 날이 {result.weekend}입니다. 토요일이나 공휴일이면 기한이 그다음 날로 넘어갈 수 있{rule.owedBy ? '습니다.' : '지만, 그 전 평일까지 마치는 편이 안전합니다.'}
                </p>
              )}

              <h3 className="mt-6 font-sign text-[0.95rem] font-bold text-ink">이렇게 계산했습니다</h3>
              <ol className="mt-3">
                {calculationSteps(rule, triggerDate, result).map((step, index, steps) => {
                  const isLastDay = step.date === result.lastDay && step.label === '마지막 날';
                  return (
                    <li key={step.label} className="relative flex gap-3.5 pb-4 last:pb-0">
                      {index < steps.length - 1 && (
                        <span aria-hidden="true" className="absolute left-[5px] top-3 h-full w-0.5 bg-way-law" />
                      )}
                      <span aria-hidden="true" className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 border-way-law ${isLastDay ? 'bg-way-law' : 'bg-paper'}`} />
                      <span className="min-w-0 text-sm leading-relaxed">
                        <span className="tabular font-medium text-ink">{formatKoreanDate(step.date)}</span>
                        <span className="ml-2 text-ink-2">{step.label}</span>
                        {step.note && <span className="block text-xs text-ink-3">{step.note}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <p className="rounded-[4px] border border-dashed border-rule-strong px-4 py-7 text-center text-sm leading-relaxed text-ink-2">
              &lsquo;{rule.triggerLabel}&rsquo;을 넣으면 마지막 날과 남은 날짜를 보여 드립니다.
            </p>
          )}
        </div>

        <h3 className="mt-7 font-sign text-[0.95rem] font-bold text-ink">근거 조문</h3>
        <blockquote className="mt-2 rounded-[4px] border border-rule bg-paper-2 px-4 py-3 text-[0.95rem] leading-relaxed text-ink">
          {rule.quote}
        </blockquote>
        <div className="mt-2.5 text-sm leading-loose text-ink-2">
          <StatuteLink lawName={rule.lawName} article={rule.article} /> 원문을 눌러 확인하세요. 기간은{' '}
          {COUNTING_STATUTES[rule.countingLaw].map((statute, index) => (
            <span key={statute.article}>
              {index > 0 && ', '}
              <StatuteLink {...statute} />
            </span>
          ))}
          에 따라 셉니다.
        </div>

        <h3 className="mt-6 font-sign text-[0.95rem] font-bold text-ink">확인할 점</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-2 marker:text-ink-3">
          {rule.cautions.map((caution) => <li key={caution}>{caution}</li>)}
          <li>공휴일과 우편이 걸리는 시간은 계산에 넣지 않았습니다.{!rule.owedBy && ' 며칠 여유를 두고 준비하세요.'}</li>
          <li>참고용 계산이며 정식 법률 자문이 아닙니다. 실제 기한은 관할 기관이나 변호사에게 확인하세요.</li>
        </ul>

        <div className="mt-7 flex flex-wrap gap-2.5">
          {result && !expired && (
            <button
              type="button"
              onClick={() => downloadText(`기한-${rule.id}.ics`, buildDeadlineIcs(rule, result.lastDay), 'text/calendar')}
              className="flex h-12 items-center rounded-[4px] bg-sign px-5 font-sign text-base font-bold text-sign-ink transition-colors hover:bg-sign-hover"
            >
              달력 파일로 저장
            </button>
          )}
          <Link
            href={`/?q=${encodeURIComponent(question)}`}
            className="flex h-12 items-center rounded-[4px] border border-rule-strong px-5 font-sign text-base font-bold text-ink transition-colors hover:border-ink-3 hover:bg-paper-2"
          >
            이 상황으로 질문하기
          </Link>
        </div>
      </div>
    </article>
  );
}
