'use client';

import { useState, useCallback, useEffect } from 'react';

const STORAGE_KEY = 'font-size-level';
const MIN_LEVEL = 0;
const MAX_LEVEL = 4;
const DEFAULT_LEVEL = 2;

// 14px ~ 18px (1px 단위)
const FONT_SIZES = [14, 15, 16, 17, 18] as const;

/** 폰트 크기 조절 훅 (localStorage 영속 + rem 스케일링) */
export function useFontSize() {
  const [level, setLevel] = useState(DEFAULT_LEVEL);

  // 초기화: localStorage에서 복원
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = Number(stored);
      if (stored !== null && Number.isInteger(parsed) && parsed >= MIN_LEVEL && parsed <= MAX_LEVEL) {
        setLevel(parsed);
      }
    } catch {
      // 저장소 접근 불가 시 기본 크기 사용
    }
  }, []);

  // level 변경 시 루트 font-size 적용 + 저장
  useEffect(() => {
    document.documentElement.style.fontSize = `${FONT_SIZES[level]}px`;
    try {
      localStorage.setItem(STORAGE_KEY, String(level));
    } catch {
      // 저장 실패는 무시 (현재 세션에는 적용됨)
    }
  }, [level]);

  const increase = useCallback(() => {
    setLevel((prev) => Math.min(prev + 1, MAX_LEVEL));
  }, []);

  const decrease = useCallback(() => {
    setLevel((prev) => Math.max(prev - 1, MIN_LEVEL));
  }, []);

  return {
    level,
    sizePx: FONT_SIZES[level],
    canIncrease: level < MAX_LEVEL,
    canDecrease: level > MIN_LEVEL,
    increase,
    decrease,
  };
}
