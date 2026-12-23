import { describe, expect, it } from 'vitest';
import { ClientDisconnectedError, toUserMessage } from '@/lib/chat/errors';
import { createSSEStream } from '@/lib/utils/sse';

describe('toUserMessage', () => {
  it('환경 변수와 공급자 이름을 사용자에게 보여 주지 않는다', () => {
    for (const message of ['ZAI_API_KEY 환경 변수가 설정되지 않았습니다.', 'Z.ai API 오류: 500 Internal']) {
      expect(toUserMessage(new Error(message))).toBe('답변 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
    expect(toUserMessage(new Error('Z.ai API 요청 한도 초과. 잠시 후 다시 시도하세요.'))).toContain('이용이 많아');
  });

  it('검증 오류는 그대로 전달한다', () => {
    expect(toUserMessage(new Error('메시지가 비어있습니다'))).toBe('메시지가 비어있습니다');
    expect(toUserMessage('문자열')).toContain('알 수 없는 오류');
  });
});

describe('createSSEStream 연결 끊김', () => {
  it('브라우저가 스트림을 닫으면 쓰기는 실패로 알리고 닫기는 조용히 끝난다', async () => {
    const { stream, writer } = createSSEStream();
    writer.write({ type: 'content', content: '가' });
    await stream.cancel();
    expect(() => writer.write({ type: 'content', content: '나' })).toThrow(ClientDisconnectedError);
    expect(() => writer.close()).not.toThrow();
  });
});
