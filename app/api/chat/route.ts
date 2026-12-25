import { NextRequest } from 'next/server';
import { createZaiClient } from '@/lib/zai/client';
import { LAW_TOOL_DEFINITIONS, executeLawToolCall } from '@/lib/law/tools';
import { CLARIFY_TOOL } from '@/lib/zai/tools-schema';
import { executeToolCall } from '@/lib/chat/tool-executor';
import { orchestrateChat } from '@/lib/chat/orchestrator';
import { validateChatRequest, type ChatRequestBody } from '@/lib/chat/request-validation';
import { ClientDisconnectedError, toUserMessage } from '@/lib/chat/errors';
import { createSSEStream } from '@/lib/utils/sse';
import { parseZaiStream, parseZaiTurnStream } from '@/lib/utils/zai-stream';

// 도구 조회 여러 번 + 최종 답변 스트리밍까지 한 요청에서 끝나야 한다 (Fluid Compute 기본 상한)
export const maxDuration = 300;

function errorResponse(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  let chatRequest: ChatRequestBody;
  try {
    chatRequest = validateChatRequest(await request.json());
  } catch (error) {
    // JSON 문법 오류는 영어 문구가 그대로 나가지 않게 바꾼다
    const message = error instanceof SyntaxError ? '요청 형식이 올바르지 않습니다' : toUserMessage(error);
    return errorResponse(message, 400);
  }

  try {
    const { messages, documentContext } = chatRequest;
    const zaiClient = createZaiClient();

    const llmTools = [...LAW_TOOL_DEFINITIONS, CLARIFY_TOOL];

    const { stream, writer } = createSSEStream();

    // documentContext가 있으면 마지막 사용자 메시지에 문서 텍스트 첨부
    const enrichedMessages = documentContext
      ? messages.map((msg, i) =>
          i === messages.length - 1 && msg.role === 'user'
            ? { ...msg, content: `[문서 분석 요청: ${documentContext.fileName}]\n\n--- 추출된 문서 내용 ---\n${documentContext.extractedText}\n--- 문서 끝 ---\n\n${msg.content}` }
            : msg
        )
      : messages;

    const orchestrationPromise = orchestrateChat(
      enrichedMessages,
      (event) => writer.write(event),
      {
        tools: llmTools,
        zaiComplete: (msgs, tools) => zaiClient.completeChatWithTools(msgs, tools),
        zaiStream: async function* (msgs, tools, options) {
          const streamResponse = await zaiClient.streamChat(msgs, tools, options);
          yield* parseZaiStream(streamResponse);
        },
        zaiStreamTurn: async function* (msgs, tools, options) {
          const streamResponse = await zaiClient.streamChat(msgs, tools, options);
          yield* parseZaiTurnStream(streamResponse);
        },
        executeTool: (name, args) =>
          executeToolCall(name, args, {
            callTool: executeLawToolCall,
          }),
      },
    );

    void orchestrationPromise
      .catch((error) => {
        if (error instanceof ClientDisconnectedError) return;
        console.error('[chat] 답변 생성 실패:', error);
        writer.write({ type: 'error', message: toUserMessage(error) });
      })
      .finally(() => writer.close())
      // 오류 안내를 쓰는 사이에 브라우저가 떠난 경우: 알릴 상대가 없다
      .catch(() => undefined);

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('[chat] 요청 처리 실패:', error);
    return errorResponse(toUserMessage(error), 500);
  }
}
