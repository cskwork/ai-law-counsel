/**
 * Z.ai LLM 클라이언트
 * - GLM-5.2 모델과 통신하는 HTTP 클라이언트
 * - 일반 채팅, 도구 사용 채팅, 스트리밍 지원
 */
import type {
  ChatMessage,
  ToolDefinition,
  ZaiRequestBody,
  ZaiResponse,
} from './types';

/** Z.ai API 엔드포인트 */
const API_URL = 'https://api.z.ai/api/coding/paas/v4/chat/completions';

/** 사용 모델 */
const MODEL = 'glm-5.2';

/**
 * 생각하는 정도
 * - API 기본값(max)은 도구를 고르는 짧은 턴에서도 오래 생각해 답변이 몇 분씩 늦어졌다
 * - high는 glm-5.2에서 생각을 끄지 않는 가장 빠른 단계다 (low와 medium도 high로 처리된다)
 */
const REASONING_EFFORT = 'high' as const;

/** glm-5.2에서 생각을 끄고 바로 쓰게 하는 값 (docs.z.ai의 reasoning_effort 설명) */
const NO_REASONING = 'none' as const;

export interface StreamOptions {
  /** 생각하지 않고 바로 답을 쓴다 (이미 오래 기다린 사람에게) */
  readonly quick?: boolean;
  /** 너무 오래 생각하는 요청을 멈추는 신호 */
  readonly signal?: AbortSignal;
}

export class ZaiClient {
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /** 일반 채팅 완성 (비스트리밍) */
  async completeChat(messages: ChatMessage[]): Promise<ZaiResponse> {
    const body: ZaiRequestBody = {
      model: MODEL,
      reasoning_effort: REASONING_EFFORT,
      messages,
      stream: false,
    };

    return this.request(body);
  }

  /** 도구 사용 채팅 완성 (비스트리밍) */
  async completeChatWithTools(
    messages: ChatMessage[],
    tools: ToolDefinition[],
  ): Promise<ZaiResponse> {
    const body: ZaiRequestBody = {
      model: MODEL,
      reasoning_effort: REASONING_EFFORT,
      messages,
      stream: false,
      // 도구 목록이 비면(최종 답변 강제) tools 필드를 아예 보내지 않는다
      ...(tools.length > 0 && { tools, tool_choice: 'auto' as const }),
    };

    return this.request(body);
  }

  /** 스트리밍 채팅 - 원시 Response 반환 */
  async streamChat(
    messages: ChatMessage[],
    tools?: ToolDefinition[],
    { quick = false, signal }: StreamOptions = {},
  ): Promise<Response> {
    const body: ZaiRequestBody = {
      model: MODEL,
      reasoning_effort: quick ? NO_REASONING : REASONING_EFFORT,
      messages,
      stream: true,
      ...(tools && tools.length > 0 && { tools, tool_choice: 'auto' as const }),
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });

    this.checkResponseStatus(response);
    return response;
  }

  /** API 요청 실행 및 JSON 파싱 */
  private async request(body: ZaiRequestBody): Promise<ZaiResponse> {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    this.checkResponseStatus(response);
    return response.json() as Promise<ZaiResponse>;
  }

  /** 응답 상태 코드 검증 - 에러 시 한국어 메시지와 함께 예외 발생 */
  private checkResponseStatus(response: Response): void {
    if (response.ok) return;

    const { status, statusText } = response;

    if (status === 401) {
      throw new Error('Z.ai API 인증 실패. ZAI_API_KEY를 확인하세요.');
    }

    if (status === 429) {
      throw new Error('Z.ai API 요청 한도 초과. 잠시 후 다시 시도하세요.');
    }

    throw new Error(`Z.ai API 오류: ${status} ${statusText}`);
  }
}

/** 환경 변수에서 API 키를 읽어 ZaiClient 인스턴스 생성 */
export function createZaiClient(): ZaiClient {
  const apiKey = process.env.ZAI_API_KEY;

  if (!apiKey) {
    throw new Error(
      'ZAI_API_KEY 환경 변수가 설정되지 않았습니다. .env.local 파일을 확인하세요.',
    );
  }

  return new ZaiClient(apiKey);
}
