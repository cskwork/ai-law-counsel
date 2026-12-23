'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Message, StoredConversation } from '@/app/types/conversation';
import type { ChatEvent } from '@/lib/chat/thread';
import {
  CONVERSATIONS_KEY,
  MAX_CONVERSATIONS,
  clearConversations,
  loadConversations,
  updateConversations,
  upsertConversation,
} from '@/lib/chat/conversation-store';

/** 새로고침해도 보던 대화를 다시 열기 위한 키 (탭마다 따로 기억) */
const ACTIVE_KEY = 'law-counsel-active-conversation';

/** damaged: 읽지 못한 기록이 있었음, unsaved: 저장 공간이 없거나 저장이 막혀 있음 */
export type HistoryProblem = 'damaged' | 'unsaved';

const blockedStorage: Storage = {
  length: 0,
  clear: () => undefined,
  key: () => null,
  getItem: () => null,
  removeItem: () => undefined,
  setItem: () => {
    throw new Error('저장소를 사용할 수 없습니다');
  },
};

/** 쿠키 차단 설정에서는 저장소에 접근하는 것만으로 예외가 난다 */
function browserStorage(kind: 'localStorage' | 'sessionStorage'): Storage {
  try {
    return window[kind];
  } catch {
    return blockedStorage;
  }
}

function rememberActive(id: string | null): void {
  try {
    if (id) browserStorage('sessionStorage').setItem(ACTIVE_KEY, id);
    else browserStorage('sessionStorage').removeItem(ACTIVE_KEY);
  } catch {
    // 기억하지 못해도 대화 목록에서 다시 열 수 있다
  }
}

export interface UseConversationHistoryReturn {
  conversations: StoredConversation[];
  activeId: string | null;
  /** 저장소를 읽었는지 (첫 화면을 그려도 되는지) */
  ready: boolean;
  problem: HistoryProblem | null;
  save: (id: string, messages: Message[], events: ChatEvent[]) => void;
  load: (id: string) => StoredConversation | null;
  remove: (id: string) => void;
  /** 방금 지운 대화를 원래 자리로 되돌린다 */
  restore: (conversation: StoredConversation) => void;
  removeAll: () => void;
  setActiveId: (id: string | null) => void;
}

/** @param resume 이 탭에서 보던 대화를 이어서 열지 여부 */
export function useConversationHistory(resume = true): UseConversationHistoryReturn {
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<HistoryProblem | null>(null);

  // hydration 이후 저장소에서 복원
  useEffect(() => {
    const loaded = loadConversations(browserStorage('localStorage'));
    setConversations(loaded.conversations);
    if (loaded.damaged) setProblem('damaged');
    if (resume) {
      const previous = browserStorage('sessionStorage').getItem(ACTIVE_KEY);
      if (loaded.conversations.some((item) => item.id === previous)) setActiveIdState(previous);
    }
    setReady(true);
  }, [resume]);

  // 다른 탭에서 바뀐 목록을 따라간다
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== CONVERSATIONS_KEY && event.key !== null) return;
      setConversations(loadConversations(browserStorage('localStorage')).conversations);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    rememberActive(id);
  }, []);

  const update = useCallback((change: (current: StoredConversation[]) => StoredConversation[]) => {
    const result = updateConversations(browserStorage('localStorage'), change);
    setConversations(result.conversations);
    setProblem((current) => (result.saved ? (current === 'unsaved' ? null : current) : 'unsaved'));
  }, []);

  const save = useCallback(
    (id: string, messages: Message[], events: ChatEvent[]) =>
      update((current) => upsertConversation(current, id, messages, events, new Date().toISOString())),
    [update],
  );

  const load = useCallback(
    (id: string) => conversations.find((item) => item.id === id) ?? null,
    [conversations],
  );

  const remove = useCallback((id: string) => {
    update((current) => current.filter((item) => item.id !== id));
    if (activeId === id) setActiveId(null);
  }, [activeId, setActiveId, update]);

  const restore = useCallback(
    (conversation: StoredConversation) =>
      update((current) =>
        [...current.filter((item) => item.id !== conversation.id), conversation]
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
          .slice(0, MAX_CONVERSATIONS)),
    [update],
  );

  const removeAll = useCallback(() => {
    const result = clearConversations(browserStorage('localStorage'));
    setConversations(result.conversations);
    setProblem(result.saved ? null : 'unsaved');
    setActiveId(null);
  }, [setActiveId]);

  return { conversations, activeId, ready, problem, save, load, remove, restore, removeAll, setActiveId };
}
