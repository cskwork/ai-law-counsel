'use client';

import { useEffect, useMemo, useRef } from 'react';
import { MessageBubble } from './MessageBubble';
import { ProcessLog } from './ProcessLog';
import { SourcesFooter } from './SourcesFooter';
import { groupThread, type ChatEvent } from '@/lib/chat/thread';

export type { ChatEvent };

interface MessageListProps {
  events: ChatEvent[];
  isStreaming: boolean;
}

/** 질문을 화면 위쪽에 맞출 때 남기는 여백 */
const ANCHOR_GAP_PX = 12;

/**
 * 대화 목록
 * - 새 질문을 화면 위쪽에 두고 답변이 그 아래로 길어지게 한다. 답변 끝을 따라 내려가면 첫 문장부터 읽을 수 없다
 * - 사용자가 직접 스크롤하면 다음 질문까지 위치를 건드리지 않는다
 */
export function MessageList({ events, isStreaming }: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const userScrolledRef = useRef(false);

  const items = useMemo(() => groupThread(events), [events]);
  const lastQuestionId = [...items].reverse()
    .find((item) => item.kind === 'message' && item.event.role === 'user');
  const anchorId = lastQuestionId?.kind === 'message' ? lastQuestionId.event.id : undefined;

  useEffect(() => {
    userScrolledRef.current = false;
  }, [anchorId]);

  useEffect(() => {
    const container = containerRef.current;
    const question = questionRef.current;
    if (!container || !question || userScrolledRef.current) return;
    container.scrollTop = question.offsetTop - ANCHOR_GAP_PX;
  }, [items]);

  const markScrolled = () => {
    userScrolledRef.current = true;
  };

  const last = events[events.length - 1];
  const waiting = isStreaming
    && last?.type !== 'tool_call'
    && !(last?.type === 'message' && last.role === 'assistant');

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="대화 내용"
      tabIndex={0}
      onWheel={markScrolled}
      onTouchMove={markScrolled}
      onPointerDown={markScrolled}
      onKeyDown={markScrolled}
      className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin px-3 py-6 focus-visible:-outline-offset-2 sm:px-5 print:overflow-visible print:p-0"
    >
      <div className="mx-auto max-w-[48rem] space-y-3">
        {items.map((item, index) => {
          if (item.kind === 'process') {
            return <ProcessLog key={item.id} steps={item.steps} active={isStreaming && index === items.length - 1} />;
          }
          if (item.kind === 'sources') return <SourcesFooter key={item.id} sources={item.sources} />;
          return (
            <div key={item.event.id} ref={item.event.id === anchorId ? questionRef : undefined}>
              <MessageBubble
                role={item.event.role ?? 'system'}
                content={item.event.content ?? ''}
                ticketNo={item.ticketNo}
                sources={item.sources}
                streaming={isStreaming && index === items.length - 1}
              />
            </div>
          );
        })}
        {waiting && (
          <div className="flex items-center gap-2.5 py-1 pl-1 text-xs text-ink-3 animate-settle">
            <span aria-hidden="true" className="h-4 w-0.5 rounded-full bg-led animate-caret" />
            {last?.type === 'tool_result' ? '찾은 자료를 검토하고 있습니다' : '질문을 확인하고 있습니다'}
          </div>
        )}
      </div>
    </div>
  );
}
