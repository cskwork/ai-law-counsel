/**
 * 대화 기록 저장소 (브라우저 localStorage)
 * - 저장 형식은 그대로다: StoredConversation[] JSON
 * - 쓸 때마다 저장소를 다시 읽어 합치므로 다른 탭의 대화를 덮어쓰지 않는다
 * - 용량이 모자라면 오래된 대화부터 줄이고, 그래도 안 되면 기존 기록을 건드리지 않고 실패를 알린다
 */
import type { Message, StoredConversation } from '@/app/types/conversation';
import type { ChatEvent } from './thread';

export const CONVERSATIONS_KEY = 'law-counsel-conversations';
/** 읽지 못한 원본을 옮겨 두는 곳 */
export const DAMAGED_BACKUP_KEY = 'law-counsel-conversations-damaged';
export const MAX_CONVERSATIONS = 50;
const MAX_TITLE_LENGTH = 50;
/** 용량 초과 시 처음 줄이는 비율 */
const TRIM_RATIO = 0.8;

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface LoadResult {
  readonly conversations: StoredConversation[];
  /** 일부라도 읽지 못한 기록이 있었는지 */
  readonly damaged: boolean;
  /** 손상된 원본을 따로 옮기지 못했는지. 이때 저장하면 원본이 사라진다 */
  readonly backupFailed?: boolean;
}

export interface WriteResult {
  readonly conversations: StoredConversation[];
  readonly saved: boolean;
}

function isStoredConversation(value: unknown): value is StoredConversation {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<StoredConversation>;
  return typeof item.id === 'string'
    && typeof item.title === 'string'
    && typeof item.updatedAt === 'string'
    && !Number.isNaN(Date.parse(item.updatedAt))
    && Array.isArray(item.messages)
    && item.messages.every((message) => typeof message?.content === 'string')
    && Array.isArray(item.events)
    && item.events.every((event) => typeof event?.id === 'string' && typeof event.type === 'string');
}

function newestFirst(conversations: readonly StoredConversation[]): StoredConversation[] {
  return [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/** 저장된 문자열을 해석한다. 읽을 수 있는 대화는 살리고 손상 여부를 알린다 */
export function parseConversations(raw: string | null): LoadResult {
  if (!raw) return { conversations: [], damaged: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { conversations: [], damaged: true };
    const valid = parsed.filter(isStoredConversation);
    return { conversations: newestFirst(valid), damaged: valid.length < parsed.length };
  } catch {
    return { conversations: [], damaged: true };
  }
}

/** 대화 목록을 읽는다. 손상된 원본은 다음 저장에서 사라지지 않게 따로 옮겨 둔다 */
export function loadConversations(storage: KeyValueStorage): LoadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(CONVERSATIONS_KEY);
  } catch {
    return { conversations: [], damaged: false };
  }
  const result = parseConversations(raw);
  if (result.damaged && raw) {
    try {
      storage.setItem(DAMAGED_BACKUP_KEY, raw);
    } catch {
      // 옮길 공간이 없어도 읽은 대화는 보여 준다
      return { ...result, backupFailed: true };
    }
  }
  return result;
}

/** 첫 질문으로 제목을 만든다 */
export function titleOf(messages: readonly Message[]): string {
  const title = messages.find((message) => message.role === 'user')?.content.trim();
  if (!title) return '새 대화';
  return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH)}...` : title;
}

/** 대화를 추가하거나 갱신해 맨 앞에 둔다 */
export function upsertConversation(
  conversations: readonly StoredConversation[],
  id: string,
  messages: Message[],
  events: ChatEvent[],
  now: string,
): StoredConversation[] {
  const existing = conversations.find((item) => item.id === id);
  const updated: StoredConversation = existing
    ? { ...existing, title: existing.title === '새 대화' ? titleOf(messages) : existing.title, updatedAt: now, messages, events }
    : { id, title: titleOf(messages), createdAt: now, updatedAt: now, messages, events };
  return [updated, ...conversations.filter((item) => item.id !== id)].slice(0, MAX_CONVERSATIONS);
}

function writeConversations(storage: KeyValueStorage, conversations: StoredConversation[]): WriteResult {
  let kept = conversations;
  while (true) {
    try {
      storage.setItem(CONVERSATIONS_KEY, JSON.stringify(kept));
      return { conversations: kept, saved: true };
    } catch {
      // 한 건도 저장할 수 없으면 기존 기록을 그대로 두고 화면에만 유지한다
      if (kept.length <= 1) return { conversations, saved: false };
      kept = kept.slice(0, Math.max(1, Math.floor(kept.length * TRIM_RATIO)));
    }
  }
}

/** 저장소의 최신 목록에 변경을 적용하고 저장한다 */
export function updateConversations(
  storage: KeyValueStorage,
  change: (current: StoredConversation[]) => StoredConversation[],
): WriteResult {
  const loaded = loadConversations(storage);
  const changed = change(loaded.conversations);
  // 옮겨 두지 못한 원본을 덮어쓰지 않는다
  return loaded.backupFailed ? { conversations: changed, saved: false } : writeConversations(storage, changed);
}

/** 모든 대화를 지운다. 따로 옮겨 둔 손상된 원본에도 대화 내용이 있으므로 함께 지운다 */
export function clearConversations(storage: KeyValueStorage): WriteResult {
  try {
    storage.removeItem(DAMAGED_BACKUP_KEY);
    storage.setItem(CONVERSATIONS_KEY, '[]');
    return { conversations: [], saved: true };
  } catch {
    return { conversations: [], saved: false };
  }
}
