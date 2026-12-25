'use client';

import { useEffect, useState } from 'react';

interface AnswerProgressProps {
  /** 지금 하는 일 (전광판과 같은 문구) */
  status: string;
  /** 질문을 접수한 시각 (ms) */
  startedAt: number;
}

/** 이보다 오래 걸리면 평소와 다르다고 알린다 */
const USUAL_SECONDS = 180;

export function formatElapsed(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// 입력칸 위 대기 표시: 매초 움직이는 시계로 멈추지 않았음을 보여 주고, 보통 걸리는 시간을 알린다
export function AnswerProgress({ status, startedAt }: AnswerProgressProps) {
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));

  return (
    <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 pt-2.5 sm:px-5">
      <span aria-hidden="true" className="led-board flex h-9 shrink-0 items-center gap-2 rounded-chip px-2.5">
        <span className="h-2 w-2 rounded-full bg-led animate-led" />
        <span className="led-text tabular min-w-[2.6em] text-right text-base leading-none">{formatElapsed(seconds)}</span>
      </span>
      <p className="min-w-0 text-sm leading-snug text-ink">
        <span className="font-bold">{status}</span>
        <span className="block text-xs text-ink-2">
          {seconds < USUAL_SECONDS
            ? '보통 1~3분 걸립니다.'
            : '평소보다 오래 걸립니다. 더 기다리거나, 중단하고 다시 물어보세요.'}
        </span>
      </p>
    </div>
  );
}
