import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeadlineCalculator } from '@/app/components/deadline/DeadlineCalculator';

describe('DeadlineCalculator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('날짜를 넣으면 마지막 날과 남은 날짜를 보여 준다', () => {
    render(<DeadlineCalculator initialRuleId="unfair-dismissal" />);
    expect(screen.queryByRole('button', { name: '달력 파일로 저장' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('해고된 날'), { target: { value: '2026-12-01' } });
    expect(screen.getAllByText('2027년 3월 1일 (월)').length).toBeGreaterThan(0);
    expect(screen.getByText('68일 남았습니다')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '달력 파일로 저장' })).toBeInTheDocument();
  });

  it('지난 날짜면 포기하지 말고 확인하라고 안내한다', () => {
    render(<DeadlineCalculator initialRuleId="unfair-dismissal" />);
    fireEvent.change(screen.getByLabelText('해고된 날'), { target: { value: '2026-01-05' } });
    expect(screen.getByText('계산상 지난 날짜입니다')).toBeInTheDocument();
    expect(screen.getByText(/기한이 지났다고 단정하지 마세요/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '달력 파일로 저장' })).not.toBeInTheDocument();
  });

  it('회사가 지급할 기한은 사용자의 할 일처럼 쓰지 않는다', () => {
    render(<DeadlineCalculator initialRuleId="final-pay" />);
    fireEvent.change(screen.getByLabelText('퇴직한 날'), { target: { value: '2026-12-20' } });
    expect(screen.getByText('회사가 이날까지 지급해야 합니다')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('퇴직한 날'), { target: { value: '2026-11-02' } });
    expect(screen.getByText(/회사가 지급해야 할 날이 지난 것으로 계산됩니다/)).toBeInTheDocument();
    expect(screen.queryByText(/단정하지 마세요/)).not.toBeInTheDocument();
  });

  it('뜻이 다른 날짜는 비우고 주소에는 상황만 남긴다', () => {
    render(<DeadlineCalculator initialRuleId="unfair-dismissal" />);
    fireEvent.change(screen.getByLabelText('해고된 날'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: '집과 가게' }));
    expect(screen.getByLabelText('임대차 계약이 끝나는 날')).toHaveValue('');
    expect(window.location.search).toBe('?rule=lease-renewal');
  });

  it('없는 규칙이 주소에 있으면 첫 상황을 보여 준다', () => {
    render(<DeadlineCalculator initialRuleId="nope" />);
    expect(screen.getByRole('heading', { name: '부당해고 구제신청' })).toBeInTheDocument();
  });
});
