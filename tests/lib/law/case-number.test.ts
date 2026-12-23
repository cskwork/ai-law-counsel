import { describe, expect, it } from 'vitest';
import { extractCaseNumber, pickPrecedentByCaseNumber } from '@/lib/law/case-number';
import type { PrecedentSearchItem } from '@/lib/law/types';

function item(caseNumber: string): PrecedentSearchItem {
  return {
    precedentId: `id-${caseNumber}`, caseNumber, caseName: '', judgmentDate: '', judgment: '',
    courtName: '', caseType: '', holding: '', summary: '',
  };
}

describe('판례 사건번호', () => {
  it('법원 이름이 붙은 표기에서 사건번호만 꺼낸다', () => {
    expect(extractCaseNumber('대법원 2023두54914')).toBe('2023두54914');
    expect(extractCaseNumber('대법원 2023 두 54914 판결')).toBe('2023두54914');
    expect(extractCaseNumber('대법원')).toBeUndefined();
  });

  it('번호가 정확히 같은 판례만 고르고, 없으면 첫 결과로 대신하지 않는다', () => {
    const items = [item('2023두549140'), item('2020다1, 2020다2')];
    expect(pickPrecedentByCaseNumber(items, '2020다2')?.precedentId).toBe('id-2020다1, 2020다2');
    expect(pickPrecedentByCaseNumber(items, '2023두54914')).toBeUndefined();
  });
});
