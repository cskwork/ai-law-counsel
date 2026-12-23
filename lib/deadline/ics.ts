import { buildStatuteUrl } from '@/lib/citation/builder';
import { formatArticleLabel } from '@/lib/law/article-number';
import { addDays, type IsoDate } from './calculate';
import type { DeadlineRule } from './rules';

const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** RFC 5545: 한 줄은 75옥텟까지. 한글이 중간에서 잘리지 않게 글자 단위로 접는다 */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of Array.from(line)) {
    const size = encoder.encode(char).length;
    if (octets + size > MAX_LINE_OCTETS) {
      lines.push(current);
      current = ' ';
      octets = 1;
    }
    current += char;
    octets += size;
  }
  lines.push(current);
  return lines.join(CRLF);
}

/** 기한 마지막 날의 종일 일정 (7일 전·하루 전 알림 포함) */
export function buildDeadlineIcs(rule: DeadlineRule, lastDay: IsoDate, now: Date = new Date()): string {
  const compactDate = (date: IsoDate) => date.replace(/-/g, '');
  const statute = `${rule.lawName} ${formatArticleLabel(rule.article)}`;
  const description = [
    `근거: ${statute}`,
    rule.quote,
    buildStatuteUrl(rule.lawName, rule.article),
    '참고용 계산입니다. 정식 법률 자문이 아니며, 실제 기한은 관할 기관이나 전문가에게 확인하세요.',
  ].join('\n');

  const alarm = (days: number) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`${rule.action} 기한 ${days}일 전`)}`,
    `TRIGGER:-P${days}D`,
    'END:VALARM',
  ];

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ai-law-counsel//deadline//KO',
    'BEGIN:VEVENT',
    `UID:${rule.id}-${compactDate(lastDay)}@ai-law-counsel.vercel.app`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${compactDate(lastDay)}`,
    `DTEND;VALUE=DATE:${compactDate(addDays(lastDay, 1))}`,
    `SUMMARY:${escapeText(`[기한] ${rule.action}`)}`,
    `DESCRIPTION:${escapeText(description)}`,
    ...alarm(7),
    ...alarm(1),
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(foldLine).join(CRLF) + CRLF;
}
