import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatContainer } from '@/app/components/chat/ChatContainer';
import { INTERRUPTED_NOTICE, type ChatEvent } from '@/lib/chat/thread';

const sse = (body: string) => new Response(body, { status: 200 });
const COMPLETE = 'data: {"type":"content","content":"완성된 답변"}\n\ndata: {"type":"done"}\n\n';

const question: ChatEvent = { id: 'evt-1', type: 'message', role: 'user', content: '질문입니다' };

describe('ChatContainer 저장과 복구', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('답변이 오기 전에 질문을 먼저 저장한다', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    const onSave = vi.fn();
    render(<ChatContainer onSave={onSave} />);
    fireEvent.click(screen.getByText('근로계약서 만들어줘'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toEqual([{ role: 'user', content: '근로계약서 만들어줘' }]);
  });

  it('답변을 받는 도중 화면을 떠나면 받은 부분과 안내를 저장한다', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"type":"content","content":"부분 답변"}\n\n'));
      },
    })))));
    const onSave = vi.fn();
    render(<ChatContainer onSave={onSave} />);
    fireEvent.click(screen.getByText('근로계약서 만들어줘'));
    await screen.findByText('부분 답변');

    fireEvent(window, new Event('pagehide'));
    const [messages, events] = onSave.mock.calls[onSave.mock.calls.length - 1];
    expect(messages[1]).toEqual({ role: 'assistant', content: '부분 답변' });
    expect(events[events.length - 1].content).toBe(INTERRUPTED_NOTICE);
    expect(events[events.length - 1].id).toMatch(/^evt-\d+$/);
    expect(new Set(events.map((event: ChatEvent) => event.id)).size).toBe(events.length);
  });

  it('답변 없이 저장된 대화를 열면 같은 질문을 한 번만 남기고 다시 받는다', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(sse(COMPLETE)));
    vi.stubGlobal('fetch', fetchMock);
    render(<ChatContainer initialEvents={[question]} initialMessages={[{ role: 'user', content: '질문입니다' }]} />);

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await screen.findByText('완성된 답변');
    expect(screen.getAllByText('질문입니다')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  });

  it('문서와 함께 보낸 질문은 문서 없이 다시 보내지 않는다', () => {
    render(
      <ChatContainer
        initialEvents={[{ ...question, content: '[계약서.pdf] 질문입니다' }]}
        initialMessages={[{ role: 'user', content: '질문입니다' }]}
      />,
    );
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
    expect(screen.getByText(/문서를 다시 첨부하면/)).toBeInTheDocument();
  });

  it('연달아 눌러도 한 번만 보내고, 2,000자를 넘으면 보내지 않는다', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(sse(COMPLETE)));
    vi.stubGlobal('fetch', fetchMock);
    render(<ChatContainer />);

    const input = screen.getByLabelText('법률 관련 질문');
    fireEvent.change(input, { target: { value: '가'.repeat(2001) } });
    expect(screen.getByRole('button', { name: '접수' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('2,001 / 2,000자');

    const suggestion = screen.getByText('근로계약서 만들어줘');
    suggestion.click();
    suggestion.click();
    await waitFor(() => expect(screen.getByText('완성된 답변')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
