import { describe, expect, it, vi } from 'vitest';
import {
  CONVERSATIONS_KEY,
  DAMAGED_BACKUP_KEY,
  clearConversations,
  loadConversations,
  parseConversations,
  updateConversations,
  upsertConversation,
} from '@/lib/chat/conversation-store';
import type { StoredConversation } from '@/app/types/conversation';

function conversation(id: string, updatedAt = '2026-12-01T00:00:00.000Z', content = '질문'): StoredConversation {
  return {
    id, title: id, createdAt: updatedAt, updatedAt,
    messages: [{ role: 'user', content }],
    events: [{ id: 'evt-1', type: 'message', role: 'user', content }],
  };
}

/** 글자 수 한도가 있는 저장소 */
function memoryStorage(initial: Record<string, string> = {}, limit = Infinity) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: vi.fn((key: string, value: string) => {
      if (value.length > limit) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    }),
  };
}

describe('저장된 대화 읽기', () => {
  it('이전 버전이 저장한 형식을 그대로 읽고 최신순으로 정렬한다', () => {
    const raw = JSON.stringify([conversation('old', '2026-01-01T00:00:00.000Z'), conversation('new')]);
    const loaded = parseConversations(raw);
    expect(loaded.damaged).toBe(false);
    expect(loaded.conversations.map((item) => item.id)).toEqual(['new', 'old']);
  });

  it('일부가 깨졌으면 나머지는 살리고 원본을 따로 보관한다', () => {
    const raw = JSON.stringify([conversation('ok'), { id: 'broken' }, null]);
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: raw });
    const loaded = loadConversations(storage);
    expect(loaded).toMatchObject({ damaged: true });
    expect(loaded.conversations.map((item) => item.id)).toEqual(['ok']);
    expect(storage.data.get(DAMAGED_BACKUP_KEY)).toBe(raw);
  });

  it('JSON이 깨졌어도 다음 저장 뒤에 원본이 남아 있다', () => {
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: '[{"id":' });
    updateConversations(storage, (current) => [conversation('new'), ...current]);
    expect(storage.data.get(DAMAGED_BACKUP_KEY)).toBe('[{"id":');
    expect(parseConversations(storage.data.get(CONVERSATIONS_KEY) ?? null).conversations).toHaveLength(1);
  });
});

describe('손상된 원본', () => {
  it('따로 옮기지 못하면 원본을 덮어쓰지 않고 저장 실패를 알린다', () => {
    const raw = `[{"id":"${'가'.repeat(2_000)}`;
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: raw }, 1_000);
    const result = updateConversations(storage, (current) => [conversation('new'), ...current]);
    expect(result).toMatchObject({ saved: false, conversations: [{ id: 'new' }] });
    expect(storage.data.get(CONVERSATIONS_KEY)).toBe(raw);
  });

  it('전체 삭제하면 따로 옮겨 둔 원본도 지운다', () => {
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: '[{"id":' });
    updateConversations(storage, () => [conversation('new')]);
    expect(clearConversations(storage)).toEqual({ conversations: [], saved: true });
    expect(storage.data.has(DAMAGED_BACKUP_KEY)).toBe(false);
    expect(storage.data.get(CONVERSATIONS_KEY)).toBe('[]');
  });
});

describe('대화 저장', () => {
  it('쓰기 직전에 저장소를 다시 읽어 다른 탭의 대화를 지우지 않는다', () => {
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: JSON.stringify([conversation('other-tab')]) });
    const result = updateConversations(storage, (current) =>
      upsertConversation(current, 'mine', [{ role: 'user', content: '내 질문' }], [], '2026-12-23T00:00:00.000Z'));
    expect(result.saved).toBe(true);
    expect(result.conversations.map((item) => item.id)).toEqual(['mine', 'other-tab']);
  });

  it('용량이 모자라면 오래된 대화부터 줄인다', () => {
    const storage = memoryStorage({}, 2_000);
    const many = Array.from({ length: 40 }, (_, index) => conversation(`c${index}`));
    const result = updateConversations(storage, () => many);
    expect(result.saved).toBe(true);
    expect(result.conversations.length).toBeLessThan(40);
    expect(result.conversations[0].id).toBe('c0');
  });

  it('한 건도 저장할 수 없으면 기존 기록을 지우지 않고 실패를 알린다', () => {
    const existing = JSON.stringify([conversation('keep')]);
    const storage = memoryStorage({ [CONVERSATIONS_KEY]: existing }, 1_000);
    const result = updateConversations(storage, (current) => [conversation('huge', undefined, '가'.repeat(5_000)), ...current]);
    expect(result.saved).toBe(false);
    expect(result.conversations[0].id).toBe('huge');
    expect(storage.data.get(CONVERSATIONS_KEY)).toBe(existing);
  });

  it('제목은 첫 질문에서 50자까지만 쓰고, 이후 저장에서 바꾸지 않는다', () => {
    const [created] = upsertConversation([], 'a', [{ role: 'user', content: '가'.repeat(60) }], [], '2026-12-23T00:00:00.000Z');
    expect(created.title).toBe(`${'가'.repeat(50)}...`);
    const [updated] = upsertConversation([created], 'a', [{ role: 'user', content: '다른 말' }], [], '2026-12-24T00:00:00.000Z');
    expect(updated).toMatchObject({ title: created.title, createdAt: created.createdAt });
  });
});
