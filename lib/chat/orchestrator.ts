/**
 * 채팅 오케스트레이터
 * - LLM 호출과 도구 실행을 반복하며 최종 응답을 생성
 * - SSE 이벤트로 진행 상황을 클라이언트에 전달
 *
 * 종료 보장:
 * - LLM이 도구 없이 완성된 답변을 주면 그대로 내보낸다.
 * - "이제 조문을 조회하겠습니다" 같은 계획 문장만 주면 한 번 더 진행을 요청하고,
 *   그래도 답이 없거나 도구 한도·시간 예산에 닿으면 도구 없이 "최종 답변 작성" 턴을 강제한다.
 * - LLM이 답을 쓰지 않고 생각만 오래 하면 그 요청을 멈추고, 모은 자료로 생각 없이 바로 쓰게 한다.
 *   그러지 않으면 서버 실행 한도(300초)에서 연결이 끊겨 답을 하나도 받지 못한다.
 */
import type { ChatMessage, ToolCall, ToolDefinition, ZaiResponse } from '@/lib/zai/types';
import type { SSEEvent } from '@/lib/utils/sse';
import type { ZaiTurnDelta } from '@/lib/utils/zai-stream';
import type { StreamOptions } from '@/lib/zai/client';
import { formatArticleLabel } from '@/lib/law/article-number';
import { isDegenerateRepetition, isPlanningMessage } from './answer-guard';
import { createAnswerFilter, type AnswerFilter } from './answer-filter';
import { createSourceLedger, hasReadPrecedent, recordToolResult, selectCitedSources } from './sources';
import { buildSystemPrompt } from './system-prompt';
import { findTopics, type LegalTopic } from './topics';

/** 도구 호출 라운드 최대 횟수 (라운드마다 여러 도구를 병렬 호출할 수 있음) */
export const MAX_TOOL_ROUNDS = 8;

/** 한 라운드에서 실행할 최대 도구 호출 수 */
const MAX_TOOL_CALLS_PER_ROUND = 6;

/** 계획 문장만 돌아왔을 때 진행을 재촉하는 최대 횟수 */
const MAX_PLANNING_NUDGES = 1;

/** 도구 단계 시간 예산 (이후에는 수집한 자료로 바로 답변 작성). 급한 사람이 몇 분씩 기다리지 않게 짧게 둔다 */
export const TOOL_PHASE_BUDGET_MS = 60_000;

/** 질문을 받고 이만큼 지나도록 답이 나오기 시작하지 않으면, 생각을 멈추고 바로 쓰게 한다 */
export const ANSWER_START_BUDGET_MS = 150_000;

/** 도구 호출 없이 이만큼(문자) 쌓이면 실제 답변으로 보고 실시간 전달을 시작 */
const LIVE_STREAM_THRESHOLD = 280;

/** 최종 답변 최대 길이 (퇴행 출력이 끝없이 이어지는 것을 막음) */
const MAX_ANSWER_CHARS = 16_000;

/** 계획 문장만 보냈을 때 LLM에게 주는 재촉 */
const CONTINUE_NUDGE =
  '방금 메시지는 계획만 말하고 끝났습니다. 더 확인할 자료가 있으면 지금 바로 도구를 호출하고, 충분하면 계획 문장 없이 완성된 최종 답변을 작성하세요.';

/** 최종 답변 강제 지시 (도구 없이 호출) */
const FINAL_SYNTHESIS_INSTRUCTION = `이제 도구를 더 사용할 수 없습니다. 지금까지 도구로 확인한 법령·판례만 근거로 사용자 질문에 대한 최종 답변을 지금 바로 작성하세요.
- "~하겠습니다", "조회하겠습니다" 같은 계획이나 예고 문장은 쓰지 마세요.
- 시스템 지침의 답변 구성(한눈에 보기, 관련 법령, 대처 방법과 기한, 관련 판례, 주의할 점)을 따르세요.
- 확인하지 못한 내용은 "확인이 필요합니다"라고 밝히고 추측하지 마세요.
- 마지막 줄에는 면책 문구를 넣으세요.`;

/** 최종 답변 생성 실패 시 사용자에게 보여줄 안내 */
const ANSWER_FAILURE_NOTICE =
  '죄송합니다. 자료는 찾았지만 답변을 완성하지 못했습니다. 잠시 후 같은 질문을 다시 보내 주세요.';

/** 반복 출력 감지 시 덧붙이는 안내 */
const DEGENERATE_NOTICE = '\n\n(답변 생성이 비정상적으로 반복되어 중단했습니다. 같은 질문을 다시 보내 주세요.)';

/** 오케스트레이터 외부 의존성 (테스트 용이성을 위한 DI) */
export interface OrchestratorDeps {
  zaiComplete: (messages: ChatMessage[], tools: ToolDefinition[]) => Promise<ZaiResponse>;
  zaiStream?: (messages: ChatMessage[], tools: ToolDefinition[], options?: StreamOptions) => AsyncGenerator<string>;
  /** 도구를 쓸 수 있는 턴의 스트리밍 (content + tool_call 조각) */
  zaiStreamTurn?: (messages: ChatMessage[], tools: ToolDefinition[], options?: StreamOptions) => AsyncGenerator<ZaiTurnDelta>;
  executeTool: (toolName: string, argsJson: string) => Promise<string>;
  /** 법률 도구 + clarify_situation */
  tools: ToolDefinition[];
  /** 현재 시각 (테스트에서 시간 예산 검증용) */
  now?: () => number;
}

/**
 * 채팅 오케스트레이션 메인 함수
 * - 시스템 프롬프트 + 사용자 메시지로 LLM 호출
 * - 도구 호출이 있으면 실행 후 재호출 (최대 MAX_TOOL_ROUNDS 라운드)
 * - clarify_situation은 사용자에게 직접 질문 전달 후 종료
 * - 어떤 경로로 끝나든 계획 문장이 아닌 최종 답변을 내보낸다
 */
export async function orchestrateChat(
  userMessages: ChatMessage[],
  emit: (event: SSEEvent) => void,
  deps: OrchestratorDeps,
): Promise<void> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const timeToStart = () => startedAt + ANSWER_START_BUDGET_MS - now();
  // 이어지는 질문("며칠이나 걸려요?")에는 주제어가 없으므로 앞선 질문까지 함께 본다
  const topics = uniqueTopics(userMessages);
  const messages: ChatMessage[] = [
    { role: 'system', content: buildSystemPrompt(new Date(), topics) },
    ...userMessages,
  ];

  const ledger = createSourceLedger();
  const output = createAnswerFilter({
    emit: (content) => emit({ type: 'content', content }),
    isReadPrecedent: (caseNumber) => hasReadPrecedent(ledger, caseNumber),
    checkLapse: topics.some((topic) => topic.id === 'severance' || topic.id === 'wage'),
  });

  /** 도구를 한꺼번에 실행하고, 결과는 요청한 순서대로 대화에 남긴다 */
  const runTools = async (toolCalls: ToolCall[], content: string) => {
    // assistant 메시지에 도구 호출 기록을 함께 남겨야 뒤따르는 tool 메시지가 짝을 이룬다
    messages.push({ role: 'assistant', content, tool_calls: toolCalls });
    for (const { function: call } of toolCalls) {
      emit({ type: 'tool_call', name: call.name, args: safeParseJson(call.arguments) });
    }
    const results = await Promise.all(toolCalls.map(async ({ function: call }) => {
      const result = await deps.executeTool(call.name, call.arguments);
      emit({ type: 'tool_result', name: call.name, summary: summarizeToolResult(call.name, result) });
      return result;
    }));
    toolCalls.forEach((toolCall, index) => {
      recordToolResult(ledger, toolCall.function.name, results[index]);
      messages.push({ role: 'tool', content: results[index], tool_call_id: toolCall.id });
    });
  };

  // 어떤 조문이 필요한지 이미 아는 주제는 LLM에게 묻기 전에 읽어 둔다
  const reads = preparedReads(topics);
  if (reads.length > 0) await runTools(reads, '');

  let answer: string | undefined;
  let nudges = 0;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    if (round > 0 && now() - startedAt > TOOL_PHASE_BUDGET_MS) break;

    const turn = await runTurn(messages, output, deps, timeToStart());
    if (turn === 'too-slow') break;

    // LLM 응답이 비어있는 경우
    if (!turn) {
      emit({ type: 'error', message: 'LLM 응답이 비어있습니다' });
      emit({ type: 'done' });
      return;
    }

    const toolCalls = turn.toolCalls
      .filter((call) => Boolean(call?.function?.name))
      .slice(0, MAX_TOOL_CALLS_PER_ROUND)
      .map((call, index): ToolCall => ({
        id: call.id || `call_${round}_${index}`,
        type: 'function',
        function: { name: call.function.name, arguments: call.function.arguments || '{}' },
      }));

    // 도구 호출 없음 -> 완성된 답변이면 전달, 계획 문장이면 진행 재촉
    if (toolCalls.length === 0) {
      const content = turn.content.trim();
      if (turn.emitted) {
        // 스트리밍으로 이미 사용자에게 전달된 답변
        answer = output.text;
        break;
      }

      const degenerate = isDegenerateRepetition(content);
      if (!degenerate && !isPlanningMessage(content)) {
        output.push(content);
        output.flush();
        answer = output.text;
        break;
      }

      if (content && !degenerate) messages.push({ role: 'assistant', content });
      if (nudges < MAX_PLANNING_NUDGES) {
        nudges++;
        messages.push({ role: 'user', content: CONTINUE_NUDGE });
        continue;
      }
      break;
    }

    // clarify_situation은 사용자에게 직접 질문 전달
    const clarify = toolCalls.find((call) => call.function.name === 'clarify_situation');
    if (clarify) {
      const args = safeParseJson(clarify.function.arguments);
      emit({ type: 'tool_call', name: 'clarify_situation', args });
      emit({ type: 'content', content: String(args?.question ?? '추가 정보가 필요합니다.') });
      emit({ type: 'done' });
      return;
    }

    await runTools(toolCalls, turn.content);
  }

  // 완성된 답변이 없으면 도구 없이 최종 답변 턴을 강제
  if (answer === undefined) {
    await synthesizeFinalAnswer(messages, output, deps, timeToStart());
    answer = output.text;
  }

  const sources = selectCitedSources(answer, ledger);
  emit({
    type: 'done',
    ...(sources.length > 0 ? { sources } : {}),
  });
}

/** 대화 전체에서 나온 주제 (먼저 나온 순서) */
function uniqueTopics(messages: readonly ChatMessage[]): LegalTopic[] {
  const questions = messages.filter((message) => message.role === 'user').map((message) => message.content);
  return Array.from(new Set(questions.flatMap(findTopics)));
}

/** 주제마다 정해 둔 자료 조회를 LLM의 도구 호출과 같은 모양으로 만든다 */
function preparedReads(topics: readonly LegalTopic[]): ToolCall[] {
  const calls = topics.flatMap((topic) => topic.reads).map(({ tool, args }) => ({ name: tool, arguments: JSON.stringify(args) }));
  return calls
    .filter((call, index) => calls.findIndex((other) => other.arguments === call.arguments) === index)
    .map((call, index) => ({ id: `prepared_${index}`, type: 'function', function: call }));
}

/** 한 번의 LLM 턴 결과 */
interface TurnResult {
  readonly content: string;
  readonly toolCalls: ToolCall[];
  /** 스트리밍 중 content를 이미 사용자에게 내보냈는지 */
  readonly emitted: boolean;
}

/**
 * 도구를 쓸 수 있는 LLM 턴 1회 실행
 * - 스트리밍 가능 시: content를 모아 두다가 도구 호출 없이 충분히 길어지면(= 실제 답변) 그때부터 실시간 전달.
 *   짧은 계획 문장이나 도구 호출 전 머리말은 사용자에게 보내지 않는다.
 * - 스트리밍 불가 시: 비스트리밍 응답을 그대로 돌려준다.
 * @returns 응답 메시지가 없으면 undefined, 답을 쓰기 시작하지 않은 채 timeToStart(ms)가 지나면 'too-slow'
 */
async function runTurn(
  messages: ChatMessage[],
  output: AnswerFilter,
  deps: OrchestratorDeps,
  timeToStart: number,
): Promise<TurnResult | 'too-slow' | undefined> {
  if (!deps.zaiStreamTurn) {
    const response = await deps.zaiComplete(messages, deps.tools);
    const message = response.choices?.[0]?.message;
    if (!message) return undefined;
    return { content: message.content ?? '', toolCalls: message.tool_calls ?? [], emitted: false };
  }

  let content = '';
  let live = false;
  const calls = new Map<number, { id: string; name: string; arguments: string }>();

  const limit = startLimit(timeToStart);
  try {
    for await (const delta of deps.zaiStreamTurn(messages, deps.tools, { signal: limit.signal })) {
      if (delta.type === 'tool_call') {
        const call = calls.get(delta.index) ?? { id: '', name: '', arguments: '' };
        calls.set(delta.index, {
          id: delta.id || call.id,
          name: delta.name || call.name,
          arguments: call.arguments + (delta.arguments ?? ''),
        });
        continue;
      }

      content += delta.text;
      if (live) {
        output.push(delta.text);
        if (isDegenerateRepetition(content) || content.length > MAX_ANSWER_CHARS) {
          output.push(DEGENERATE_NOTICE);
          break;
        }
      } else if (
        calls.size === 0
        && content.trim().length >= LIVE_STREAM_THRESHOLD
        && !isPlanningMessage(content)
        && !isDegenerateRepetition(content)
      ) {
        live = true;
        limit.clear();
        output.push(content);
      }
    }
  } catch (error) {
    if (!limit.signal.aborted) throw error;
    return 'too-slow';
  } finally {
    limit.clear();
  }
  if (live) output.flush();

  const toolCalls: ToolCall[] = Array.from(calls.entries())
    .sort(([a], [b]) => a - b)
    .map(([, call]) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } }));

  if (!live && !content && toolCalls.length === 0) return undefined;
  return { content, toolCalls, emitted: live };
}

/** 정한 시간이 지나면 요청을 멈추는 신호. 답이 나오기 시작하면 clear로 푼다 */
function startLimit(ms: number): { readonly signal: AbortSignal; readonly clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(0, ms));
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/**
 * 수집한 자료로 최종 답변을 작성하게 한다 (도구 없이 호출)
 * - 스트리밍이 가능하면 토큰 단위로 전달하고, 반복 퇴행·과도한 길이는 중단한다
 * - timeToStart(ms) 안에 첫 글자가 나오지 않으면 생각을 끄고 다시 쓰게 한다
 */
async function synthesizeFinalAnswer(
  messages: ChatMessage[],
  output: AnswerFilter,
  deps: OrchestratorDeps,
  timeToStart: number,
): Promise<void> {
  const finalMessages: ChatMessage[] = [
    ...messages,
    { role: 'user', content: FINAL_SYNTHESIS_INSTRUCTION },
  ];

  if (deps.zaiStream) {
    let text = '';
    const write = async (options: StreamOptions, onStart?: () => void) => {
      for await (const chunk of deps.zaiStream!(finalMessages, [], options)) {
        text += chunk;
        // 줄바꿈만 온 것은 아직 답이 시작된 것이 아니다
        if (text.trim()) onStart?.();
        output.push(chunk);

        if (isDegenerateRepetition(text) || text.length > MAX_ANSWER_CHARS) {
          output.push(DEGENERATE_NOTICE);
          break;
        }
      }
    };

    const limit = startLimit(timeToStart);
    try {
      if (timeToStart > 0) await write({ signal: limit.signal }, limit.clear);
    } catch (error) {
      if (!limit.signal.aborted) throw error;
    } finally {
      limit.clear();
    }
    if (!text.trim() && (timeToStart <= 0 || limit.signal.aborted)) await write({ quick: true });

    if (!text.trim()) output.push(ANSWER_FAILURE_NOTICE);
    output.flush();
    return;
  }

  const response = await deps.zaiComplete(finalMessages, []);
  const content = (response.choices?.[0]?.message?.content ?? '').trim();
  output.push(isPlanningMessage(content) ? ANSWER_FAILURE_NOTICE : content);
  output.flush();
}

/** JSON 문자열을 안전하게 파싱 */
function safeParseJson(json: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** 도구 결과를 사용자 표시용으로 요약 */
export function summarizeToolResult(toolName: string, result: string): string {
  try {
    const parsed = JSON.parse(result) as Record<string, unknown>;

    if (toolName === 'search_law_articles' && 'totalCount' in parsed) {
      return `관련 조문 ${parsed.totalCount}건`;
    }
    if ('totalCount' in parsed) {
      return `${parsed.totalCount}건 발견`;
    }
    if ('lawNameKo' in parsed) {
      const articles = Array.isArray(parsed.articles) ? parsed.articles as Array<Record<string, unknown>> : [];
      const labels = articles
        .filter((article) => article.articleContent)
        .map((article) => formatArticleLabel(String(article.articleNumber ?? '')))
        .concat((Array.isArray(parsed.appendices) ? parsed.appendices as Array<Record<string, unknown>> : [])
          .filter((appendix) => appendix.appendixContent)
          .map((appendix) => `별표 ${appendix.appendixNumber}`))
        .filter(Boolean);
      return labels.length > 0
        ? `${parsed.lawNameKo} ${labels.join('·')} 조회 완료`
        : `${parsed.lawNameKo} 조회 완료`;
    }
    if ('caseName' in parsed) {
      return `${parsed.caseName} 조회 완료`;
    }
    return '조회 완료';
  } catch {
    return result.startsWith('도구 실행 오류') ? '조회 실패' : result.slice(0, 50);
  }
}
