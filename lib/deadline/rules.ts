/**
 * 법정 기한 규칙표
 * - 인용문(quote)은 국가법령정보센터 조문을 그대로 옮긴 것이다 (2026-12-23 /api/citation 응답으로 확인).
 * - 규칙을 추가할 때는 조문 원문을 먼저 확인하고, 기간·기산점이 조문에 적힌 것만 넣는다.
 */
import { normalizeArticleNumber } from '@/lib/law/article-number';

export type PeriodUnit = 'day' | 'week' | 'month' | 'year';

export interface Period {
  readonly value: number;
  readonly unit: PeriodUnit;
}

/** 기간 계산의 근거 법: 민사·행정은 민법, 형사 절차는 형사소송법 */
export type CountingLaw = 'civil' | 'criminal';

interface DeadlineRuleBase {
  readonly id: string;
  readonly title: string;
  /** 달력 앱 일정 등에 쓰는 할 일 이름 */
  readonly action: string;
  /** 날짜 입력 칸 이름 */
  readonly triggerLabel: string;
  readonly triggerHint: string;
  readonly lawName: string;
  readonly article: string;
  /** 조문 원문 그대로 */
  readonly quote: string;
  readonly cautions: readonly string[];
  readonly countingLaw: CountingLaw;
  /** 사용자가 아니라 상대방이 지급해야 하는 기한이면 그 상대방 (조사 포함) */
  readonly owedBy?: string;
}

/** 사유가 생긴 날부터 앞으로 세는 기한 */
export interface AfterRule extends DeadlineRuleBase {
  readonly direction: 'after';
  readonly period: Period;
}

/** 끝나는 날에서 거꾸로 세는 기한 (opens 전부터 closes 전까지) */
export interface BeforeRule extends DeadlineRuleBase {
  readonly direction: 'before';
  readonly opensMonthsBefore?: number;
  readonly closesMonthsBefore: number;
}

export type DeadlineRule = AfterRule | BeforeRule;

export interface DeadlineRuleGroup {
  readonly title: string;
  readonly rules: readonly DeadlineRule[];
}

const E_COMMERCE_LAW = '전자상거래 등에서의 소비자보호에 관한 법률';

export const DEADLINE_RULE_GROUPS: readonly DeadlineRuleGroup[] = [
  {
    title: '일터',
    rules: [
      {
        id: 'unfair-dismissal',
        direction: 'after',
        title: '부당해고 구제신청',
        action: '노동위원회 구제신청',
        triggerLabel: '해고된 날',
        triggerHint: '해고 통지서에 적힌 해고일을 넣으세요.',
        period: { value: 3, unit: 'month' },
        lawName: '근로기준법',
        article: '28',
        quote: '제1항에 따른 구제신청은 부당해고등이 있었던 날부터 3개월 이내에 하여야 한다.',
        cautions: ['사업장 규모에 따라 구제신청 규정이 적용되지 않을 수 있습니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'labor-review',
        direction: 'after',
        title: '중앙노동위원회 재심 신청',
        action: '중앙노동위원회 재심 신청',
        triggerLabel: '구제명령서·기각결정서를 통지받은 날',
        triggerHint: '우편물을 실제로 받은 날을 넣으세요.',
        period: { value: 10, unit: 'day' },
        lawName: '근로기준법',
        article: '31',
        quote: '구제명령서나 기각결정서를 통지받은 날부터 10일 이내에 중앙노동위원회에 재심을 신청할 수 있다.',
        cautions: ['이 기간이 지나면 지방노동위원회의 결정이 확정됩니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'labor-lawsuit',
        direction: 'after',
        title: '재심판정에 대한 행정소송',
        action: '재심판정 행정소송 제기',
        triggerLabel: '재심판정서를 송달받은 날',
        triggerHint: '우편물을 실제로 받은 날을 넣으세요.',
        period: { value: 15, unit: 'day' },
        lawName: '근로기준법',
        article: '31',
        quote: '재심판정서를 송달받은 날부터 15일 이내에 「행정소송법」의 규정에 따라 소(訴)를 제기할 수 있다.',
        cautions: ['이 기간이 지나면 재심판정이 확정됩니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'final-pay',
        direction: 'after',
        title: '퇴직 후 임금을 받아야 할 날',
        action: '퇴직 후 임금 지급 확인',
        triggerLabel: '퇴직한 날',
        triggerHint: '이 날부터 14일 안에 회사가 남은 임금을 지급해야 합니다.',
        period: { value: 14, unit: 'day' },
        lawName: '근로기준법',
        article: '36',
        quote: '그 지급 사유가 발생한 때부터 14일 이내에 임금, 보상금, 그 밖의 모든 금품을 지급하여야 한다.',
        cautions: ['특별한 사정이 있으면 회사와 근로자가 합의하여 지급일을 늦출 수 있습니다.'],
        countingLaw: 'civil',
        owedBy: '회사가',
      },
      {
        id: 'wage-claim',
        direction: 'after',
        title: '밀린 임금 청구 (소멸시효)',
        action: '밀린 임금 청구',
        triggerLabel: '임금을 받기로 한 날',
        triggerHint: '여러 달이 밀렸다면 가장 오래된 월급날을 넣으세요.',
        period: { value: 3, unit: 'year' },
        lawName: '근로기준법',
        article: '49',
        quote: '이 법에 따른 임금채권은 3년간 행사하지 아니하면 시효로 소멸한다.',
        cautions: ['월급마다 시효가 따로 진행됩니다. 청구나 소송으로 시효가 멈추는 경우는 계산에 넣지 않았습니다.'],
        countingLaw: 'civil',
      },
    ],
  },
  {
    title: '집과 가게',
    rules: [
      {
        id: 'lease-renewal',
        direction: 'before',
        title: '주택 전월세 계약갱신 요구',
        action: '주택 임대차 계약갱신 요구',
        triggerLabel: '임대차 계약이 끝나는 날',
        triggerHint: '계약서에 적힌 임대차 기간의 마지막 날을 넣으세요.',
        opensMonthsBefore: 6,
        closesMonthsBefore: 2,
        lawName: '주택임대차보호법',
        article: '6의3',
        quote: '임대인은 임차인이 제6조제1항 전단의 기간 이내에 계약갱신을 요구할 경우 정당한 사유 없이 거절하지 못한다.',
        cautions: [
          '제6조제1항 전단의 기간은 "임대차기간이 끝나기 6개월 전부터 2개월 전까지"입니다.',
          '갱신요구권은 한 번만 쓸 수 있고, 집주인이 거절할 수 있는 사유가 조문에 정해져 있습니다.',
        ],
        countingLaw: 'civil',
      },
      {
        id: 'lease-end-notice',
        direction: 'before',
        title: '주택 전월세를 끝내겠다는 통지',
        action: '주택 임대차 종료 통지',
        triggerLabel: '임대차 계약이 끝나는 날',
        triggerHint: '계약서에 적힌 임대차 기간의 마지막 날을 넣으세요.',
        closesMonthsBefore: 2,
        lawName: '주택임대차보호법',
        article: '6',
        quote: '임차인이 임대차기간이 끝나기 2개월 전까지 통지하지 아니한 경우에도 또한 같다.',
        cautions: ['이때까지 통지하지 않으면 전과 같은 조건으로 다시 임대차한 것으로 봅니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'shop-lease-renewal',
        direction: 'before',
        title: '상가 임대차 계약갱신 요구',
        action: '상가 임대차 계약갱신 요구',
        triggerLabel: '임대차 계약이 끝나는 날',
        triggerHint: '계약서에 적힌 임대차 기간의 마지막 날을 넣으세요.',
        opensMonthsBefore: 6,
        closesMonthsBefore: 1,
        lawName: '상가건물 임대차보호법',
        article: '10',
        quote: '임대인은 임차인이 임대차기간이 만료되기 6개월 전부터 1개월 전까지 사이에 계약갱신을 요구할 경우 정당한 사유 없이 거절하지 못한다.',
        cautions: ['최초 기간을 포함한 전체 임대차기간이 10년을 넘지 않는 범위에서만 요구할 수 있습니다.'],
        countingLaw: 'civil',
      },
    ],
  },
  {
    title: '소비와 손해배상',
    rules: [
      {
        id: 'online-refund',
        direction: 'after',
        title: '온라인 구매 청약철회 (환불)',
        action: '온라인 구매 청약철회',
        triggerLabel: '계약 서면과 물건 중 늦게 받은 날',
        triggerHint: '물건을 더 늦게 받았다면 물건을 받은 날을 넣으세요.',
        period: { value: 7, unit: 'day' },
        lawName: E_COMMERCE_LAW,
        article: '17',
        quote: '그 서면을 받은 때보다 재화등의 공급이 늦게 이루어진 경우에는 재화등을 공급받거나 재화등의 공급이 시작된 날부터 7일',
        cautions: [
          '물건이 광고나 계약 내용과 다르면 제17조제3항의 더 긴 기간이 적용될 수 있습니다.',
          '소비자 책임으로 물건이 훼손된 경우처럼 철회할 수 없는 사유가 조문에 정해져 있습니다.',
        ],
        countingLaw: 'civil',
      },
      {
        id: 'tort-damages',
        direction: 'after',
        title: '불법행위 손해배상 청구 (소멸시효)',
        action: '불법행위 손해배상 청구',
        triggerLabel: '손해와 가해자를 안 날',
        triggerHint: '사고를 당한 날과 다를 수 있습니다.',
        period: { value: 3, unit: 'year' },
        lawName: '민법',
        article: '766',
        quote: '그 손해 및 가해자를 안 날로부터 3년간 이를 행사하지 아니하면 시효로 인하여 소멸한다.',
        cautions: ['불법행위를 한 날부터 10년이 지나도 소멸합니다. 둘 중 먼저 오는 날을 확인하세요.'],
        countingLaw: 'civil',
      },
    ],
  },
  {
    title: '법원과 관공서',
    rules: [
      {
        id: 'payment-order',
        direction: 'after',
        title: '지급명령 이의신청',
        action: '지급명령 이의신청',
        triggerLabel: '지급명령을 송달받은 날',
        triggerHint: '법원 우편물을 실제로 받은 날을 넣으세요.',
        period: { value: 2, unit: 'week' },
        lawName: '민사소송법',
        article: '470',
        quote: '채무자가 지급명령을 송달받은 날부터 2주 이내에 이의신청을 한 때에는 지급명령은 그 범위안에서 효력을 잃는다.',
        cautions: ['법원이 늘려 줄 수 없는 불변기간입니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'civil-answer',
        direction: 'after',
        title: '민사소송 답변서 제출',
        action: '민사소송 답변서 제출',
        triggerLabel: '소장 부본을 송달받은 날',
        triggerHint: '법원 우편물을 실제로 받은 날을 넣으세요.',
        period: { value: 30, unit: 'day' },
        lawName: '민사소송법',
        article: '256',
        quote: '소장의 부본을 송달받은 날부터 30일 이내에 답변서를 제출하여야 한다.',
        cautions: ['공시송달로 받은 경우에는 이 규정이 적용되지 않습니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'civil-appeal',
        direction: 'after',
        title: '민사 판결 항소',
        action: '민사 판결 항소장 제출',
        triggerLabel: '판결서를 송달받은 날',
        triggerHint: '선고일이 아니라 판결서를 받은 날을 넣으세요.',
        period: { value: 2, unit: 'week' },
        lawName: '민사소송법',
        article: '396',
        quote: '항소는 판결서가 송달된 날부터 2주 이내에 하여야 한다.',
        cautions: ['법원이 늘려 줄 수 없는 불변기간입니다.'],
        countingLaw: 'civil',
      },
      {
        id: 'summary-order',
        direction: 'after',
        title: '약식명령 정식재판 청구',
        action: '약식명령 정식재판 청구',
        triggerLabel: '약식명령을 고지받은 날',
        triggerHint: '약식명령 등본을 받은 날을 넣으세요.',
        period: { value: 7, unit: 'day' },
        lawName: '형사소송법',
        article: '453',
        quote: '검사 또는 피고인은 약식명령의 고지를 받은 날로부터 7일 이내에 정식재판의 청구를 할 수 있다.',
        cautions: ['약식명령을 한 법원에 서면으로 제출해야 합니다.'],
        countingLaw: 'criminal',
      },
      {
        id: 'admin-appeal',
        direction: 'after',
        title: '행정심판 청구',
        action: '행정심판 청구',
        triggerLabel: '처분이 있음을 알게 된 날',
        triggerHint: '처분 통지서를 받은 날을 넣으세요.',
        period: { value: 90, unit: 'day' },
        lawName: '행정심판법',
        article: '27',
        quote: '행정심판은 처분이 있음을 알게 된 날부터 90일 이내에 청구하여야 한다.',
        cautions: ['처분이 있었던 날부터 180일이 지나도 청구하지 못합니다. 둘 중 먼저 오는 날을 확인하세요.'],
        countingLaw: 'civil',
      },
      {
        id: 'admin-suit',
        direction: 'after',
        title: '행정처분 취소소송',
        action: '행정처분 취소소송 제기',
        triggerLabel: '처분이 있음을 안 날',
        triggerHint: '행정심판을 거쳤다면 재결서 정본을 송달받은 날을 넣으세요.',
        period: { value: 90, unit: 'day' },
        lawName: '행정소송법',
        article: '20',
        quote: '취소소송은 처분등이 있음을 안 날부터 90일 이내에 제기하여야 한다.',
        cautions: ['처분이 있은 날부터 1년이 지나도 제기하지 못합니다. 둘 중 먼저 오는 날을 확인하세요.'],
        countingLaw: 'civil',
      },
    ],
  },
  {
    title: '상속',
    rules: [
      {
        id: 'inheritance',
        direction: 'after',
        title: '상속포기·한정승인',
        action: '상속포기 또는 한정승인 신고',
        triggerLabel: '상속이 시작된 것을 안 날',
        triggerHint: '보통 가족의 사망을 안 날입니다.',
        period: { value: 3, unit: 'month' },
        lawName: '민법',
        article: '1019',
        quote: '상속인은 상속개시있음을 안 날로부터 3월내에 단순승인이나 한정승인 또는 포기를 할 수 있다.',
        cautions: ['빚이 더 많다는 사실을 나중에 안 경우에는 제1019조제3항의 별도 기간이 적용될 수 있습니다.'],
        countingLaw: 'civil',
      },
    ],
  },
];

const ALL_RULES: readonly DeadlineRule[] = DEADLINE_RULE_GROUPS.flatMap((group) => group.rules);

export function findDeadlineRule(id: string | null | undefined): DeadlineRule | undefined {
  return ALL_RULES.find((rule) => rule.id === id);
}

const compact = (value: string): string => value.replace(/\s+/g, '');

/** 답변이 인용한 조문("법령명:조번호")에 기한 규칙이 있으면 돌려준다 */
export function rulesForStatute(identifier: string): DeadlineRule[] {
  const [lawName, article] = identifier.split(':');
  if (!lawName || !article) return [];
  const target = normalizeArticleNumber(article);
  return ALL_RULES.filter(
    (rule) => compact(rule.lawName) === compact(lawName) && normalizeArticleNumber(rule.article) === target,
  );
}
