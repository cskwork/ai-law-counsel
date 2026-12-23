'use client';

import { useState } from 'react';
import { DeadlineNotice } from './DeadlineNotice';
import { calculateDeadline, formatPeriod, isValidDate, todayIso } from '@/lib/deadline/calculate';
import { DEADLINE_RULE_GROUPS, type DeadlineRule } from '@/lib/deadline/rules';

interface DeadlineCalculatorProps {
  initialRuleId?: string;
}

const FIRST_RULE = DEADLINE_RULE_GROUPS[0].rules[0];

function groupOf(rule: DeadlineRule) {
  return DEADLINE_RULE_GROUPS.find((group) => group.rules.includes(rule)) ?? DEADLINE_RULE_GROUPS[0];
}

// 기한 계산기: 상황 선택 + 날짜 입력 → 기한 안내서
export function DeadlineCalculator({ initialRuleId }: DeadlineCalculatorProps) {
  const [rule, setRule] = useState<DeadlineRule>(
    () => DEADLINE_RULE_GROUPS.flatMap((group) => group.rules).find((item) => item.id === initialRuleId) ?? FIRST_RULE,
  );
  const [date, setDate] = useState('');
  const activeGroup = groupOf(rule);

  const selectRule = (next: DeadlineRule) => {
    // 같은 칸이라도 뜻이 다른 날짜(해고일, 계약 종료일)이므로 상황이 바뀌면 비운다
    if (next.triggerLabel !== rule.triggerLabel) setDate('');
    setRule(next);
    // 상황만 주소에 남긴다. 날짜는 개인 사정이므로 주소와 서버 기록에 남기지 않는다
    window.history.replaceState(null, '', `/deadlines?rule=${next.id}`);
  };

  const valid = isValidDate(date);
  const result = valid ? calculateDeadline(rule, date, todayIso()) : undefined;

  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-8">
      <form className="overflow-hidden rounded-[4px] bg-paper shadow-paper" onSubmit={(event) => event.preventDefault()}>
        <fieldset>
          <legend className="float-left w-full bg-sign px-4 py-2.5 font-sign text-[0.95rem] font-bold text-sign-ink">
            어떤 상황인가요?
          </legend>
          <div className="clear-both flex flex-wrap gap-1.5 border-b border-rule p-3" role="group" aria-label="분야">
            {DEADLINE_RULE_GROUPS.map((group) => {
              const active = group === activeGroup;
              return (
                <button
                  key={group.title}
                  type="button"
                  aria-pressed={active}
                  onClick={() => !active && selectRule(group.rules[0])}
                  className={`min-h-11 rounded-chip border px-3 text-sm transition-colors ${
                    active ? 'border-ink bg-ink font-bold text-paper' : 'border-rule-strong text-ink-2 hover:border-ink-3 hover:text-ink'
                  }`}
                >
                  {group.title}
                </button>
              );
            })}
          </div>
          <div className="divide-y divide-rule">
            {activeGroup.rules.map((item) => (
              <label
                key={item.id}
                className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-paper-2 has-[:checked]:bg-paper-2"
              >
                <input
                  type="radio"
                  name="deadline-rule"
                  value={item.id}
                  checked={item === rule}
                  onChange={() => selectRule(item)}
                  className="h-4 w-4 shrink-0 accent-[rgb(var(--sign))]"
                />
                <span className="min-w-0">
                  <span className="block text-[0.93rem] font-medium leading-snug text-ink">{item.title}</span>
                  <span className="block text-xs text-ink-3">{formatPeriod(item)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="border-t border-rule-strong p-4">
          <label htmlFor="deadline-date" className="block font-sign text-[0.95rem] font-bold text-ink">
            {rule.triggerLabel}
          </label>
          <p id="deadline-date-hint" className="mt-0.5 text-xs text-ink-3">{rule.triggerHint}</p>
          <input
            id="deadline-date"
            type="date"
            value={date}
            min="1950-01-01"
            max="2100-12-31"
            onChange={(event) => setDate(event.target.value)}
            aria-describedby="deadline-date-hint"
            aria-invalid={date !== '' && !valid}
            className="mt-2.5 h-12 w-full rounded-[4px] border border-rule-strong bg-paper-2 px-3.5 text-base text-ink focus:border-sign focus:bg-paper focus:outline-none focus:ring-2 focus:ring-sign/25"
          />
          {date !== '' && !valid && (
            <p role="alert" className="mt-1.5 text-xs text-error">
              연도를 다시 확인해 주세요. 1950년부터 2100년까지 계산할 수 있습니다.
            </p>
          )}
        </div>
      </form>

      <DeadlineNotice key={rule.id} rule={rule} triggerDate={valid ? date : undefined} result={result} />
    </div>
  );
}
