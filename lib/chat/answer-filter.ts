/**
 * 답변을 화면에 내보내기 전에 거르는 단계
 * - 지시문만으로는 답변마다 달라지는 두 가지를 코드로 막는다
 *   1) "진정이나 신고를 내면 시효가 멈춘다"는 틀린 문장 → 민법 제168조에 맞는 문장으로 바꾼다
 *   2) 사건명만 보고 읽지 않은 판례 → "관련 판례"에서 뺀다
 * - 그 밖의 글은 받은 즉시 그대로 내보낸다
 */

const FILING = /진정|신고|고소|고발/;
const LAPSE_STOPS = /시효[^.!?\n]{0,12}(?:중단|멈|정지|끊)/;
/** "시효가 흐르지 않는다"는 부정문처럼 보이지만 시효가 멈춘다는 단정이다 */
const NOT_RUNNING = /(?:더\s*이상\s*|더는\s*)?(?:흐르|흘러가|진행되|진행하)지\s*않/g;
/** 부정하거나, 의문이거나, 회사가 갚을 돈을 인정한 경우는 틀린 문장이 아니다 */
const NOT_A_CLAIM = /않|아니|아닌|안\s*(?:됩|되|돼|멈)|못|(?:효력|효과|수|사유|근거|관계|상관)[이가은는도]?\s*없|관계없|상관없|오해|착각|위험|여부|까|승인|인정|만으로는|만\s*해서는/;
/** 진정과 따로 소송 등을 하라는 말은 맞는 말이다 */
const SEPARATE_CLAIM = /(?:별도로|별개로|따로)[^.!?\n]{0,8}(?:소송|청구|가압류|압류|지급명령)/;
/** 앞 문장의 행동을 이어받는 말 */
const FOLLOWS = /^\s*(?:그러면|그럼|그렇게\s*하면|이렇게\s*하면|이\s*경우|이때)/;
const COURT_CLAIM = /소송|소장|청구|압류|지급명령|승인|인정/;

export const LAPSE_CORRECTION =
  '진정이나 신고만으로는 시효가 멈추지 않으므로, 3년이 지나기 전에 소송 같은 청구를 해야 합니다([민법 제168조](cite:statute/민법/168)).';

export const NO_PRECEDENT_NOTICE = '질문에 직접 맞는 판례는 찾지 못했습니다.';

const HEADING = /^#{1,6}\s/;
const PRECEDENT_HEADING = /^#{1,6}\s*(?:\d+[.)]\s*)?관련\s*판례/;
const CASE_NUMBER = /\d{2,4}[가-힣]{1,3}\d{2,}/g;

/** 시효가 멈춘다고 단정하는 문장인지 */
function saysLapseStops(sentence: string): boolean {
  const plain = sentence.replace(NOT_RUNNING, '멈추');
  return LAPSE_STOPS.test(plain) && !NOT_A_CLAIM.test(plain);
}

/** 시효에 관한 틀린 단정이면 바른 문장으로 바꾼다 */
export function correctLapseClaim(sentence: string): string {
  if (!FILING.test(sentence) || !saysLapseStops(sentence) || SEPARATE_CLAIM.test(sentence)) return sentence;
  if (sentence.trimStart().startsWith('|')) {
    return sentence.split('|').map((cell) => {
      const fixed = correctLapseClaim(cell);
      return fixed === cell ? cell : ` ${fixed.trim()} `;
    }).join('|');
  }
  const [, lead, tail] = sentence.match(/^(\s*(?:[-*]\s+|>\s*)?)[\s\S]*?(\s*)$/) ?? ['', '', ''];
  return `${lead}${LAPSE_CORRECTION}${tail}`;
}

/** "진정을 내세요. 그러면 시효가 중단됩니다."처럼 두 문장으로 나뉜 틀린 단정 */
function continuesLapseClaim(previous: string, sentence: string): boolean {
  return FILING.test(previous) && !COURT_CLAIM.test(previous)
    && FOLLOWS.test(sentence) && saysLapseStops(sentence) && !COURT_CLAIM.test(sentence);
}

/** "관련 판례" 본문에서 읽지 않은 판례 줄을 뺀다 */
function keepReadPrecedents(section: string, isRead: (caseNumber: string) => boolean): string {
  const caseNumbers = (text: string): string[] => text.match(CASE_NUMBER) ?? [];
  if (caseNumbers(section).every(isRead)) return section;

  const kept = section.split('\n').filter((line) => {
    const cited = caseNumbers(line);
    return cited.length === 0 || cited.some(isRead);
  });
  // 읽은 판례가 하나도 남지 않으면 "아래는 참고 사례입니다" 같은 머리말도 뜻을 잃는다
  return kept.some((line) => caseNumbers(line).length > 0) ? kept.join('\n') : `\n${NO_PRECEDENT_NOTICE}\n\n`;
}

export interface AnswerFilterOptions {
  readonly emit: (text: string) => void;
  readonly isReadPrecedent: (caseNumber: string) => boolean;
  /** 임금·퇴직금 질문처럼 시효 문장을 확인해야 하는지 (문장이 끝날 때까지 기다렸다가 내보낸다) */
  readonly checkLapse: boolean;
}

export interface AnswerFilter {
  push(text: string): void;
  /** 붙잡아 둔 나머지를 내보낸다 */
  flush(): void;
  /** 지금까지 내보낸 글 전체 */
  readonly text: string;
}

export function createAnswerFilter({ emit, isReadPrecedent, checkLapse }: AnswerFilterOptions): AnswerFilter {
  let sent = '';
  let outbox = '';
  let pending = '';
  let atLineStart = true;
  /** "관련 판례" 본문. 이 항목이 끝나야 읽은 판례만 남길 수 있다 */
  let precedentBody: string | undefined;

  const send = (text: string) => {
    outbox += text;
  };
  const deliver = () => {
    if (!outbox) return;
    sent += outbox;
    emit(outbox);
    outbox = '';
  };
  let previous = '';
  const correct = (text: string) => {
    if (!checkLapse) return text;
    const split = continuesLapseClaim(previous, text);
    previous = text;
    return split ? `${text.match(/^\s*/)?.[0] ?? ''}${LAPSE_CORRECTION}${text.match(/\s*$/)?.[0] ?? ''}` : correctLapseClaim(text);
  };
  const closePrecedents = () => {
    if (precedentBody === undefined) return;
    send(keepReadPrecedents(precedentBody, isReadPrecedent));
    precedentBody = undefined;
  };

  /** 한 문장 또는 한 줄 */
  const take = (unit: string) => {
    if (atLineStart && HEADING.test(unit)) {
      closePrecedents();
      send(unit);
      if (PRECEDENT_HEADING.test(unit)) precedentBody = '';
    } else if (precedentBody !== undefined) {
      precedentBody += correct(unit);
    } else {
      send(correct(unit));
    }
    atLineStart = unit.endsWith('\n');
  };

  /** 줄바꿈까지, 제목이 아닌 줄은 문장 끝까지를 한 단위로 떼어 낸다 */
  const nextUnit = (): string | undefined => {
    const newline = pending.indexOf('\n');
    const heading = atLineStart && pending.startsWith('#');
    const sentence = heading ? -1 : pending.search(/[.!?](?=\s)/);
    const end = newline >= 0 && (sentence < 0 || newline <= sentence + 1) ? newline : sentence;
    return end < 0 ? undefined : pending.slice(0, end + 1);
  };

  return {
    push(text) {
      pending += text;
      for (let unit = nextUnit(); unit !== undefined; unit = nextUnit()) {
        pending = pending.slice(unit.length);
        take(unit);
      }
      // 확인할 것이 없는 글은 문장이 끝나기를 기다리지 않는다
      if (pending && !checkLapse && precedentBody === undefined && !(atLineStart && pending.startsWith('#'))) {
        send(pending);
        pending = '';
        atLineStart = false;
      }
      deliver();
    },
    flush() {
      if (pending) take(pending);
      pending = '';
      closePrecedents();
      deliver();
    },
    get text() {
      return sent;
    },
  };
}
