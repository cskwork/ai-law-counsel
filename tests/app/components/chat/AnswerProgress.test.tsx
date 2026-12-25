import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerProgress, formatElapsed } from '@/app/components/chat/AnswerProgress';

describe('AnswerProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('지난 시간을 매초 바꾸고, 3분이 지나면 평소보다 오래 걸린다고 알린다', () => {
    render(<AnswerProgress status="자료 검토 중" startedAt={Date.now()} />);
    act(() => vi.advanceTimersByTime(65_000));
    expect(screen.getByText('1:05')).toBeInTheDocument();
    expect(screen.getByText(/보통 1~3분/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(120_000));
    expect(screen.getByText(/평소보다 오래 걸립니다/)).toBeInTheDocument();
  });

  it('초는 두 자리로 적는다', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(185)).toBe('3:05');
  });
});
