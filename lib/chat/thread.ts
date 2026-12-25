/**
 * 대화 화면의 이벤트 목록을 다루는 순수 함수
 * - 서버 SSE 이벤트를 화면 이벤트로 누적하고
 * - 저장된 이벤트만 보고 "다시 받을 수 있는 질문"이 있는지 판단한다
 */
import type { SSEEvent, SourceItem } from '@/lib/utils/sse';
import { toolLabel } from './tool-labels';
import { findTopics, type LegalTopic } from './topics';

export interface ChatEvent {
  id: string;
  type: 'message' | 'tool_call' | 'tool_result' | 'sources';
  role?: 'user' | 'assistant' | 'system';
  content?: string;
  toolName?: string;
  toolStatus?: 'calling' | 'done';
  toolSummary?: string;
  sources?: SourceItem[];
}

interface ThreadMessage {
  role: 'user' | 'assistant';
  content: string;
}

const ERROR_PREFIX = '오류';

/** 사용자가 답변 생성을 중단했을 때 남기는 안내 */
export const STOPPED_NOTICE = '답변 생성을 중단했습니다. 작성된 부분까지만 보관합니다.';
/** 답변을 받는 도중 화면을 떠났을 때 남기는 안내 */
export const INTERRUPTED_NOTICE = '답변을 받는 도중에 화면을 벗어나 중단되었습니다. 받은 부분까지만 보관했습니다.';

export function isErrorNotice(content: string | undefined): boolean {
  return content?.startsWith(ERROR_PREFIX) ?? false;
}

export function noticeEvent(id: string, content: string): ChatEvent {
  return { id, type: 'message', role: 'system', content };
}

export function errorEvent(id: string, message: string): ChatEvent {
  return noticeEvent(id, `${ERROR_PREFIX}: ${message}`);
}

/** 저장된 대화를 이어갈 때 ID가 겹치지 않도록 마지막 번호를 구한다 ("evt-12" → 12) */
export function lastEventNumber(events: readonly ChatEvent[]): number {
  return events.reduce((max, event) => {
    const value = Number(event.id.replace('evt-', ''));
    return Number.isInteger(value) ? Math.max(max, value) : max;
  }, 0);
}

/** SSE 이벤트 하나를 화면 이벤트 목록에 반영한다 */
export function appendStreamEvent(events: readonly ChatEvent[], event: SSEEvent, id: string): ChatEvent[] {
  switch (event.type) {
    case 'tool_call':
      return [...events, { id, type: 'tool_call', toolName: event.name, toolStatus: 'calling' }];
    case 'tool_result':
      return [
        ...events,
        { id, type: 'tool_result', toolName: event.name, toolStatus: 'done', toolSummary: event.summary },
      ];
    case 'content': {
      const last = events[events.length - 1];
      if (last?.type === 'message' && last.role === 'assistant') {
        return [...events.slice(0, -1), { ...last, content: (last.content ?? '') + (event.content ?? '') }];
      }
      return [...events, { id, type: 'message', role: 'assistant', content: event.content ?? '' }];
    }
    case 'error':
      return [...events, errorEvent(id, event.message ?? '알 수 없는 오류')];
    case 'done':
      return event.sources?.length ? [...events, { id, type: 'sources', sources: event.sources }] : [...events];
  }
}

/** 이벤트 흐름에서 전광판 문구를 계산 */
export function deriveBoardStatus(events: readonly ChatEvent[], isStreaming: boolean): string {
  const last = events[events.length - 1];
  if (!isStreaming) {
    return last?.type === 'message' && last.role === 'system' && isErrorNotice(last.content)
      ? '처리 오류'
      : '접수 대기';
  }
  if (last?.type === 'tool_call' && last.toolName) return `${toolLabel(last.toolName)} 중`;
  if (last?.type === 'tool_result') return '자료 검토 중';
  if (last?.type === 'message' && last.role === 'assistant') return '답변 작성 중';
  return '접수 확인 중';
}

export type UnfinishedReason = 'error' | 'interrupted';

/** 마지막 질문이 답변을 다 받지 못한 채 끝났으면 그 이유를 돌려준다 (사용자가 직접 중단한 경우는 제외) */
export function unfinishedReason(events: readonly ChatEvent[]): UnfinishedReason | undefined {
  // 문서 업로드 안내처럼 답변과 무관한 게시 문구는 건너뛴다
  const last = [...events].reverse().find((event) =>
    event.type !== 'message'
    || event.role !== 'system'
    || isErrorNotice(event.content)
    || event.content === INTERRUPTED_NOTICE
    || event.content === STOPPED_NOTICE);

  if (!last) return undefined;
  if (last.type === 'tool_call' || last.type === 'tool_result') return 'interrupted';
  if (last.type !== 'message') return undefined;
  if (last.role === 'user') return 'interrupted';
  if (last.role === 'assistant' || last.content === STOPPED_NOTICE) return undefined;
  return last.content === INTERRUPTED_NOTICE ? 'interrupted' : 'error';
}

/** 마지막 질문까지만 남기고 그 뒤(오류 안내, 부분 답변)를 걷어 낸다. 다시 받을 때 질문이 두 번 쌓이지 않는다 */
export function rewindToLastQuestion<M extends ThreadMessage>(
  events: readonly ChatEvent[],
  messages: readonly M[],
): { events: ChatEvent[]; messages: M[] } {
  const isQuestion = (event: ChatEvent) => event.type === 'message' && event.role === 'user';
  const lastIndex = (length: number, match: (index: number) => boolean) => {
    for (let index = length - 1; index >= 0; index--) if (match(index)) return index;
    return -1;
  };
  return {
    events: events.slice(0, lastIndex(events.length, (index) => isQuestion(events[index])) + 1),
    messages: messages.slice(0, lastIndex(messages.length, (index) => messages[index].role === 'user') + 1),
  };
}

/** 자료 확인 단계 하나 */
export interface ProcessStep {
  readonly id: string;
  readonly toolName: string;
  readonly done: boolean;
  readonly summary?: string;
}

export type ThreadItem =
  | { readonly kind: 'message'; readonly event: ChatEvent; readonly ticketNo?: number; readonly sources?: SourceItem[] }
  | { readonly kind: 'brief'; readonly id: string; readonly topic: LegalTopic }
  | { readonly kind: 'process'; readonly id: string; readonly steps: readonly ProcessStep[] }
  | { readonly kind: 'sources'; readonly id: string; readonly sources: SourceItem[] };

/** 첨부 문서와 함께 보낸 질문 ("[계약서.pdf] ...") */
const ASKED_WITH_DOCUMENT = /^\[[^\]]+\.(?:pdf|docx|txt)\]\s/i;

/**
 * 이벤트를 화면 단위로 묶는다: 도구 호출과 결과를 짝지어 한 묶음으로, 답변에는 그 출처를 붙인다
 * - 미리 확인해 둔 주제의 질문에는 안내문을 바로 뒤에 붙인다 (대화마다 주제당 한 번)
 */
export function groupThread(events: readonly ChatEvent[]): ThreadItem[] {
  const items: ThreadItem[] = [];
  let ticketNo = 0;
  let steps: ProcessStep[] | undefined;
  const briefed = new Set<string>();

  events.forEach((event, index) => {
    if (event.type === 'tool_call' || event.type === 'tool_result') {
      if (!event.toolName) return;
      if (!steps) {
        steps = [];
        items.push({ kind: 'process', id: event.id, steps });
      }
      const pending = event.type === 'tool_result'
        ? steps.findIndex((step) => !step.done && step.toolName === event.toolName)
        : -1;
      const step: ProcessStep = {
        id: event.id,
        toolName: event.toolName,
        done: event.type === 'tool_result',
        summary: event.toolSummary,
      };
      if (pending >= 0) steps[pending] = step;
      else steps.push(step);
      return;
    }

    steps = undefined;
    if (event.type === 'sources') {
      if (event.sources?.length) items.push({ kind: 'sources', id: event.id, sources: event.sources });
      return;
    }
    if (!event.role || !event.content) return;
    const next = events[index + 1];
    items.push({
      kind: 'message',
      event,
      ticketNo: event.role === 'user' ? ++ticketNo : undefined,
      sources: next?.type === 'sources' ? next.sources : undefined,
    });
    if (event.role !== 'user' || ASKED_WITH_DOCUMENT.test(event.content)) return;
    for (const topic of findTopics(event.content)) {
      if (briefed.has(topic.id)) continue;
      briefed.add(topic.id);
      items.push({ kind: 'brief', id: `${event.id}-${topic.id}`, topic });
    }
  });

  return items;
}
