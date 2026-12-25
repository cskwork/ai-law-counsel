/**
 * 답변 마크다운을 화면에 그리기 직전에 다듬는다 (저장·복사하는 원문은 건드리지 않는다)
 * - 어디에 적힌 조문이든 눌러서 원문을 볼 수 있게 인용 링크로 바꾼다
 * - 상담 기관 전화번호를 전화 링크로 바꾼다
 * - 한글 조사가 바로 붙은 볼드가 별표(**)째 보이지 않게 한다
 */
import { formatProvisionLabel, normalizeArticleNumber } from '@/lib/law/article-number';
import { sanitizeContent } from '@/lib/utils/sanitize-content';

/** 링크로 바꿀 수 있는 법령 이름. 답변이 인용 링크로 쓴 법령은 여기에 없어도 알아본다 */
const COMMON_LAWS = [
  '민법', '상법', '형법', '민사소송법', '민사집행법', '형사소송법', '소액사건심판법', '행정심판법', '행정소송법', '이자제한법',
  '근로기준법', '근로자퇴직급여 보장법', '최저임금법', '임금채권보장법', '노동위원회법', '고용보험법', '산업재해보상보험법', '산업안전보건법',
  '기간제 및 단시간근로자 보호 등에 관한 법률', '남녀고용평등과 일ㆍ가정 양립 지원에 관한 법률',
  '주택임대차보호법', '상가건물 임대차보호법', '임차권등기명령 절차에 관한 규칙', '부동산등기법', '주민등록법', '공동주택관리법',
  '전세사기피해자 지원 및 주거안정에 관한 특별법',
  '전자상거래 등에서의 소비자보호에 관한 법률', '소비자기본법', '약관의 규제에 관한 법률', '할부거래에 관한 법률',
  '도로교통법', '교통사고처리 특례법', '자동차손해배상 보장법', '개인정보 보호법', '국세기본법',
];

const HOTLINES: readonly { number: string; owner: RegExp }[] = [
  { number: '1350', owner: /고용노동|노동부|노동청/ },
  { number: '132', owner: /법률구조/ },
  { number: '112', owner: /경찰/ },
  { number: '1366', owner: /여성긴급/ },
  { number: '109', owner: /자살|정신건강/ },
  { number: '1372', owner: /소비자/ },
  { number: '119', owner: /소방|응급|구급/ },
];

/** 링크, 코드, 주소는 다시 바꾸지 않는다 */
const PROTECTED = '```[\\s\\S]*?(?:```|$)|`[^`\\n]*`|\\[[^\\]\\n]*\\]\\([^)\\n]*\\)|https?:\\/\\/\\S+';
const PROVISION = '(?:제\\s*(\\d+)\\s*조(?:\\s*의\\s*(\\d+))?(?:\\s*제\\s*(\\d+)\\s*항)?(?:\\s*제\\s*\\d+\\s*호)?|(별표\\s*\\d+(?:\\s*의\\s*\\d+)?))';
/** "민법 제168조·제174조"처럼 법령 이름을 한 번만 적고 이어 쓴 조문 */
const MORE = '((?:\\s*(?:[·ㆍ,]|및|와|과)\\s*제\\s*\\d+\\s*조(?:\\s*의\\s*\\d+)?(?:\\s*제\\s*\\d+\\s*항)?(?:\\s*제\\s*\\d+\\s*호)?)*)';
const PARAGRAPH = /제\s*(\d+)\s*항/;
const DECREE = /\s*(시행령|시행규칙)$/;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** 답변이 인용 링크로 쓴 법령 이름 */
function citedLawNames(content: string): string[] {
  return Array.from(content.matchAll(/\(cite:statute\/([^/)]+)/g), (match) => safeDecode(match[1]).trim());
}

/** "근로기준법 제28조제2항", "같은 법 제10조", "시행령 별표 1"을 인용 링크로 바꾼다 */
export function linkStatutes(content: string): string {
  const names = Array.from(new Set([...citedLawNames(content), ...COMMON_LAWS]))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((name) => escapeRegExp(name).replace(/\s+/g, '\\s*').replace(/[ㆍ·]/g, '[ㆍ·]'));
  const law = `「?((?:${names.join('|')})(?:\\s?(?:시행령|시행규칙))?|같은\\s?법(?:\\s?(?:시행령|시행규칙))?|시행령|시행규칙)」?`;
  const pattern = new RegExp(`(${PROTECTED})|(^|[^가-힣])(\\*\\*${law}\\*\\*|${law})(\\s*)${PROVISION}${MORE}`, 'gm');
  const citeUrl = (name: string, provision: string, paragraph?: string): string =>
    `cite:statute/${encodeURIComponent(name)}/${encodeURIComponent(provision.replace('-', '의'))}${paragraph ? `/${paragraph}` : ''}`;

  // 한 법령만 인용한 답변이면, 그 법령을 말하기 전에 나온 "시행령"도 어느 법의 것인지 알 수 있다
  const bases = Array.from(new Set(citedLawNames(content).map((name) => name.replace(DECREE, ''))));
  let lastLaw = bases.length === 1 ? bases[0] : undefined;
  return content.replace(pattern, (match: string, ...groups: (string | undefined)[]) => {
    const [kept, before = '', written = '', boldName, plainName, , article, branch, paragraph, appendix, more = ''] = groups;
    if (kept) {
      const cited = kept.match(/\(cite:statute\/([^/)]+)/)?.[1];
      if (cited) lastLaw = safeDecode(cited).trim();
      // 답변이 직접 쓴 인용 링크도, 글자에 적힌 항에서 열리게 한다
      const link = match.match(/^\[([^\]]*)\]\((cite:statute\/[^/)]+\/[^/)]+)\)$/);
      const linkedParagraph = link?.[1].match(PARAGRAPH)?.[1];
      return link && linkedParagraph ? `[${link[1]}](${link[2]}/${linkedParagraph})` : match;
    }

    let name = (boldName ?? plainName ?? '').trim();
    if (/^(?:같은\s?법|시행령|시행규칙)/.test(name)) {
      // 앞에서 말한 법령이 없으면 무엇을 가리키는지 알 수 없다
      if (!lastLaw) return match;
      const decree = name.match(DECREE)?.[1] ?? name.match(/^시행(?:령|규칙)/)?.[0];
      name = `${lastLaw.replace(DECREE, '')}${decree ? ` ${decree}` : ''}`;
    }
    lastLaw = name;

    const provision = appendix ? appendix.replace(/\s+/g, '') : normalizeArticleNumber(branch ? `${article}의${branch}` : article ?? '');
    if (!provision || !formatProvisionLabel(provision)) return match;
    const label = `${written.replace(/\*\*/g, '')}${match.slice(before.length + written.length, match.length - more.length)}`;
    const others = more.replace(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?(?:\s*제\s*(\d+)\s*항)?(?:\s*제\s*\d+\s*호)?/g,
      (other: string, number: string, sub?: string, item?: string) =>
        `[${other}](${citeUrl(name, sub ? `${number}-${sub}` : number, item)})`);
    return `${before}[${label}](${citeUrl(name, provision, paragraph)})${others}`;
  });
}

/** 같은 줄에 기관 이름이 있는 대표 번호와, 하이픈이 있는 전화번호를 전화 링크로 바꾼다 */
export function linkPhones(content: string): string {
  const numbers = HOTLINES.map((hotline) => hotline.number).sort((a, b) => b.length - a.length).join('|');
  const pattern = new RegExp(
    `(${PROTECTED})|(^|[^\\d\\-.,제])(?:(0\\d{1,2}-\\d{3,4}-\\d{4}|1[5-8]\\d{2}-\\d{4})|(${numbers}))(?![\\d]|[-.,]\\d|\\s*(?:원|만|천|조|항|호|명|일|개|건|년|월|주|시간|%|세))`,
    'g',
  );
  return content.split('\n').map((line) =>
    line.replace(pattern, (match: string, kept?: string, before = '', phone?: string, hotline?: string) => {
      if (kept) return match;
      if (hotline && !HOTLINES.find((item) => item.number === hotline)?.owner.test(line)) return match;
      const number = phone ?? hotline ?? '';
      return `${before}[${number}](tel:${number})`;
    })).join('\n');
}

/** 보이지 않는 글자(word joiner). 문장 부호 옆 볼드 표시를 마크다운 해석기가 알아보게 한다 */
const JOINER = '\u2060';
const WORD_EDGE = new RegExp('[\\p{L}\\p{N}]', 'u');

/**
 * "**"가 글자로 보이지 않게 한다
 * - CommonMark는 **"한 달 치"**이므로 처럼 부호 뒤에 조사가 붙은 볼드를 닫지 못한다
 * - 짝이 없는 "**"는 지운다
 */
export function repairBold(content: string): string {
  let inCode = false;
  return content.split('\n').map((line) => {
    if (line.trimStart().startsWith('```')) inCode = !inCode;
    if (inCode || line.includes('`') || !line.includes('**')) return line;

    const parts = line.split('**');
    if (parts.length % 2 === 0) {
      const last = parts.pop() ?? '';
      parts[parts.length - 1] += last;
    }
    return parts.map((part, index, all) => {
      if (index % 2 === 0) return part;
      const text = part.trim();
      if (!text) return part;
      const touchesBefore = WORD_EDGE.test(all[index - 1].slice(-1));
      const touchesAfter = WORD_EDGE.test((all[index + 1] ?? '').charAt(0));
      const open = touchesBefore && !WORD_EDGE.test(text[0]) ? JOINER : '';
      const close = touchesAfter && !WORD_EDGE.test(text.slice(-1)) ? JOINER : '';
      return `**${open}${text}${close}**`;
    }).join('');
  }).join('\n');
}

export function prepareAnswerMarkdown(content: string): string {
  return repairBold(linkPhones(linkStatutes(sanitizeContent(content))));
}
