/**
 * 법정 기한 계산 (순수 함수)
 * - 첫날은 세지 않는다: 민법 제157조, 형사소송법 제66조제1항
 * - 월·연 단위는 달력으로 세고, 기산일에 해당하는 날의 전날에 끝난다: 민법 제160조
 * - 마지막 날이 토요일·공휴일이면 다음 날로 넘어간다: 민법 제161조.
 *   대체공휴일·임시공휴일은 미리 알 수 없으므로 날짜를 늦춰 보여 주지 않고 주말 여부만 알린다.
 */
import type { DeadlineRule, Period } from './rules';

/** 시간대에 흔들리지 않도록 날짜만 "YYYY-MM-DD"로 다룬다 */
export type IsoDate = string;

export interface DeadlineResult {
  /** 세기 시작하는 첫날 (거꾸로 세는 기한에는 없음) */
  readonly countFrom?: IsoDate;
  /** 할 수 있게 되는 첫날 (거꾸로 세는 기한 중 시작이 정해진 것) */
  readonly opensOn?: IsoDate;
  /** 계산상 마지막 날 */
  readonly lastDay: IsoDate;
  /** 마지막 날이 토·일요일이면 요일 */
  readonly weekend?: '토요일' | '일요일';
  /** 오늘부터 마지막 날까지 남은 일수 (지났으면 음수) */
  readonly daysLeft: number;
}

const DAY_MS = 86_400_000;
/** 입력 허용 범위: 오타("0202년")로 엉뚱한 결과를 내지 않기 위한 상식적 한계 */
const MIN_YEAR = 1950;
const MAX_YEAR = 2100;

function toUtc(date: IsoDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function toIso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** 실제로 있는 날짜인지 (2월 30일, 연도 오타 거부) */
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  if (Number.isNaN(date.getTime()) || toIso(date) !== value) return false;
  const year = date.getUTCFullYear();
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

/** 사용자 기기의 오늘 날짜 */
export function todayIso(now: Date = new Date()): IsoDate {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return toIso(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** 같은 일자의 다른 달. 해당일이 없으면 undefined */
function sameDayInMonth(date: IsoDate, months: number): IsoDate | undefined {
  const base = toUtc(date);
  const moved = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, base.getUTCDate()));
  return moved.getUTCDate() === base.getUTCDate() ? toIso(moved) : undefined;
}

function endOfMonth(date: IsoDate, months: number): IsoDate {
  const base = toUtc(date);
  return toIso(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months + 1, 0)));
}

/** 기산일부터 기간을 세어 마지막 날을 구한다 */
function lastDayOfPeriod(countFrom: IsoDate, { value, unit }: Period): IsoDate {
  if (unit === 'day') return addDays(countFrom, value - 1);
  if (unit === 'week') return addDays(countFrom, value * 7 - 1);

  const months = unit === 'year' ? value * 12 : value;
  const matching = sameDayInMonth(countFrom, months);
  // 최종 월에 해당일이 없으면 그 달 말일 (민법 제160조제3항)
  return matching ? addDays(matching, -1) : endOfMonth(countFrom, months);
}

/** 끝나는 날에서 months개월 거슬러 올라간 날 (해당일이 없으면 그 달 말일) */
function monthsBefore(date: IsoDate, months: number): IsoDate {
  return sameDayInMonth(date, -months) ?? endOfMonth(date, -months);
}

function weekendOf(date: IsoDate): DeadlineResult['weekend'] {
  const day = toUtc(date).getUTCDay();
  if (day === 6) return '토요일';
  if (day === 0) return '일요일';
  return undefined;
}

export function calculateDeadline(rule: DeadlineRule, triggerDate: IsoDate, today: IsoDate): DeadlineResult {
  const daysUntil = (date: IsoDate) => Math.round((toUtc(date).getTime() - toUtc(today).getTime()) / DAY_MS);

  if (rule.direction === 'before') {
    // "2개월 전까지"는 해당일 0시 전에 도달해야 안전하므로 그 전날을 마지막 날로 본다
    const lastDay = addDays(monthsBefore(triggerDate, rule.closesMonthsBefore), -1);
    return {
      opensOn: rule.opensMonthsBefore ? monthsBefore(triggerDate, rule.opensMonthsBefore) : undefined,
      lastDay,
      weekend: weekendOf(lastDay),
      daysLeft: daysUntil(lastDay),
    };
  }

  const countFrom = addDays(triggerDate, 1);
  const lastDay = lastDayOfPeriod(countFrom, rule.period);
  return { countFrom, lastDay, weekend: weekendOf(lastDay), daysLeft: daysUntil(lastDay) };
}

const UNIT_LABEL: Record<Period['unit'], string> = { day: '일', week: '주', month: '개월', year: '년' };

export function formatPeriod(rule: DeadlineRule): string {
  if (rule.direction === 'after') return `${rule.period.value}${UNIT_LABEL[rule.period.unit]} 이내`;
  return rule.opensMonthsBefore
    ? `끝나기 ${rule.opensMonthsBefore}개월 전부터 ${rule.closesMonthsBefore}개월 전까지`
    : `끝나기 ${rule.closesMonthsBefore}개월 전까지`;
}

/** 2027년 3월 2일 (화) */
export function formatKoreanDate(date: IsoDate): string {
  const value = toUtc(date);
  const weekday = '일월화수목금토'[value.getUTCDay()];
  return `${value.getUTCFullYear()}년 ${value.getUTCMonth() + 1}월 ${value.getUTCDate()}일 (${weekday})`;
}
