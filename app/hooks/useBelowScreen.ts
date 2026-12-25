'use client';

import { useEffect, useState, type RefObject } from 'react';

/** 입력칸이 가리는 아래쪽 높이 */
const DOCK_MARGIN = '0px 0px -160px 0px';

/** 요소의 윗부분이 아직 화면 아래에 있는지. 한 번 화면에 들어오면 더 확인하지 않는다 */
export function useBelowScreen(target: RefObject<Element>, active: boolean): boolean {
  const [below, setBelow] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!active || !element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      const waiting = !entry.isIntersecting && entry.boundingClientRect.top > 0;
      setBelow(waiting);
      if (!waiting) observer.disconnect();
    }, { rootMargin: DOCK_MARGIN });
    observer.observe(element);
    return () => {
      observer.disconnect();
      setBelow(false);
    };
  }, [target, active]);

  return below;
}
