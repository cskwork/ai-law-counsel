import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MessageBubble } from '@/app/components/chat/MessageBubble';

describe('MessageBubble', () => {
  describe('답변 속 전화번호와 볼드', () => {
    it('상담 기관 번호를 전화 링크로 만든다', () => {
      render(<MessageBubble role="assistant" content="고용노동부 상담센터 **1350**에 전화하세요." />);
      expect(screen.getByRole('link', { name: '1350 전화 걸기' })).toHaveAttribute('href', 'tel:1350');
    });

    it('부호로 끝나는 볼드에 조사가 붙어도 별표를 보여 주지 않는다', () => {
      const { container } = render(<MessageBubble role="assistant" content={'대략 **"한 달 치 임금"**이므로 **진정(체불 신고)**을 내세요.'} />);
      expect(container.textContent).not.toContain('**');
      expect(container.querySelectorAll('strong')).toHaveLength(2);
    });

    it('할 일 목록에 적힌 조문도 원문을 펼치는 단추로 만든다', () => {
      render(<MessageBubble role="assistant" content="1. 등기 후에 이사하세요 — 주택임대차보호법 제3조의3 제5항." />);
      expect(screen.getByRole('button', { name: '주택임대차보호법 제3조의3 제5항' })).toBeInTheDocument();
    });
  });

  describe('cite: 프로토콜 링크 렌더링', () => {
    it('cite: 링크를 CitationCard 버튼으로 렌더링해야 한다', () => {
      render(
        <MessageBubble
          role="assistant"
          content="참고: [민법 제750조](cite:statute/민법/750)를 확인하세요."
        />,
      );

      const button = screen.getByRole('button', { name: /민법 제750조/ });
      expect(button).toBeDefined();
    });

    it('공백이 포함된 cite: 링크도 CitationCard 버튼으로 렌더링해야 한다', () => {
      render(
        <MessageBubble
          role="assistant"
          content="[자동차손해배상 보장법 시행령 제3조](cite:statute/자동차손해배상 보장법 시행령/3)에서 규정하는 책임보험금의 한도 내에서 산정됩니다."
        />,
      );

      const button = screen.getByRole('button', { name: /자동차손해배상 보장법 시행령 제3조/ });
      expect(button).toBeInTheDocument();
    });

    it('cite: 링크가 일반 <a> 태그가 아닌 버튼으로 렌더링되어야 한다', () => {
      const { container } = render(
        <MessageBubble
          role="assistant"
          content="[민법 제750조](cite:statute/민법/750)"
        />,
      );

      const links = container.querySelectorAll('a[href=""]');
      expect(links.length).toBe(0);

      const citeLinks = container.querySelectorAll('a[href^="cite:"]');
      expect(citeLinks.length).toBe(0);
    });
  });

  describe('일반 링크 렌더링', () => {
    it('https: 링크를 target="_blank" <a> 태그로 렌더링해야 한다', () => {
      render(
        <MessageBubble
          role="assistant"
          content="[법률정보센터](https://www.law.go.kr)"
        />,
      );

      const link = screen.getByRole('link', { name: /법률정보센터/ });
      expect(link.getAttribute('href')).toBe('https://www.law.go.kr');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    });
  });

  describe('XSS 방어', () => {
    it('javascript: 프로토콜 링크를 차단해야 한다', () => {
      const { container } = render(
        <MessageBubble
          role="assistant"
          content="[악성링크](javascript:alert('xss'))"
        />,
      );

      const dangerousLinks = container.querySelectorAll('a[href^="javascript:"]');
      expect(dangerousLinks.length).toBe(0);
    });
  });
});
