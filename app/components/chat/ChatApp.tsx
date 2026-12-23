'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatContainer } from '@/app/components/chat/ChatContainer';
import { Sidebar } from '@/app/components/chat/Sidebar';
import { Disclaimer } from '@/app/components/common/Disclaimer';
import { HEADER_CONTROL_CLASS, SiteHeader } from '@/app/components/common/SiteHeader';
import { StatusBoard } from '@/app/components/common/StatusBoard';
import { useConversationHistory } from '@/app/hooks/useConversationHistory';
import type { Message } from '@/app/types/conversation';
import type { ChatEvent } from '@/lib/chat/thread';

const IDLE_STATUS = '접수 대기';

interface ChatAppProps {
  /** 입력창에 미리 채울 질문 */
  draft?: string;
}

export function ChatApp({ draft = '' }: ChatAppProps) {
  const history = useConversationHistory(!draft);
  const { activeId, setActiveId, save } = history;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [boardStatus, setBoardStatus] = useState(IDLE_STATUS);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // 아직 저장되지 않은 새 대화의 ID (hydration 이후 생성)
  const [pendingId, setPendingId] = useState('');
  // 채운 질문은 처음 열린 대화에서만 쓴다
  const [draftId, setDraftId] = useState('');
  useEffect(() => {
    const id = crypto.randomUUID();
    setPendingId(id);
    setDraftId(id);
  }, []);

  // 주소에 남겨 두면 새로고침할 때마다 질문이 다시 채워진다
  useEffect(() => {
    if (draft) window.history.replaceState(null, '', '/');
  }, [draft]);

  const currentId = activeId ?? pendingId;

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  const handleNewChat = useCallback(() => {
    if (isStreaming) return; // 스트리밍 중 새 채팅 방지
    setActiveId(null);
    setPendingId(crypto.randomUUID());
    closeSidebar();
  }, [closeSidebar, isStreaming, setActiveId]);

  const handleSelect = useCallback((id: string) => {
    if (isStreaming) return; // 스트리밍 중 대화 전환 방지
    setActiveId(id);
    closeSidebar();
  }, [closeSidebar, isStreaming, setActiveId]);

  const handleDelete = useCallback((id: string) => {
    history.remove(id);
    // 보던 대화를 지우면 같은 ID로 다시 저장되지 않도록 새 대화를 연다
    if (id === currentId) setPendingId(crypto.randomUUID());
  }, [currentId, history]);

  const handleDeleteAll = useCallback(() => {
    history.removeAll();
    setPendingId(crypto.randomUUID());
  }, [history]);

  const handleSave = useCallback((messages: Message[], events: ChatEvent[]) => {
    // 새 대화를 목록의 대화로 승격한다 (currentId가 같으므로 화면은 그대로다)
    if (!activeId) setActiveId(currentId);
    save(currentId, messages, events);
  }, [activeId, currentId, save, setActiveId]);

  const activeConversation = activeId ? history.load(activeId) : null;

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-ground print:block print:h-auto print:overflow-visible">
      <Disclaimer />
      <Sidebar
        conversations={history.conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        disabled={isStreaming}
        problem={history.problem}
        onClose={closeSidebar}
        onSelect={handleSelect}
        onNew={handleNewChat}
        onDelete={handleDelete}
        onRestore={history.restore}
        onDeleteAll={handleDeleteAll}
      />
      <SiteHeader
        current="ask"
        nameAsHeading
        leading={
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            className={HEADER_CONTROL_CLASS}
            title="대화 목록"
            aria-label="대화 목록 열기/닫기"
            aria-expanded={sidebarOpen}
            aria-controls="conversation-drawer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5" aria-hidden="true">
              <path strokeLinecap="round" d="M3 5h14M3 10h14M3 15h9" />
            </svg>
          </button>
        }
        status={<StatusBoard status={boardStatus} active={isStreaming} />}
      />
      {history.problem === 'unsaved' && (
        <p role="alert" className="shrink-0 border-b border-rule bg-warn-tint px-4 py-2 text-center text-xs text-ink print:hidden">
          이 브라우저에 대화를 저장하지 못했습니다. 화면을 닫기 전에 필요한 답변을 복사하거나 저장해 두세요.
        </p>
      )}
      <main className="min-h-0 flex-1">
        {history.ready && currentId && (
          <ChatContainer
            key={currentId}
            draft={currentId === draftId ? draft : ''}
            initialEvents={activeConversation?.events}
            initialMessages={activeConversation?.messages}
            onSave={handleSave}
            onStreamingChange={setIsStreaming}
            onStatusChange={setBoardStatus}
          />
        )}
      </main>
    </div>
  );
}
