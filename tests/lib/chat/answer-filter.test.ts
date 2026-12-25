import { describe, expect, it, vi } from 'vitest';
import { LAPSE_CORRECTION, NO_PRECEDENT_NOTICE, correctLapseClaim, createAnswerFilter } from '@/lib/chat/answer-filter';

function run(text: string, options: { read?: string[]; checkLapse?: boolean; size?: number } = {}): string {
  const emit = vi.fn();
  const filter = createAnswerFilter({
    emit,
    isReadPrecedent: (caseNumber) => (options.read ?? []).includes(caseNumber),
    checkLapse: options.checkLapse ?? false,
  });
  const size = options.size ?? 5;
  for (let index = 0; index < text.length; index += size) filter.push(text.slice(index, index + size));
  filter.flush();
  const shown = emit.mock.calls.map(([part]) => part).join('');
  expect(filter.text).toBe(shown);
  return shown;
}

describe('correctLapseClaim', () => {
  it.each([
    '진정·소송을 내면 시효가 중단됩니다.',
    '노동청에 신고하면 소멸시효 진행이 멈춥니다.',
    '진정을 접수하면 3년 시효가 정지됩니다.',
    '진정을 접수하면 소멸시효가 멈춰 걱정이 없습니다.',
    '진정을 접수하면 그날부터 시효는 더 이상 흐르지 않습니다.',
    '노동청에 신고하면 시효가 진행되지 않습니다.',
  ])('진정이나 신고로 시효가 멈춘다는 단정을 바로잡는다: %s', (sentence) => {
    expect(correctLapseClaim(sentence)).toBe(LAPSE_CORRECTION);
  });

  it.each([
    '진정만으로는 시효가 중단되지 않습니다.',
    '"진정 = 시효 중단"으로 알고 3년을 넘기는 것이 가장 위험합니다.',
    '소송을 내면 시효가 중단됩니다.',
    '진정 과정에서 회사가 체불을 인정하면 시효가 중단됩니다.',
    '진정을 내면 근로감독관이 조사합니다.',
    '진정과 별도로 소송을 내면 시효가 중단됩니다.',
    '진정만으로는 시효가 흐르지 않는다고 볼 수 없습니다.',
    '진정을 내도 시효는 흐르지 않는 것이 아니라 계속 진행됩니다.',
    '진정에는 시효를 중단하는 효력이 없습니다.',
    '진정은 시효 중단과 관계없습니다.',
  ])('맞는 문장은 건드리지 않는다: %s', (sentence) => {
    expect(correctLapseClaim(sentence)).toBe(sentence);
  });

  it('표 안의 틀린 칸만 바꾸고 표 모양을 지킨다', () => {
    expect(correctLapseClaim('| 진정 | 진정하면 시효가 중단됩니다 |\n')).toBe(`| 진정 | ${LAPSE_CORRECTION} |\n`);
  });
});

describe('createAnswerFilter', () => {
  it('거를 것이 없으면 글자 하나 바꾸지 않고, 문장이 끝나기 전에도 바로 내보낸다', () => {
    const text = '## 한눈에 보기\n1. 첫째 문장입니다. 둘째 **문장**\n\n| 가 | 나 |\n|---|---|\n끝';
    expect(run(text)).toBe(text);
    const emit = vi.fn();
    createAnswerFilter({ emit, isReadPrecedent: () => true, checkLapse: false }).push('아직 끝나지 않은 문');
    expect(emit).toHaveBeenCalledWith('아직 끝나지 않은 문');
  });

  it('두 문장으로 나뉜 틀린 단정도 바로잡고, 소송을 말한 문장은 둔다', () => {
    expect(run('1. 진정을 내세요. 그러면 시효가 중단됩니다.\n', { checkLapse: true })).toBe(`1. 진정을 내세요. ${LAPSE_CORRECTION}\n`);
    const right = '진정과 함께 소송을 내세요. 그러면 시효가 중단됩니다.';
    expect(run(right, { checkLapse: true })).toBe(right);
  });

  it('"관련 판례"에서 읽지 않은 판례만 뺀다', () => {
    const text = '## 관련 판례\n- [대법원 2024다326398](cite:precedent/2024다326398): 대항력이 사라진다.\n- [포항지원 2024가단111372](cite:precedent/2024가단111372): 사건명만 확인\n\n## 주의할 점\n끝';
    const shown = run(text, { read: ['2024다326398'] });
    expect(shown).toContain('2024다326398');
    expect(shown).not.toContain('2024가단111372');
    expect(shown).toContain('## 주의할 점\n끝');
  });

  it('읽은 판례가 하나도 없으면 머리말까지 지우고 없다고 한 줄로 밝힌다', () => {
    const text = '## 관련 판례\n아래는 사건명만 확인한 사례입니다.\n- [포항지원 2024가단111372](cite:precedent/2024가단111372)\n\n## 주의할 점\n끝';
    expect(run(text)).toBe(`## 관련 판례\n\n${NO_PRECEDENT_NOTICE}\n\n## 주의할 점\n끝`);
  });

  it('"관련 판례"로 답변이 끝나도 남은 글을 내보낸다', () => {
    const text = '## 관련 판례\n- 대법원 2024다326398 판결';
    expect(run(text, { read: ['2024다326398'] })).toBe(text);
  });
});
