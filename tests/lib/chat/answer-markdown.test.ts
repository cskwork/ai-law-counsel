import { describe, expect, it } from 'vitest';
import { linkPhones, linkStatutes, prepareAnswerMarkdown, repairBold } from '@/lib/chat/answer-markdown';

/** 링크를 읽기 쉽게 풀어 [글자, 주소]로 돌려준다 */
function links(markdown: string): [string, string][] {
  return Array.from(markdown.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g), (match) => [match[1], decodeURIComponent(match[2])]);
}

describe('linkStatutes', () => {
  it('할 일 목록에 적힌 조문도 항 번호까지 묶어 인용 링크로 바꾼다', () => {
    expect(links(linkStatutes('3. 등기 후에 이사하세요 — 주택임대차보호법 제3조의3 제5항.'))).toEqual([
      ['주택임대차보호법 제3조의3 제5항', 'cite:statute/주택임대차보호법/3의3/5'],
    ]);
  });

  it('이미 링크인 조문과 코드는 그대로 둔다', () => {
    const text = '[근로기준법 제28조](cite:statute/근로기준법/28) `민법 제1조`';
    expect(linkStatutes(text)).toBe(text);
  });

  it('볼드로 쓴 법령명 뒤의 조문도 링크로 바꾼다', () => {
    expect(linkStatutes('**근로기준법** 제28조제2항에')).toMatch(/^\[근로기준법 제28조제2항\]\(cite:statute\/.+\/28\/2\)에$/);
  });

  it('답변이 직접 쓴 인용 링크에도 글자에 적힌 항을 붙인다', () => {
    expect(links(linkStatutes('[주택임대차보호법 제3조의3 제5항](cite:statute/주택임대차보호법/3의3)'))).toEqual([
      ['주택임대차보호법 제3조의3 제5항', 'cite:statute/주택임대차보호법/3의3/5'],
    ]);
  });

  it('법령 이름을 한 번만 적고 이어 쓴 조문도 모두 링크로 바꾼다', () => {
    expect(links(linkStatutes('민법 제168조·제174조 제1항 및 제170조를 보세요. 계약서 제3조'))).toEqual([
      ['민법 제168조', 'cite:statute/민법/168'],
      ['제174조 제1항', 'cite:statute/민법/174/1'],
      ['제170조', 'cite:statute/민법/170'],
    ]);
  });

  it('"같은 법"과 "시행령"은 바로 앞에서 말한 법령으로 푼다', () => {
    expect(links(linkStatutes('근로기준법 제37조·시행령 제17조, 같은 법 제36조, 같은 법 시행령 별표 1'))).toEqual([
      ['근로기준법 제37조', 'cite:statute/근로기준법/37'],
      ['시행령 제17조', 'cite:statute/근로기준법 시행령/17'],
      ['같은 법 제36조', 'cite:statute/근로기준법/36'],
      ['같은 법 시행령 별표 1', 'cite:statute/근로기준법 시행령/별표1'],
    ]);
  });

  it('법령을 알 수 없는 조문(계약서 조항 등)은 링크로 만들지 않는다', () => {
    const text = '계약서 제3조와 시행령 제2조, 다른방법 제1조';
    expect(linkStatutes(text)).toBe(text);
  });

  it('한 법령만 인용한 답변에서는 앞에 나온 "시행령"도 그 법령의 것으로 푼다', () => {
    const text = '| 시행령 별표 1 |\n[근로기준법 제11조](cite:statute/근로기준법/11)';
    expect(links(linkStatutes(text))[0]).toEqual(['시행령 별표 1', 'cite:statute/근로기준법 시행령/별표1']);
  });

  it('목록에 없는 법령도 답변이 인용한 적이 있으면 알아본다', () => {
    const text = '[가상 특별법 제2조](cite:statute/가상 특별법/2) 가상 특별법 제5조';
    expect(links(linkStatutes(text))[1]).toEqual(['가상 특별법 제5조', 'cite:statute/가상 특별법/5']);
  });
});

describe('linkPhones', () => {
  it('기관 이름과 함께 적힌 번호를 전화 링크로 바꾼다', () => {
    const text = '고용노동부 상담센터 **1350**, 무료 법률상담은 대한법률구조공단(국번 없이 132)';
    expect(links(linkPhones(text))).toEqual([['1350', 'tel:1350'], ['132', 'tel:132']]);
  });

  it('금액, 조문 번호, 날짜는 전화번호로 보지 않는다', () => {
    const text = '대한법률구조공단에 132만 원, 제132조, 132,000원, 1132번';
    expect(linkPhones(text)).toBe(text);
  });

  it('기관 이름이 없는 줄의 숫자는 그대로 둔다', () => {
    expect(linkPhones('합계 1350')).toBe('합계 1350');
  });
});

describe('repairBold', () => {
  it('따옴표나 괄호로 끝나는 볼드에 조사가 붙어도 별표가 보이지 않게 한다', () => {
    expect(repairBold('대략 **"1년 근무당 한 달 치 임금"**이므로')).toBe('대략 **"1년 근무당 한 달 치 임금"\u2060**이므로');
    expect(repairBold('**관할 지역고용노동청(근로감독관)에 진정(체불 신고)**을')).toBe('**관할 지역고용노동청(근로감독관)에 진정(체불 신고)\u2060**을');
  });

  it('짝이 없는 별표는 지우고, 평범한 볼드는 그대로 둔다', () => {
    expect(repairBold('**중요** 끝나지 않은 **말')).toBe('**중요** 끝나지 않은 말');
  });
});

describe('prepareAnswerMarkdown', () => {
  it('볼드 안의 조문과 전화번호도 함께 처리한다', () => {
    const result = prepareAnswerMarkdown('**근로기준법 제28조(구제신청)**는 고용노동부 **1350**에');
    expect(links(result).map(([label]) => label)).toEqual(['근로기준법 제28조', '1350']);
    expect(result).toContain(')\u2060**에');
  });
});
