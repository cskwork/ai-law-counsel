/**
 * 자주 묻고, 틀리면 권리를 잃는 주제
 * - 화면은 질문을 접수하자마자 brief를 보여 준다 (LLM 답변을 기다리지 않는다)
 * - 서버는 같은 내용을 LLM에게 확정 사항으로 주고, reads의 자료를 답변 전에 미리 읽는다
 * - 문장은 국가법령정보센터 원문으로 확인한 것만 넣는다 (2026-12-25 확인).
 *   근로기준법 시행령 별표 1은 2026. 12. 7. 개정본에 제23조제1항과 제28조가 없다.
 *   대법원 2024다326398은 2019. 3. 12. 신청, 2019. 4. 8. 등기 사건이다.
 *   시행령 제7조의2는 평균 인원(제1항)보다 날마다 센 결과(제2항)를 앞세운다. 5명에 못 미친 날이 절반 미만이면
 *   적용하고 절반 이상이면 적용하지 않으므로, 5명 이상이던 날이 절반을 넘는지만 보면 된다.
 *   주휴일에 쉰 근로자를 날마다 센 수에서 빼는 것은 대법원 2020도16228이다.
 *   고용노동부 답변(근로기준정책과-6050과 같은 내용): 통상 근로자와 달리 특정 요일에만 나오는 근로자는 그 요일에만,
 *   휴직·병가 중인 근로자는 매일 센다. 통상 근로자는 근무표에 따라 쉬는 날에도 센다. 그래서 요일별로 쉬는 정규 직원이 있으면 1350에 묻게 한다.
 */

export interface TopicContact {
  readonly name: string;
  readonly number: string;
}

/** 답변 전에 미리 실행할 도구 호출 */
export interface TopicRead {
  readonly tool: 'get_law_detail' | 'get_precedent_detail';
  readonly args: Readonly<Record<string, unknown>>;
}

export interface LegalTopic {
  readonly id: 'deposit' | 'severance' | 'wage' | 'dismissal';
  readonly title: string;
  readonly matches: (question: string) => boolean;
  /** 가장 먼저 알아야 할 한 가지 (마크다운) */
  readonly lead: string;
  /** 이어서 확인할 것 (마크다운) */
  readonly points: readonly string[];
  readonly contacts: readonly TopicContact[];
  /** 바로 열 수 있는 기한 계산 */
  readonly deadlineRuleId?: string;
  readonly reads: readonly TopicRead[];
}

/** 한 질문에 함께 보여 주는 최대 주제 수 */
const MAX_TOPICS = 2;

const LABOR_OFFICE: TopicContact = { name: '고용노동부 고객상담센터', number: '1350' };
const LEGAL_AID: TopicContact = { name: '대한법률구조공단', number: '132' };

/** "안 줘요", "안줌니다", "못 받았어요", "밀렸어요"처럼 돈을 받지 못한 상황 */
const UNPAID = /못|안\s*[주줘줬준줌줍돌]|않|체불|미지급|밀[려렸린]|떼[이였먹]|돌려\s*받|돌려\s*주|반환|시효|진정/;

/**
 * 회사가 아니라 고용보험·산재보험·지자체 등이 주는 급여. 신청 기한이 임금과 다르다
 * (예: 고용보험법 제70조제2항 육아휴직 급여, 제48조 실업급여)
 */
const BENEFIT_PAY = /(?:휴직|휴가|휴업|단축|실업|구직|훈련|출산|유산|사산|요양|재활|장해|장애|유족|간병|상병|연금|퇴직|생계|의료|주거|교육|해산|장제|보험|보장|수급|긴급|복지)\s*(?:급여|수당)/g;
/** 회사가 임금을 주지 않는 것이 당연할 수 있는 상황 */
const ON_LEAVE = /휴직|육휴|휴업|육아|출산|임신|산재|산업재해|요양/;
/** 급여라고만 적으면 임금이 아닐 수 있는 상황 */
const BENEFIT_CONTEXT = /실업|구직|고용센터|수급자|수급권|기초생활|보험공단|근로복지공단/;
const WAGE = '(?:임금|월급|(?:알바|아르바이트)\\s*비(?!용)|주휴\\s*수당|야근\\s*수당)';
/** 급여 이야기와 섞여 있어도 회사가 줄 임금이 밀렸다고 분명히 말한 문장 */
const CLEAR_ARREARS = new RegExp(`${WAGE}[^.?!\\n]{0,20}(?:체불|미지급|밀[려렸린]|떼[이였먹])|(?:체불|미지급|밀린|떼인)[^.?!\\n]{0,6}${WAGE}`);
const WAGE_REFUSED = new RegExp(`${WAGE}[^.?!\\n]{0,12}안\\s*(?:주|줘|줬|준|줌|줍)`);

/**
 * "급여"는 보험과 복지에서도 쓰는 말이라, 회사가 주는 돈이라는 단서가 있을 때만 임금으로 본다.
 * 보험·복지 급여 이름을 빠짐없이 적을 수는 없으므로, 앞말이 급여의 이름일 수 있으면("부모급여") 세지 않는다
 */
const PLAIN_PAY = /(?:^|[.,?!\n]|에서|[가은는도을를한데서고후]\s|[님장]이\s|째|달|\d\s*월|월분|[달월]\s*치|밀린|체불|미지급|떼인|못\s*받은|회사|직장|알바|아르바이트)\s*급여/;
const WORK_SIGNAL = /회사|직장|사장|사업주|고용주|업체|가게|매장|식당|공장|학원|점장|원장|대표|알바|아르바이트|근무|일한|일했|[달월]\s*째|체불|미지급|밀[려렸린]/;
/** 회사가 아닌 곳에 신청해서 받는 급여라는 단서 */
const APPLIED_FOR = /신청|고용보험|건강보험|(?:정부|나라|구청|시청|군청|주민센터|복지부)에서/;

function isEmployerPay(text: string): boolean {
  return PLAIN_PAY.test(text) && WORK_SIGNAL.test(text) && !APPLIED_FOR.test(text);
}

/** 돈 자체가 아니라 명세서나 압류 이야기 */
const ABOUT_PAY = /(?:임금|월급|급여)[을를이가]?\s*(?:명세|가?압류)/g;

/** 회사에서 받을 임금을 못 받은 질문인지. 헷갈리면 틀린 기한을 보여 주지 않도록 안내를 띄우지 않는다 */
function isUnpaidWage(asked: string): boolean {
  const question = asked.replace(ABOUT_PAY, '.');
  // 보험 급여 이름은 문장이 끊긴 것으로 보아 앞뒤 말과 이어 읽지 않는다
  const text = question.replace(BENEFIT_PAY, '.');
  if (ON_LEAVE.test(question)) return CLEAR_ARREARS.test(text);
  if (text !== question || BENEFIT_CONTEXT.test(question)) return CLEAR_ARREARS.test(text) || WAGE_REFUSED.test(text);
  return (new RegExp(WAGE).test(text) || isEmployerPay(text)) && UNPAID.test(text);
}

const CLAIM_LAPSE =
  '**노동청에 진정이나 신고만 해서는 시효가 멈추지 않습니다.** 시효를 멈추는 것은 소송 같은 청구, 압류·가압류·가처분, 회사가 줄 돈이 있다고 인정하는 것(승인)입니다([민법 제168조](cite:statute/민법/168)).';

/** 주택임대차보호법이 적용되지 않는 보증금 */
const NOT_A_HOME = /상가|점포|가맹|대리점|입찰|공탁|렌터카|렌트카/;
/** 못 받은 것이 보증금이 아니라 대출인 질문 */
const LOAN_REFUSED = /(?:보증금\s*)?대출[을이도은]?\s*(?:못\s*받|안\s*(?:나|되|돼)|거절)/g;

function isUnreturnedDeposit(question: string): boolean {
  const text = question.replace(LOAN_REFUSED, '.');
  return !NOT_A_HOME.test(text) && (/임차권\s*등기/.test(text) || (/보증금/.test(text) && UNPAID.test(text)));
}

/** 해고를 당한 사람이 아니라 하려는 사람의 질문 */
const EMPLOYER_ASKING = /(?:직원|종업원|알바생?|아르바이트생?|근로자)(?:을|를)?\s*해고(?:하려면|하고\s*싶|할\s*때|할\s*수\s*있|해도\s*되)/;

const TOPICS: readonly LegalTopic[] = [
  {
    id: 'deposit',
    title: '보증금을 못 받았을 때 먼저 확인할 것',
    matches: isUnreturnedDeposit,
    lead: '**임차권등기가 끝난 것을 확인하기 전에는 이사도 전출신고도 하지 마세요.** 신청만 해 둔 상태에서 집을 비우면 보증금을 지켜 주던 권리(대항력)가 사라집니다([대법원 2024다326398](cite:precedent/2024다326398)).',
    points: [
      '계약이 끝났는데 보증금을 못 받았다면, 집이 있는 지역의 법원에 임차권등기명령을 신청할 수 있습니다([주택임대차보호법 제3조의3](cite:statute/주택임대차보호법/3의3)).',
      '신청한 날 바로 끝나지 않습니다. 위 판결의 사건에서는 신청부터 등기까지 27일이 걸렸습니다. 이사 날이 가깝다면 날짜를 미룰 수 있는지부터 알아보세요.',
      '먼저 나가야 한다면, 짐을 빼거나 주소를 옮기기 전에 대한법률구조공단에 방법을 물어보세요.',
    ],
    contacts: [LEGAL_AID],
    reads: [
      { tool: 'get_law_detail', args: { lawName: '주택임대차보호법', articles: ['3', '3의2', '3의3'] } },
      { tool: 'get_precedent_detail', args: { precedentId: '605771' } },
    ],
  },
  {
    id: 'severance',
    title: '퇴직금을 못 받았을 때 먼저 확인할 것',
    matches: (question) => /퇴직\s*[금끔]/.test(question) && UNPAID.test(question),
    lead: '**퇴직하고 14일이 지나도 퇴직금을 못 받았다면 고용노동부 1350에 전화해 신고 방법을 물어보세요.** 회사는 14일 안에 퇴직금을 줘야 합니다([근로자퇴직급여 보장법 제9조](cite:statute/근로자퇴직급여 보장법/9)).',
    points: [
      '퇴직금은 1년 일할 때마다 30일분 이상의 평균임금입니다([근로자퇴직급여 보장법 제8조](cite:statute/근로자퇴직급여 보장법/8)). 3년을 일했다면 90일분 이상입니다.',
      '받을 권리는 **퇴직한 다음 날부터** 3년이 지나면 사라집니다([근로자퇴직급여 보장법 제10조](cite:statute/근로자퇴직급여 보장법/10)). 회사가 돈을 줘야 하는 14일을 더해서 세면 안 됩니다([대법원 2001다24051](cite:precedent/2001다24051)).',
      CLAIM_LAPSE,
    ],
    contacts: [LABOR_OFFICE, LEGAL_AID],
    reads: [
      { tool: 'get_law_detail', args: { lawName: '근로자퇴직급여 보장법', articles: ['4', '8', '9', '10'] } },
      { tool: 'get_law_detail', args: { lawName: '민법', articles: ['168', '170', '174'] } },
      { tool: 'get_precedent_detail', args: { precedentId: '192640' } },
    ],
  },
  {
    id: 'wage',
    title: '임금을 못 받았을 때 먼저 확인할 것',
    matches: isUnpaidWage,
    lead: '**밀린 임금은 고용노동부 1350에 전화해 신고 방법을 물어보세요.** 퇴직했다면 회사는 14일 안에 남은 임금을 모두 줘야 합니다([근로기준법 제36조](cite:statute/근로기준법/36)).',
    points: [
      '임금을 받을 권리는 3년이 지나면 사라집니다([근로기준법 제49조](cite:statute/근로기준법/49)). 월급마다 따로 계산합니다.',
      CLAIM_LAPSE,
    ],
    contacts: [LABOR_OFFICE, LEGAL_AID],
    deadlineRuleId: 'wage-claim',
    reads: [
      { tool: 'get_law_detail', args: { lawName: '근로기준법', articles: ['36', '43', '49'] } },
      { tool: 'get_law_detail', args: { lawName: '민법', articles: ['168', '170', '174'] } },
    ],
  },
  {
    id: 'dismissal',
    title: '해고를 당했을 때 먼저 확인할 것',
    matches: (question) => /해고/.test(question) && !EMPLOYER_ASKING.test(question),
    lead: '**상시 직원이 5명 이상인지에 따라 할 수 있는 일이 다릅니다.** 5명 이상이면 해고된 날부터 3개월 안에 노동위원회에 구제신청을 할 수 있습니다([근로기준법 제28조](cite:statute/근로기준법/28)).',
    points: [
      '직원 수는 해고되기 전 1개월을 봅니다. **회사가 문을 연 날 가운데 직원이 5명 이상이던 날이 절반을 넘으면** 5명 이상 사업장입니다([근로기준법 시행령 제7조의2](cite:statute/근로기준법 시행령/7의2)).',
      '일주일에 2~3일처럼 정해진 며칠만 일하기로 한 아르바이트생은 나온 날에만 셉니다. 모두 6명이어도 하루에 2명씩만 나오면 2명입니다([고용노동부 답변](https://www.moel.go.kr/minwon/fastcounsel/fastcounselView.do?inetDcssMngId=202301301535309081000)).',
      '휴직이나 병가 중인 직원은 셉니다([고용노동부 답변](https://www.moel.go.kr/minwon/fastcounsel/fastcounselView.do?inetDcssMngId=202301301535309081000)). 주휴일(매주 보장되는 쉬는 날)에 쉰 직원은 그날 빼고 셉니다([대법원 2020도16228](cite:precedent/2020도16228)).',
      '해고된 본인, 아르바이트생, 기간제 직원, 직원으로 일하는 사장의 가족도 셉니다. 사장과 파견 업체에서 나온 직원은 세지 않습니다([근로기준법 시행령 제7조의2](cite:statute/근로기준법 시행령/7의2)).',
      '교대 근무를 하거나, 직원마다 쉬는 요일이 다르거나, 프리랜서로 계약한 직원이 있으면 세는 방법이 달라집니다. 바로 고용노동부 1350에 물어보세요. 구제신청은 3개월 안에 마쳐야 합니다.',
      '상시 4명 이하 사업장에는 부당해고 구제신청(제28조)도, 정당한 이유 없는 해고를 막는 규정(제23조제1항)도 적용되지 않습니다([근로기준법 시행령 별표 1](cite:statute/근로기준법 시행령/별표1)).',
      '4명 이하 사업장이라도 회사는 30일 전에 해고를 예고하거나 30일분 이상의 통상임금을 줘야 합니다. 일한 기간이 3개월 미만인 경우 등은 예외입니다([근로기준법 제26조](cite:statute/근로기준법/26)).',
    ],
    contacts: [LABOR_OFFICE, LEGAL_AID],
    deadlineRuleId: 'unfair-dismissal',
    reads: [
      { tool: 'get_law_detail', args: { lawName: '근로기준법', articles: ['11', '23', '26', '27', '28'] } },
      { tool: 'get_law_detail', args: { lawName: '근로기준법 시행령', articles: ['7', '7의2'], appendices: ['1'] } },
      { tool: 'get_precedent_detail', args: { precedentId: '235109' } },
    ],
  },
];

/** 질문에 해당하는 주제 (먼저 적은 주제 우선) */
export function findTopics(question: string): LegalTopic[] {
  const found = TOPICS.filter((topic) => topic.matches(question));
  // 퇴직금 질문에 "월급"이 함께 나오면 거의 같은 안내가 두 번 나온다
  const distinct = found.some((topic) => topic.id === 'severance')
    ? found.filter((topic) => topic.id !== 'wage')
    : found;
  return distinct.slice(0, MAX_TOPICS);
}
