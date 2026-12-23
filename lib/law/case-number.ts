import type { PrecedentSearchItem } from '@/lib/law/types';

const CASE_NUMBER = /\d{2,4}[가-힣]{1,3}\d+/;

/** "대법원 2023두54914"처럼 앞뒤에 다른 말이 붙은 표기에서 사건번호만 꺼낸다 */
export function extractCaseNumber(value: string): string | undefined {
  return value.replace(/\s+/g, '').match(CASE_NUMBER)?.[0];
}

/** 검색 결과 중 사건번호가 같은 판례만 고른다 ("2020다1, 2020다2"처럼 병합된 사건 포함) */
export function pickPrecedentByCaseNumber(
  items: readonly PrecedentSearchItem[],
  caseNumber: string,
): PrecedentSearchItem | undefined {
  return items.find((item) =>
    item.caseNumber.split(/[,\s]+/).includes(caseNumber));
}
