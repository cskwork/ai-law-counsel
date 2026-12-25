import Link from 'next/link';
import { AnswerMarkdown } from './AnswerMarkdown';
import { PhoneLink } from '@/app/components/common/PhoneLink';
import { findDeadlineRule } from '@/lib/deadline/rules';
import type { LegalTopic } from '@/lib/chat/topics';

interface TopicBriefProps {
  topic: LegalTopic;
}

// 창구 앞 안내문: 답변을 기다리지 않고 바로 읽는, 원문으로 확인해 둔 내용
export function TopicBrief({ topic }: TopicBriefProps) {
  const deadline = findDeadlineRule(topic.deadlineRuleId);

  return (
    <section aria-label={topic.title} className="overflow-hidden rounded-[4px] border border-sign bg-paper animate-settle">
      <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5">
        <h3 className="font-sign text-[1.15rem] font-extrabold leading-snug tracking-[-0.01em] text-ink">{topic.title}</h3>
        <AnswerMarkdown content={topic.lead} className="mt-1 text-[1.0625rem] prose-p:text-ink" />
        <AnswerMarkdown content={topic.points.map((point) => `- ${point}`).join('\n')} />
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 print:hidden">
          {topic.contacts.map((contact) => (
            <li key={contact.number}>
              <PhoneLink name={contact.name} number={contact.number} />
            </li>
          ))}
        </ul>
        {deadline && (
          <Link
            href={`/deadlines?rule=${deadline.id}`}
            className="mt-2 inline-flex min-h-11 items-center font-sign text-sm font-bold text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink print:hidden"
          >
            내 날짜로 마지막 날 계산하기
          </Link>
        )}
      </div>
      <p className="border-t border-rule bg-paper-2 px-4 py-2.5 text-xs leading-relaxed text-ink-2 sm:px-6">
        조문과 판결 원문으로 미리 확인한 안내입니다. 내 질문에 맞춘 답변은 아래에 나옵니다.
      </p>
    </section>
  );
}
