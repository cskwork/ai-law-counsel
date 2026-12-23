/** 브라우저에서 /api/chat SSE 스트림을 읽는다 */
import type { DocumentContext } from '@/lib/document/context';
import type { SSEEvent } from '@/lib/utils/sse';
import type { ChatMessage } from '@/lib/zai/types';

export interface ChatStreamRequest {
  readonly messages: ChatMessage[];
  readonly documentContext?: DocumentContext;
}

const OFFLINE_MESSAGE = '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
const CUT_OFF_MESSAGE = '답변이 끝나기 전에 연결이 끊겼습니다. 다시 시도해 주세요.';

function parseLine(line: string): SSEEvent | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data: ')) return undefined;
  try {
    return JSON.parse(trimmed.slice(6)) as SSEEvent;
  } catch {
    return undefined;
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? `서버가 요청을 처리하지 못했습니다. (${response.status})`;
}

/**
 * 질문을 보내고 서버 이벤트를 차례로 돌려준다
 * - done이나 error 없이 스트림이 끝나면 잘린 답변이므로 오류로 알린다
 */
export async function* streamChat(request: ChatStreamRequest, signal: AbortSignal): AsyncGenerator<SSEEvent> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    // 브라우저마다 다른 영어 문구("Failed to fetch", "Load failed") 대신 다음 행동을 알린다
    throw error instanceof TypeError ? new Error(OFFLINE_MESSAGE) : error;
  }

  if (!response.ok) throw new Error(await readErrorMessage(response));
  if (!response.body) throw new Error(CUT_OFF_MESSAGE);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  while (true) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (error) {
      if (signal.aborted) throw error;
      throw new Error(CUT_OFF_MESSAGE);
    }

    buffer += chunk.done ? decoder.decode() + '\n' : decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const event = parseLine(line);
      if (!event) continue;
      if (event.type === 'done' || event.type === 'error') finished = true;
      yield event;
    }
    if (chunk.done) break;
  }

  if (!finished) throw new Error(CUT_OFF_MESSAGE);
}
