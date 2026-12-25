'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnswerProgress } from './AnswerProgress';
import { AttachedDocument } from './AttachedDocument';
import { ChatInput } from './ChatInput';
import { EmptyState } from './EmptyState';
import { FileUpload, type UploadResult } from './FileUpload';
import { MessageList } from './MessageList';
import { RetryBar } from './RetryBar';
import { useBelowScreen } from '@/app/hooks/useBelowScreen';
import type { Message } from '@/app/types/conversation';
import { buildContextWindow } from '@/lib/chat/context-window';
import { streamChat } from '@/lib/chat/stream-client';
import {
  INTERRUPTED_NOTICE,
  STOPPED_NOTICE,
  appendStreamEvent,
  deriveBoardStatus,
  errorEvent,
  lastEventNumber,
  noticeEvent,
  rewindToLastQuestion,
  unfinishedReason,
  type ChatEvent,
} from '@/lib/chat/thread';
import type { DocumentContext } from '@/lib/document/context';

export { STOPPED_NOTICE, deriveBoardStatus };

const WELCOME_EVENT: ChatEvent = noticeEvent(
  'welcome',
  '법률 관련 질문을 자유롭게 입력해주세요. 법령, 판례, 행정규칙을 검색하여 답변드립니다.',
);

/** 연속 재시도 상한 (반복 실패 요청의 무제한 재전송 방지) */
const MAX_RETRIES = 3;

interface Thread {
  readonly events: ChatEvent[];
  readonly messages: Message[];
}

interface ChatContainerProps {
  initialEvents?: ChatEvent[];
  initialMessages?: Message[];
  /** 입력창에 미리 채울 질문 */
  draft?: string;
  onSave?: (messages: Message[], events: ChatEvent[]) => void;
  onStreamingChange?: (streaming: boolean) => void;
  /** 헤더 전광판에 표시할 현재 진행 상태 */
  onStatusChange?: (status: string) => void;
}

// 대화 하나의 상태: 질문 전송, 답변 수신, 중단·재시도, 저장 시점
export function ChatContainer({
  initialEvents,
  initialMessages,
  draft,
  onSave,
  onStreamingChange,
  onStatusChange,
}: ChatContainerProps) {
  const [thread, setThread] = useState<Thread>({
    events: initialEvents ?? [WELCOME_EVENT],
    messages: initialMessages ?? [],
  });
  const [isStreaming, setIsStreaming] = useState(false);
  /** 이 화면에서 마지막으로 질문을 보낸 시각 (저장된 대화만 열었으면 0) */
  const [askedAt, setAskedAt] = useState(0);
  const answerRef = useRef<HTMLDivElement>(null);
  /** 첨부 문서: 떼어 낼 때까지 이어지는 질문에도 함께 보낸다 */
  const [attachedDocument, setAttachedDocument] = useState<DocumentContext | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const eventNumberRef = useRef(lastEventNumber(thread.events));
  const nextId = () => `evt-${++eventNumberRef.current}`;

  const abortRef = useRef<AbortController | null>(null);
  /** 재시도할 때 같은 문서를 다시 보내기 위해 보관 */
  const lastDocumentRef = useRef<DocumentContext | null>(null);
  /** 받는 중인 대화. 화면을 떠날 때 여기까지 저장한다 */
  const liveThreadRef = useRef<Thread | null>(null);
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  // 답변을 받는 도중 새로고침하거나 다른 화면으로 가면 받은 부분을 저장하고 요청을 끊는다
  useEffect(() => {
    const saveInterrupted = () => {
      const live = liveThreadRef.current;
      if (!live) return;
      liveThreadRef.current = null;
      onSaveRef.current?.(live.messages, [...live.events, noticeEvent(`evt-${++eventNumberRef.current}`, INTERRUPTED_NOTICE)]);
    };
    window.addEventListener('pagehide', saveInterrupted);
    return () => {
      window.removeEventListener('pagehide', saveInterrupted);
      saveInterrupted();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    onStreamingChange?.(isStreaming);
  }, [isStreaming, onStreamingChange]);

  const boardStatus = deriveBoardStatus(thread.events, isStreaming);
  useEffect(() => {
    onStatusChange?.(boardStatus);
  }, [boardStatus, onStatusChange]);

  // 새 대화의 첫 화면은 늘 맨 위에서 시작한다
  const isEmpty = thread.messages.length === 0;
  useEffect(() => {
    if (isEmpty && window.scrollY > 0) window.scrollTo(0, 0);
  }, [isEmpty]);

  const answerStarted = thread.messages[thread.messages.length - 1]?.role === 'assistant';
  const answerBelow = useBelowScreen(answerRef, askedAt > 0 && answerStarted);

  /** 마지막 메시지가 질문인 대화를 보내고 답변을 이어 붙인다 */
  const requestAnswer = async (question: Thread, document: DocumentContext | null) => {
    let { events } = question;
    let answer = '';
    const currentThread = (): Thread => ({
      events,
      messages: answer ? [...question.messages, { role: 'assistant', content: answer }] : question.messages,
    });
    const publish = () => {
      const current = currentThread();
      if (liveThreadRef.current) liveThreadRef.current = current;
      setThread(current);
    };

    lastDocumentRef.current = document;
    liveThreadRef.current = question;
    setThread(question);
    setIsStreaming(true);
    setAskedAt(Date.now());
    // 답변이 오기 전에 창이 닫혀도 질문은 남는다
    onSaveRef.current?.(question.messages, question.events);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const stream = streamChat(
        { messages: buildContextWindow(question.messages), ...(document && { documentContext: document }) },
        controller.signal,
      );
      for await (const event of stream) {
        if (event.type === 'content') answer += event.content ?? '';
        events = appendStreamEvent(events, event, nextId());
        publish();
      }
    } catch (error) {
      events = controller.signal.aborted
        // 사용자가 중단: 오류가 아니므로 재시도 대상에서 제외
        ? [...events, noticeEvent(nextId(), STOPPED_NOTICE)]
        : [...events, errorEvent(nextId(), error instanceof Error ? error.message : '연결 오류')];
      publish();
    } finally {
      // 화면을 떠나며 이미 저장했으면 덮어쓰지 않는다
      if (liveThreadRef.current) {
        liveThreadRef.current = null;
        const { messages, events: finalEvents } = currentThread();
        onSaveRef.current?.(messages, finalEvents);
      }
      if (abortRef.current === controller) abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleSend = (question: string) => {
    // 상태 갱신 전에 연달아 눌러도 한 번만 보낸다
    if (abortRef.current) return;
    setRetryCount(0);
    // 문서를 함께 보낸 질문은 파일 이름을 앞에 붙여 표시한다
    const shown = attachedDocument ? `[${attachedDocument.fileName}] ${question}` : question;
    void requestAnswer({
      events: [...thread.events, { id: nextId(), type: 'message', role: 'user', content: shown }],
      messages: [...thread.messages, { role: 'user', content: question }],
    }, attachedDocument);
  };

  const unfinished = isStreaming ? undefined : unfinishedReason(thread.events);
  const lastQuestion = unfinished ? rewindToLastQuestion(thread.events, thread.messages) : undefined;
  // 저장된 대화에는 문서 원문이 없다. 문서 없이 다시 보내면 엉뚱한 답이 나오므로 다시 첨부하게 한다
  const askedWithDocument = lastQuestion !== undefined
    && lastQuestion.events[lastQuestion.events.length - 1]?.content
      !== lastQuestion.messages[lastQuestion.messages.length - 1]?.content;
  const retryDocument = askedWithDocument ? lastDocumentRef.current ?? attachedDocument : null;

  const handleRetry = () => {
    if (!lastQuestion || abortRef.current || retryCount >= MAX_RETRIES) return;
    setRetryCount((count) => count + 1);
    void requestAnswer(lastQuestion, retryDocument);
  };

  const handleUploadComplete = useCallback((result: UploadResult) => {
    setAttachedDocument({
      fileName: result.fileName,
      fileType: result.fileType as DocumentContext['fileType'],
      fileSize: result.fileSize,
      extractedText: result.extractedText,
      extractedTextLength: result.extractedTextLength,
    });

    // 긴 문서가 잘린 경우 안내 (originalTextLength → extractedTextLength)
    const truncationNotice = result.truncated
      ? ` 문서가 길어 앞부분 약 ${result.extractedTextLength.toLocaleString()}자만 분석합니다` +
        (typeof result.originalTextLength === 'number'
          ? ` (전체 ${result.originalTextLength.toLocaleString()}자).`
          : '.')
      : '';
    const notice = `"${result.fileName}" 업로드 완료 (${result.extractedTextLength.toLocaleString()}자 추출). 분석할 내용을 입력하세요.${truncationNotice}`;
    const id = `evt-${++eventNumberRef.current}`;
    setThread((current) => ({ ...current, events: [...current.events, noticeEvent(id, notice)] }));
  }, []);

  return (
    <div className="flex flex-1 flex-col print:block">
      {isEmpty ? (
        <div className="flex-1">
          <EmptyState onPick={handleSend} disabled={isStreaming} />
        </div>
      ) : (
        <MessageList events={thread.events.filter((event) => event.id !== WELCOME_EVENT.id)} isStreaming={isStreaming} answerRef={answerRef} />
      )}
      <div className="sticky bottom-0 z-10 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] print:hidden">
        {unfinished && (
          <RetryBar
            reason={unfinished}
            exhausted={retryCount >= MAX_RETRIES}
            documentMissing={askedWithDocument && !retryDocument}
            onRetry={handleRetry}
          />
        )}
        {isStreaming && !answerStarted && <AnswerProgress status={boardStatus} startedAt={askedAt} />}
        {answerBelow && (
          <div className="mx-auto max-w-6xl px-3 pt-2.5 sm:px-5">
            <button
              type="button"
              onClick={() => answerRef.current?.scrollIntoView({ block: 'start' })}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[4px] border border-sign bg-paper px-4 font-sign text-base font-bold text-ink transition-colors hover:bg-paper-2"
            >
              답변이 나왔습니다. 내려가서 보기
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v9.5M4 8.5l4 4 4-4" />
              </svg>
            </button>
          </div>
        )}
        <ChatInput
          onSend={handleSend}
          onStop={() => abortRef.current?.abort()}
          streaming={isStreaming}
          compact={!isEmpty}
          draft={draft}
          attachment={attachedDocument && (
            <AttachedDocument document={attachedDocument} onRemove={() => setAttachedDocument(null)} />
          )}
          tools={<FileUpload onUploadComplete={handleUploadComplete} disabled={isStreaming} compact={!isEmpty} />}
        />
      </div>
    </div>
  );
}
