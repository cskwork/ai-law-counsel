import { describe, expect, it } from 'vitest';
import {
  calculateDeadline,
  formatKoreanDate,
  formatPeriod,
  isValidDate,
  todayIso,
} from '@/lib/deadline/calculate';
import { DEADLINE_RULE_GROUPS, findDeadlineRule, rulesForStatute, type DeadlineRule } from '@/lib/deadline/rules';
import { buildDeadlineIcs } from '@/lib/deadline/ics';

const TODAY = '2026-12-23';

function rule(id: string): DeadlineRule {
  const found = findDeadlineRule(id);
  if (!found) throw new Error(`규칙 없음: ${id}`);
  return found;
}

const lastDay = (id: string, trigger: string) => calculateDeadline(rule(id), trigger, TODAY).lastDay;

describe('앞으로 세는 기한 (첫날 불산입)', () => {
  it('일 단위: 통지받은 날은 세지 않고 10일째 되는 날에 끝난다', () => {
    const result = calculateDeadline(rule('labor-review'), '2026-12-01', TODAY);
    expect(result.countFrom).toBe('2026-12-02');
    expect(result.lastDay).toBe('2026-12-11');
    expect(result.daysLeft).toBe(-12);
  });

  it('주 단위: 같은 요일에 끝난다', () => {
    expect(lastDay('payment-order', '2026-12-23')).toBe('2027-01-06');
  });

  it('월 단위: 같은 일자에 끝난다', () => {
    expect(lastDay('unfair-dismissal', '2026-12-01')).toBe('2027-03-01');
  });

  it.each([
    // 기산일 1/31 → 4/31이 없으므로 4월 말일 (민법 제160조제3항)
    ['2026-01-30', '2026-04-30'],
    // 기산일 2/1 → 5/1의 전날
    ['2026-01-31', '2026-04-30'],
    // 기산일 3/1 → 6/1의 전날. 단순히 달만 더하면 5/28이 되어 틀린다
    ['2026-02-28', '2026-05-31'],
    // 기산일 11/30 → 2/30이 없으므로 2월 말일
    ['2026-11-29', '2027-02-28'],
    ['2027-11-29', '2028-02-29'],
  ])('월말 경계: %s 해고 → %s', (trigger, expected) => {
    expect(lastDay('unfair-dismissal', trigger)).toBe(expected);
  });

  it('연 단위: 윤일에서 시작해도 계산된다', () => {
    expect(lastDay('wage-claim', '2024-02-28')).toBe('2027-02-28');
    expect(lastDay('wage-claim', '2024-02-29')).toBe('2027-02-28');
  });

  it('마지막 날이 주말이면 날짜를 늦추지 않고 요일만 알린다', () => {
    const result = calculateDeadline(rule('online-refund'), '2026-12-19', TODAY);
    expect(result.lastDay).toBe('2026-12-26');
    expect(result.weekend).toBe('토요일');
  });
});

describe('거꾸로 세는 기한', () => {
  it('6개월 전부터 2개월 전까지의 구간을 구한다', () => {
    const result = calculateDeadline(rule('lease-renewal'), '2027-05-20', TODAY);
    expect(result.opensOn).toBe('2026-11-20');
    expect(result.lastDay).toBe('2027-03-19');
    expect(result.countFrom).toBeUndefined();
  });

  it('해당일이 없는 달은 말일을 기준으로 한다', () => {
    expect(lastDay('lease-end-notice', '2027-04-30')).toBe('2027-02-27');
  });
});

describe('날짜 입력 검증', () => {
  it.each(['', '2026-02-30', '2026-13-01', '0202-01-01', '12026-01-01', '2026/01/01'])('"%s"는 거부한다', (value) => {
    expect(isValidDate(value)).toBe(false);
  });

  it('실제 날짜는 허용한다', () => {
    expect(isValidDate('2028-02-29')).toBe(true);
  });

  it('오늘 날짜는 기기 시간대를 따른다', () => {
    expect(todayIso(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  });
});

describe('표시 형식', () => {
  it('날짜와 기간을 한국어로 쓴다', () => {
    expect(formatKoreanDate('2027-03-01')).toBe('2027년 3월 1일 (월)');
    expect(formatPeriod(rule('unfair-dismissal'))).toBe('3개월 이내');
    expect(formatPeriod(rule('lease-renewal'))).toBe('끝나기 6개월 전부터 2개월 전까지');
    expect(formatPeriod(rule('lease-end-notice'))).toBe('끝나기 2개월 전까지');
  });
});

describe('규칙표', () => {
  it('ID가 겹치지 않는다', () => {
    const ids = DEADLINE_RULE_GROUPS.flatMap((group) => group.rules.map((item) => item.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('답변 출처 식별자로 규칙을 찾는다', () => {
    expect(rulesForStatute('근로기준법:28').map((item) => item.id)).toEqual(['unfair-dismissal']);
    expect(rulesForStatute('주택임대차보호법:6-3').map((item) => item.id)).toEqual(['lease-renewal']);
    expect(rulesForStatute('근로기준법:31')).toHaveLength(2);
    expect(rulesForStatute('근로기준법')).toEqual([]);
    expect(rulesForStatute('근로기준법 시행규칙:28')).toEqual([]);
  });
});

describe('달력 파일', () => {
  const ics = buildDeadlineIcs(rule('unfair-dismissal'), '2026-12-31', new Date('2026-12-23T01:02:03.456Z'));

  it('종일 일정과 알림 두 개를 담는다', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DTSTAMP:20261223T010203Z');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
  });

  it('모든 줄이 75옥텟을 넘지 않고, 펼치면 원문이 그대로다', () => {
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.replace(/\r\n /g, '')).toContain('부당해고등이 있었던 날부터 3개월 이내에 하여야 한다.');
  });
});
