'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { MessageBubble } from './MessageBubble';
import { ProcessLog } from './ProcessLog';
import { SourcesFooter } from './SourcesFooter';
import { TopicBrief } from './TopicBrief';
import { groupThread, type ChatEvent, type ThreadItem } from '@/lib/chat/thread';

export type { ChatEvent };

interface MessageListProps {
  events: ChatEvent[];
  isStreaming: boolean;
  /** 마지막 질문에 대한 답변이 시작되는 자리 */
  answerRef?: RefObject<HTMLDivElement>;
}

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

const isQuestion = (item: ThreadItem) => item.kind === 'message' && item.event.role === 'user';
const isAnswer = (item: ThreadItem) => item.kind === 'message' && item.event.role === 'assistant';

/** 고정된 머리글 바로 아래에 요소의 윗부분을 맞춘다 */
function showTop(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: 'start' });
}

/**
 * 대화 목록 (문서 전체가 스크롤되어 안내문과 이동 단추는 읽는 동안 위로 물러난다)
 * - 새 질문을 화면 위쪽에 두고, 답변이 나오기 시작하면 답변의 첫 줄을 위쪽에 맞춘다
 * - 미리 확인한 안내를 읽는 중이거나 직접 스크롤한 사람의 화면은 움직이지 않는다
 */
export function MessageList({ events, isStreaming, answerRef }: MessageListProps) {
  const questionRef = useRef<HTMLDivElement>(null);
  const ownAnswerRef = useRef<HTMLDivElement>(null);
  const answerTarget = answerRef ?? ownAnswerRef;
  const userScrolledRef = useRef(false);

  const items = useMemo(() => groupThread(events), [events]);
  const turnStart = Math.max(0, items.map(isQuestion).lastIndexOf(true));
  const turn = items.slice(turnStart);
  const question = turn[0];
  const questionId = question?.kind === 'message' ? question.event.id : undefined;
  const answerIndex = items.findIndex((item, index) => index > turnStart && isAnswer(item));
  const answered = answerIndex >= 0;
  const hasBrief = turn.some((item) => item.kind === 'brief');

  useEffect(() => {
    userScrolledRef.current = false;
    showTop(questionRef.current);
  }, [questionId]);

  /** 저장된 대화를 열 때 이미 답변이 있던 질문. 새로 나온 답변이 아니므로 질문부터 보여 준다 */
  const openedAnsweredRef = useRef(answered ? questionId : undefined);
  useEffect(() => {
    if (!answered || openedAnsweredRef.current === questionId) return;
    if (!hasBrief && !userScrolledRef.current) showTop(answerTarget.current);
  }, [answered, questionId, hasBrief, answerTarget]);

  useEffect(() => {
    const markScrolled = () => {
      userScrolledRef.current = true;
    };
    const markKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.matches('input, textarea, select');
      if (!typing && SCROLL_KEYS.has(event.key)) markScrolled();
    };
    window.addEventListener('wheel', markScrolled, { passive: true });
    window.addEventListener('touchmove', markScrolled, { passive: true });
    window.addEventListener('keydown', markKey);
    return () => {
      window.removeEventListener('wheel', markScrolled);
      window.removeEventListener('touchmove', markScrolled);
      window.removeEventListener('keydown', markKey);
    };
  }, []);

  const renderItem = (item: ThreadItem, index: number) => {
    const last = index === items.length - 1;
    switch (item.kind) {
      case 'process':
        return <ProcessLog key={item.id} steps={item.steps} active={isStreaming && last} />;
      case 'brief':
        return <TopicBrief key={item.id} topic={item.topic} />;
      case 'sources':
        return <SourcesFooter key={item.id} sources={item.sources} />;
      case 'message':
        return (
          <div
            key={item.event.id}
            ref={index === turnStart ? questionRef : index === answerIndex ? answerTarget : undefined}
            className="scroll-mt-[4.25rem] sm:scroll-mt-28"
          >
            <MessageBubble
              role={item.event.role ?? 'system'}
              content={item.event.content ?? ''}
              ticketNo={item.ticketNo}
              sources={item.sources}
              streaming={isStreaming && last}
            />
          </div>
        );
    }
  };

  return (
    <div role="region" aria-label="대화 내용" className="flex-1 px-3 pb-8 pt-5 sm:px-5 print:p-0">
      <div className="mx-auto max-w-[48rem] space-y-3">
        {items.slice(0, turnStart).map(renderItem)}
        {/* 마지막 질문이 짧아도 화면 위쪽에 둘 수 있도록 한 화면만큼 자리를 둔다 */}
        <div className="min-h-[calc(100dvh-11rem)] space-y-3 print:min-h-0">
          {turn.map((item, index) => renderItem(item, turnStart + index))}
        </div>
      </div>
    </div>
  );
}
