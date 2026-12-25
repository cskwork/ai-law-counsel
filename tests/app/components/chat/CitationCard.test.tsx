import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CitationCard } from '@/app/components/chat/CitationCard';

describe('CitationCard', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('JSON 응답이면 인용 내용을 렌더링해야 한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              type: 'statute',
              name: '민법',
              articleNumber: '750',
              fullText: '고의 또는 과실로 인한 손해배상.',
              externalUrl: 'https://www.law.go.kr/법령/민법/제750조',
              verified: true,
              fetchedAt: '2026-04-08T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );

    render(<CitationCard citeUrl="cite:statute/민법/750">민법 제750조</CitationCard>);

    fireEvent.click(screen.getByRole('button', { name: '민법 제750조' }));

    await waitFor(() => {
      expect(screen.getByText('고의 또는 과실로 인한 손해배상.')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /law.go.kr에서 보기/ })).toBeInTheDocument();
    });
  });

  it('펼침 시 AI 요약과 공식 원문 대조 안내문을 노출해야 한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              type: 'statute',
              name: '민법',
              articleNumber: '750',
              fullText: '고의 또는 과실로 인한 손해배상.',
              externalUrl: 'https://www.law.go.kr/법령/민법/제750조',
              verified: true,
              fetchedAt: '2026-04-08T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );

    render(<CitationCard citeUrl="cite:statute/민법/750">민법 제750조</CitationCard>);

    fireEvent.click(screen.getByRole('button', { name: '민법 제750조' }));

    await waitFor(() => {
      expect(screen.getByText('답변이 이 원문과 맞는지 비교해 보세요.')).toBeInTheDocument();
    });
  });

  it('검증되지 않은 인용은 검증 대기 중 안내를 표시해야 한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              type: 'statute',
              name: '민법',
              articleNumber: '750',
              fullText: '고의 또는 과실로 인한 손해배상.',
              externalUrl: 'https://www.law.go.kr/법령/민법/제750조',
              verified: false,
              fetchedAt: '2026-04-08T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );

    render(<CitationCard citeUrl="cite:statute/민법/750">민법 제750조</CitationCard>);

    fireEvent.click(screen.getByRole('button', { name: '민법 제750조' }));

    await waitFor(() => {
      const pending = screen.getByText('검증 대기 중');
      expect(pending).toBeInTheDocument();
      expect(pending.closest('span')?.getAttribute('title')).toContain('직접 확인');
    });
  });

  it('HTML 에러 페이지가 와도 JSON 파싱 예외를 사용자 에러 메시지로 처리해야 한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          '<!DOCTYPE html><html><body>404</body></html>',
          {
            status: 404,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          },
        ),
      ),
    );

    render(<CitationCard citeUrl="cite:statute/민법/750">민법 제750조</CitationCard>);

    fireEvent.click(screen.getByRole('button', { name: '민법 제750조' }));

    await waitFor(() => {
      expect(
        screen.getByText('인용 서비스 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해주세요.'),
      ).toBeInTheDocument();
    });
  });

  describe('항까지 적은 인용', () => {
    const fullText = '임차권등기명령\n제3조의3(임차권등기명령)\n① 첫째 항 본문\n1. 첫째 호\n⑤ 이사해도 권리를 잃지 않는다.\n⑥ 여섯째 항';
    const open = (paragraph: number) => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
        success: true,
        data: { type: 'statute', name: '주택임대차보호법', articleNumber: '3-3', fullText, externalUrl: 'https://www.law.go.kr/', verified: true, fetchedAt: '2026-12-25T00:00:00.000Z' },
      }), { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      render(<CitationCard citeUrl={`cite:statute/주택임대차보호법/3의3/${paragraph}`}>조문</CitationCard>);
      fireEvent.click(screen.getByRole('button', { name: '조문' }));
      return fetchMock;
    };

    it('그 항만 표시하고 그 자리로 옮기며, 원문이 더 있다고 알린다', async () => {
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1754);
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320);
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        return { top: this.tagName === 'MARK' ? 988 : 0 } as DOMRect;
      });
      const fetchMock = open(5);

      const region = await screen.findByRole('region', { name: '주택임대차보호법 원문' });
      expect(region.querySelector('mark')?.textContent).toBe('⑤ 이사해도 권리를 잃지 않는다.');
      expect(region.scrollTop).toBeGreaterThan(900);
      expect(region.textContent).toContain('① 첫째 항 본문\n1. 첫째 호');
      expect(region.textContent).toContain('⑥ 여섯째 항');
      expect(screen.getByText('주택임대차보호법 제3조의3 제5항')).toBeInTheDocument();
      expect(screen.getByText(/앞뒤로 원문이 더 있습니다/)).toBeInTheDocument();
      expect(String(fetchMock.mock.calls[0][0])).toContain(new URLSearchParams({ article: '3의3' }).toString());
    });

    it('원문에 없는 항이면 없다고 밝힌다', async () => {
      open(12);
      expect(await screen.findByText(/제12항 표시가 없습니다/)).toBeInTheDocument();
    });
  });
});
