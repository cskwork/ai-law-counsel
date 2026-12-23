/** 브라우저가 연결을 끊었을 때(중단 버튼, 탭 닫기) 남은 LLM·도구 호출을 멈추기 위한 신호 */
export class ClientDisconnectedError extends Error {
  constructor() {
    super('클라이언트 연결이 끊겼습니다');
    this.name = 'ClientDisconnectedError';
  }
}

/** 서버 내부 오류를 사용자가 이해할 수 있는 안내로 바꾼다 (환경 변수 이름, 공급자 이름은 숨긴다) */
const RATE_LIMIT = /429|한도 초과/;
const PROVIDER = /ZAI_API_KEY|Z\.ai/;

export function toUserMessage(error: unknown): string {
  if (!(error instanceof Error)) return '알 수 없는 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  if (!PROVIDER.test(error.message)) return error.message;
  return RATE_LIMIT.test(error.message)
    ? '지금 이용이 많아 답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'
    : '답변 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
