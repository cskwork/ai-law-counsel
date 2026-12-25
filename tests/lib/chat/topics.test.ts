import { describe, expect, it } from 'vitest';
import { findTopics } from '@/lib/chat/topics';
import { findDeadlineRule } from '@/lib/deadline/rules';
import { buildSystemPrompt } from '@/lib/chat/system-prompt';

const ids = (question: string) => findTopics(question).map((topic) => topic.id);

describe('findTopics', () => {
  it.each([
    ['전세 계약이 두 달 전에 끝났는데 집주인이 다음 세입자 들어오면 준다면서 보증금 1억을 안 줘요. 저 다음 주에 이사 가야 하는데 지금 뭐부터 해야 돼요?', ['deposit']],
    ['전세 보증금을 돌려받지 못하면 어떻게 해야 하나요?', ['deposit']],
    ['아파트경비 3년일하고 지난달 그만뒀는대 퇴직금을 안줌니다 얼마바들수있나요 어디다전화 해야되나요', ['severance']],
    ['퇴직금을 못 받아 노동청에 진정을 내면 그 진정만으로 퇴직금 소멸시효 3년이 중단되나요?', ['severance']],
    ['월급이 두 달째 밀렸어요', ['wage']],
    ['사장님이 월급을 안 줬어요', ['wage']],
    ['회사에서 급여를 두 달째 못 받았어요', ['wage']],
    ['급여를 두 달째 못 받았어요', ['wage']],
    ['밀린 급여를 받고 싶어요', ['wage']],
    ['사장님이 지난달 급여를 안 줘요', ['wage']],
    ['알바 급여를 못 받았어요', ['wage']],
    ['회사가 폐업하면서 급여를 못 받았어요', ['wage']],
    ['알바비 못 받았어요', ['wage']],
    ['전세 보증금을 못 받아서 새 집 대출을 못 받아요', ['deposit']],
    ['여름휴가 다녀왔더니 월급을 못 받았어요', ['wage']],
    ['월급을 안 줘서 그만뒀는데 실업급여 받을 수 있나요?', ['wage']],
    ['육아휴직 들어가기 전 밀린 월급은 어떻게 받나요?', ['wage']],
    ['임금체불로 퇴사했는데 실업급여도 되나요?', ['wage']],
    ['사장이 저를 해고하려고 해요', ['dismissal']],
    ['근로기준법 제28조에 따라 상시 4명 사업장에서 해고된 근로자도 6개월 안에 구제신청을 하면 되지요?', ['dismissal']],
    ['해고당하고 퇴직금도 못 받았어요', ['severance', 'dismissal']],
  ])('%s', (question, expected) => {
    expect(ids(question)).toEqual(expected);
  });

  it.each(['근로계약서 만들어줘', '임대차 계약서 작성해줘', '퇴직금 중간정산 조건이 뭐예요?', '보증금 액수는 보통 얼마예요?', '층간소음 분쟁 해결 방법과 관련 법률은?'])(
    '돈을 못 받은 상황이 아니면 안내를 띄우지 않는다: %s',
    (question) => expect(ids(question)).toEqual([]),
  );

  it.each([
    '육아휴직 급여를 아직 못 받았어요. 언제까지 신청해야 하나요?',
    '육아휴직급여를 못받았는데 시효가 있나요',
    '육아휴직 중인데 급여를 못 받고 있어요',
    '육아휴직 중에 월급을 못 받았는데 언제까지 신청하나요?',
    '실업급여를 못 받고 있어요. 언제까지 신청할 수 있나요?',
    '월급이 200만원인데 실업급여를 못 받나요?',
    '구직급여를 안 줘요',
    '고용센터에서 급여를 안 줘요',
    '출산전후휴가 급여를 못 받았어요',
    '산재 요양급여를 못 받았어요',
    '휴업급여가 안 나오고 못 받았어요',
    '생계급여를 못 받게 됐어요',
    '유족급여 시효가 언제까지예요?',
    '공무원 퇴직급여를 못 받았어요',
    '육휴급여를 아직 못 받았어요. 언제까지 신청해야 하나요?',
    '육휴 급여를 못 받았어요',
    '육휴 중인데 회사에서 급여를 못 받았어요',
    '육휴 중에 월급을 못 받았어요',
    '고용보험에서 주는 급여를 못 받았어요. 언제까지 신청하나요?',
    '부모급여를 못 받았어요. 언제까지 신청할 수 있나요?',
    '부모 급여를 두 달째 못 받았어요',
    '회사 다니는데 부모급여를 못 받았어요',
    '구청에서 주는 급여를 두 달째 못 받았어요',
    '회사에서 급여 신청을 안 해 줘서 못 받았어요',
    '급여를 못 받았어요',
  ])('회사가 아닌 곳에서 주는 급여에 임금 안내(3년·14일)를 띄우지 않는다: %s', (question) => expect(ids(question)).toEqual([]));

  it.each([
    '상가 보증금을 못 돌려받았어요',
    '입찰 보증금을 못 돌려받았어요',
    '직원을 해고하려면 어떻게 해야 하나요?',
    '아르바이트생 해고하려면?',
    '전세보증금 대출을 못 받으면 계약금 돌려받나요',
    '회사가 급여명세서를 안 줘요',
    '회생 중인데 회사 급여 압류로 못 받아요',
  ])(
    '다른 일이거나 반대편에서 묻는 질문에는 안내를 띄우지 않는다: %s',
    (question) => expect(ids(question)).toEqual([]),
  );

  it('해고 안내는 시행령 제7조의2대로 날마다 세고, 본인도 직원 수에 넣는다', () => {
    const [dismissal] = findTopics('직원 4명인 회사에서 갑자기 해고당했습니다');
    const method = dismissal.points.find((point) => point.includes('cite:statute/근로기준법 시행령/7의2'));
    expect(method).toContain('회사가 문을 연 날 가운데 직원이 5명 이상이던 날이 절반을 넘으면');
    const points = dismissal.points.join('\n');
    // 요일별로 쉬는 정규 직원까지 나온 날에만 세면 5명 이상인 곳을 5명 미만으로 잘못 안내한다
    expect(points).toMatch(/며칠만 일하기로 한 아르바이트생은 나온 날에만 셉니다/);
    expect(points).toMatch(/직원마다 쉬는 요일이 다르거나[^\n]*1350/);
    expect(points).toMatch(/휴직이나 병가 중인 직원은 셉니다\(\[고용노동부 답변\]\(https:\/\/www\.moel\.go\.kr\//);
    expect(points).toMatch(/주휴일[^.]*빼고 셉니다\(\[대법원 2020도16228\]/);
    expect(points).toMatch(/해고된 본인[^.]*셉니다/);
    expect(dismissal.reads).toContainEqual({ tool: 'get_precedent_detail', args: { precedentId: '235109' } });
    expect(dismissal.reads.flatMap((read) => read.args.articles ?? [])).toContain('7의2');
    expect(buildSystemPrompt(new Date('2026-12-25T00:00:00Z'), [dismissal])).toContain(method);
  });

  it('퇴직금 시효는 14일 뒤가 아니라 퇴직한 다음 날부터 센다고 알리고, 근거 판결을 미리 읽는다', () => {
    const [severance] = findTopics('퇴직금을 못 받았어요. 언제까지 청구해야 하나요?');
    const lapse = severance.points.find((point) => point.includes('cite:precedent/2001다24051'));
    expect(lapse).toContain('퇴직한 다음 날부터');
    expect(severance.reads).toContainEqual({ tool: 'get_precedent_detail', args: { precedentId: '192640' } });
  });

  it('안내 문장마다 근거 인용이 있거나 행동 안내이고, 연결한 기한 규칙이 있다', () => {
    for (const topic of [...findTopics('해고 퇴직금 못 받음'), ...findTopics('보증금 못 받음'), ...findTopics('임금 체불')]) {
      expect(topic.lead).toMatch(/\(cite:/);
      if (topic.deadlineRuleId) expect(findDeadlineRule(topic.deadlineRuleId)).toBeDefined();
    }
  });
});
