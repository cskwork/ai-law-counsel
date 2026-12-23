'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';

const FEEDBACK_MS = 2000;

/** 클립보드 복사와 2초간의 결과 표시 */
export function useCopy(content: string): { state: CopyState; copy: () => Promise<void> } {
  const [state, setState] = useState<CopyState>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const copy = useCallback(async () => {
    let next: CopyState = 'copied';
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      next = 'failed';
    }
    clearTimeout(timerRef.current);
    setState(next);
    timerRef.current = setTimeout(() => setState('idle'), FEEDBACK_MS);
  }, [content]);

  return { state, copy };
}
