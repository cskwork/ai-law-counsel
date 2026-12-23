import { describe, expect, it } from 'vitest';
import { formatAnswerText, markdownToPlainText } from '@/lib/chat/answer-text';

describe('markdownToPlainText', () => {
  it('앱 안에서만 열리는 cite: 링크와 마크다운 기호를 걷어 낸다', () => {
    const markdown = [
      '## 관련 법령',
      '- [근로기준법 시행규칙 제5조](cite:statute/근로기준법 시행규칙/5): **관할** 노동위원회',
      '> 기한을 확인하세요.',
      '[공단](https://www.klac.or.kr)',
    ].join('\n');
    expect(markdownToPlainText(markdown)).toBe([
      '관련 법령',
      '- 근로기준법 시행규칙 제5조: 관할 노동위원회',
      '기한을 확인하세요.',
      '공단 (https://www.klac.or.kr)',
    ].join('\n'));
  });

  it('표의 구분선만 지우고 내용은 남긴다', () => {
    expect(markdownToPlainText('| 구분 | 기한 |\n|---|:---:|\n| 재심 | 10일 |')).toBe('| 구분 | 기한 |\n| 재심 | 10일 |');
  });
});

describe('formatAnswerText', () => {
  it('참조 출처와 주소를 붙이고, 면책 문구가 없으면 넣는다', () => {
    const text = formatAnswerText('답변', [
      { type: 'law', name: '민법 제750조', identifier: '민법:750', url: 'https://www.law.go.kr/법령/민법' },
    ]);
    expect(text).toContain('참조 출처\n- [법령] 민법 제750조\n  https://www.law.go.kr/법령/민법');
    expect(text).toContain('정식 법률 자문이 아닙니다');
  });

  it('면책 문구를 두 번 넣지 않는다', () => {
    const text = formatAnswerText('이 답변은 AI 기반 법률 정보이며, 정식 법률 자문이 아닙니다.');
    expect(text.match(/법률 자문이 아닙니다/g)).toHaveLength(1);
  });
});
