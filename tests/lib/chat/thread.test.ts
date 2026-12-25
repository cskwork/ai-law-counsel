import { describe, expect, it } from 'vitest';
import {
  INTERRUPTED_NOTICE,
  STOPPED_NOTICE,
  appendStreamEvent,
  errorEvent,
  groupThread,
  lastEventNumber,
  noticeEvent,
  rewindToLastQuestion,
  unfinishedReason,
  type ChatEvent,
} from '@/lib/chat/thread';

const user = (id: string, content = '질문'): ChatEvent => ({ id, type: 'message', role: 'user', content });
const assistant = (id: string, content = '답변'): ChatEvent => ({ id, type: 'message', role: 'assistant', content });
const call = (id: string, toolName: string): ChatEvent => ({ id, type: 'tool_call', toolName, toolStatus: 'calling' });
const result = (id: string, toolName: string, toolSummary = '1건'): ChatEvent =>
  ({ id, type: 'tool_result', toolName, toolStatus: 'done', toolSummary });
const sources: ChatEvent = {
  id: 's', type: 'sources', sources: [{ type: 'law', name: '민법 제750조', identifier: '민법:750' }],
};

describe('appendStreamEvent', () => {
  it('답변 조각을 한 메시지로 이어 붙이고 원래 목록은 바꾸지 않는다', () => {
    const before = [user('evt-1')];
    const first = appendStreamEvent(before, { type: 'content', content: '가' }, 'evt-2');
    const second = appendStreamEvent(first, { type: 'content', content: '나' }, 'evt-3');
    expect(second).toEqual([user('evt-1'), assistant('evt-2', '가나')]);
    expect(before).toHaveLength(1);
  });

  it('출처가 없는 done은 아무것도 추가하지 않는다', () => {
    expect(appendStreamEvent([user('evt-1')], { type: 'done' }, 'evt-2')).toHaveLength(1);
  });
});

describe('unfinishedReason', () => {
  it.each([
    ['답변 완료', [user('1'), assistant('2')], undefined],
    ['답변과 출처', [user('1'), assistant('2'), sources], undefined],
    ['오류로 끝남', [user('1'), errorEvent('2', '실패')], 'error'],
    ['질문만 저장됨 (창이 강제로 닫힘)', [user('1')], 'interrupted'],
    ['자료를 찾던 중', [user('1'), call('2', 'search_law')], 'interrupted'],
    ['답변을 받던 중 화면을 떠남', [user('1'), assistant('2'), noticeEvent('3', INTERRUPTED_NOTICE)], 'interrupted'],
    ['사용자가 중단', [user('1'), noticeEvent('2', STOPPED_NOTICE)], undefined],
    ['오류 뒤에 문서를 올림', [user('1'), errorEvent('2', '실패'), noticeEvent('3', '"a.pdf" 업로드 완료')], 'error'],
    ['첫 화면', [noticeEvent('welcome', '안내')], undefined],
  ])('%s', (_name, events, expected) => {
    expect(unfinishedReason(events as ChatEvent[])).toBe(expected);
  });
});

describe('rewindToLastQuestion', () => {
  it('마지막 질문 뒤의 오류와 부분 답변을 걷어 낸다', () => {
    const rewound = rewindToLastQuestion(
      [user('1'), assistant('2'), user('3'), assistant('4', '부분'), errorEvent('5', '실패')],
      [
        { role: 'user' as const, content: '하나' },
        { role: 'assistant' as const, content: '답' },
        { role: 'user' as const, content: '둘' },
        { role: 'assistant' as const, content: '부분' },
      ],
    );
    expect(rewound.events.map((event) => event.id)).toEqual(['1', '2', '3']);
    expect(rewound.messages.map((message) => message.content)).toEqual(['하나', '답', '둘']);
  });
});

describe('groupThread', () => {
  it('미리 확인한 주제의 질문 바로 뒤에 안내문을 붙이고, 같은 대화에서는 되풀이하지 않는다', () => {
    const items = groupThread([
      user('1', '퇴직금을 못 받았어요'),
      call('2', 'get_law_detail'),
      assistant('3'),
      user('4', '퇴직금을 안 주면 어디에 신고하나요'),
    ]);
    expect(items.map((item) => item.kind)).toEqual(['message', 'brief', 'process', 'message', 'message']);
  });

  it('첨부 문서에 관한 질문에는 안내문을 붙이지 않는다', () => {
    expect(groupThread([user('1', '[계약서.pdf] 보증금을 못 받으면 어떻게 되나요')])).toHaveLength(1);
  });

  it('도구 호출과 결과를 짝지어 한 묶음으로 만들고 답변에 출처를 붙인다', () => {
    const items = groupThread([
      user('1'),
      call('2', 'search_law_articles'),
      result('3', 'search_law_articles', '10건'),
      call('4', 'search_precedent'),
      assistant('5'),
      { ...sources, id: '6' },
      user('7'),
    ]);
    expect(items.map((item) => item.kind)).toEqual(['message', 'process', 'message', 'sources', 'message']);
    expect(items[1]).toMatchObject({
      steps: [
        { toolName: 'search_law_articles', done: true, summary: '10건' },
        { toolName: 'search_precedent', done: false },
      ],
    });
    expect(items[2]).toMatchObject({ sources: sources.sources });
    expect(items[4]).toMatchObject({ ticketNo: 2 });
  });
});

describe('lastEventNumber', () => {
  it('저장된 대화를 이어갈 때 ID가 겹치지 않게 가장 큰 번호를 찾는다', () => {
    expect(lastEventNumber([noticeEvent('welcome', ''), user('evt-3'), user('evt-12'), noticeEvent('evt-interrupted', '')])).toBe(12);
    expect(lastEventNumber([])).toBe(0);
  });
});
