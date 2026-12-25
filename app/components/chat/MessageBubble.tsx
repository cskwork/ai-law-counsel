import { AnswerActions } from './AnswerActions';
import { AnswerMarkdown } from './AnswerMarkdown';
import { CopyButton } from './CopyButton';
import { DocumentDownload } from './DocumentDownload';
import { isErrorNotice } from '@/lib/chat/thread';
import type { SourceItem } from '@/lib/utils/sse';

interface MessageBubbleProps {
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** 사용자 질문의 접수 번호 (대화 내 순서) */
  ticketNo?: number;
  /** 답변에 딸린 참조 출처 (복사·저장할 때 함께 담는다) */
  sources?: readonly SourceItem[];
  /** 아직 받는 중인 답변인지 */
  streaming?: boolean;
}

// 메시지: 사용자 질문은 번호표, AI 답변은 발급 문서, 시스템 안내는 게시 문구
export function MessageBubble({ role, content, ticketNo, sources, streaming = false }: MessageBubbleProps) {
  const isUser = role === 'user';
  const isSystem = role === 'system';

  if (isSystem) {
    const isError = isErrorNotice(content);
    return (
      <div className="flex justify-center py-2 animate-settle">
        <p
          role={isError ? 'alert' : undefined}
          className={`max-w-[40rem] rounded-[4px] px-3 py-1.5 text-center text-xs leading-relaxed ${
            isError ? 'border border-error/40 bg-error-tint text-error' : 'text-ink-3'
          }`}
        >
          {content}
        </p>
      </div>
    );
  }

  if (isUser) {
    return (
      <div className="flex justify-end pt-3 animate-feed">
        <div className="w-fit max-w-[88%] drop-shadow-[0_4px_10px_rgb(var(--ink)/0.12)] sm:max-w-[70%]">
          <div className="ticket-edge bg-paper px-4 pb-3.5 pt-4">
            <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-dashed border-rule pb-1.5">
              <span className="font-led text-xs tracking-[0.08em] text-ink-2">
                접수 {String(ticketNo ?? 0).padStart(3, '0')}
              </span>
              <CopyButton content={content} />
            </div>
            <p className="whitespace-pre-wrap break-words text-[1rem] leading-relaxed text-ink">{content}</p>
          </div>
        </div>
      </div>
    );
  }

  // 법률 문서 생성 감지 (AI 초안 면책 문구 포함 시)
  const isDocumentGeneration = content.includes('AI가 생성한 참고용 초안');

  // assistant 응답: 발급 문서
  return (
    <article className="rounded-[4px] bg-paper shadow-paper animate-settle print:shadow-none" aria-label="답변">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-1.5 sm:px-6">
        <span className="flex items-center gap-2 font-sign text-xs font-bold text-ink">
          <span aria-hidden="true" className="h-1.5 w-4 rounded-full bg-sign" />
          답변
        </span>
        {streaming ? <span className="flex h-11 items-center text-xs text-ink-3">작성 중</span> : <AnswerActions content={content} sources={sources} />}
      </div>
      <div className="px-4 pb-5 pt-4 sm:px-6">
        <AnswerMarkdown content={content} />
        {isDocumentGeneration && !streaming && (
          <DocumentDownload content={content} />
        )}
      </div>
    </article>
  );
}
