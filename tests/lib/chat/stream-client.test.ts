import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamChat } from '@/lib/chat/stream-client';
import type { SSEEvent } from '@/lib/utils/sse';

const request = { messages: [{ role: 'user' as const, content: '질문' }] };

function stubResponse(response: Response | Error) {
  vi.stubGlobal('fetch', vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response))));
}

async function collect(): Promise<SSEEvent[]> {
  const events: SSEEvent[] = [];
  for await (const event of streamChat(request, new AbortController().signal)) events.push(event);
  return events;
}

describe('streamChat', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('한글 한 글자가 두 조각으로 나뉘어 와도 이어 읽는다', async () => {
    const bytes = new TextEncoder().encode('data: {"type":"content","content":"가"}\n\ndata: {"type":"done"}');
    const cut = bytes.indexOf(0xea) + 1;
    stubResponse(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    })));
    await expect(collect()).resolves.toEqual([{ type: 'content', content: '가' }, { type: 'done' }]);
  });

  it('done 없이 끊긴 답변은 완성된 것으로 보지 않는다', async () => {
    stubResponse(new Response('data: {"type":"content","content":"부분"}\n\n'));
    await expect(collect()).rejects.toThrow('답변이 끝나기 전에 연결이 끊겼습니다');
  });

  it('연결 실패를 한국어 안내로 바꾼다', async () => {
    stubResponse(new TypeError('Failed to fetch'));
    await expect(collect()).rejects.toThrow('인터넷 연결을 확인');
  });

  it('JSON이 아닌 오류 응답(게이트웨이 HTML)도 안내한다', async () => {
    stubResponse(new Response('<html>504</html>', { status: 504 }));
    await expect(collect()).rejects.toThrow('(504)');
  });
});
