import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/app/components/chat/Sidebar';
import type { StoredConversation } from '@/app/types/conversation';

const conversation: StoredConversation = {
  id: 'a',
  title: '보증금 질문',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  messages: [{ role: 'user', content: '보증금 질문' }],
  events: [],
};

function renderSidebar(props: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
  render(
    <Sidebar isOpen conversations={[conversation]} activeId={null} onClose={vi.fn()} onSelect={vi.fn()}
      onDelete={vi.fn()} onDeleteAll={vi.fn()} onNew={vi.fn()} {...props} />,
  );
}

describe('Sidebar 삭제 되돌리기', () => {
  afterEach(cleanup);

  it('삭제한 대화를 되돌릴 수 있고, 되돌린 뒤에는 안내가 사라진다', () => {
    const onRestore = vi.fn();
    renderSidebar({ onRestore });
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /보증금 질문.*삭제|대화 삭제/ }));
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(onRestore).toHaveBeenCalledWith(conversation);
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();
  });

  it('읽지 못한 기록이 있으면 원본을 보관했다고 알린다', () => {
    renderSidebar({ problem: 'damaged' });
    expect(screen.getByText(/따로 보관했습니다/)).toBeInTheDocument();
  });
});
