import { useLayoutEffect, useRef, useState } from 'react';

interface CitationTextProps {
  label: string;
  text: string;
  /** 답변이 가리킨 항. 있으면 그 자리에서 열고 표시한다 */
  passage?: { before: string; target: string; after: string };
}

/** 표시한 항 위로 앞 문장이 조금 보이게 남기는 높이(px) */
const PEEK = 28;

// 원문 본문. 판결문은 수만 자가 될 수 있으므로 안에서 스크롤하고, 앞뒤로 더 있으면 글로 알린다
export function CitationText({ label, text, passage }: CitationTextProps) {
  const regionRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLSpanElement>(null);
  const markRef = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState({ above: false, below: false });

  const measure = () => {
    const region = regionRef.current;
    if (!region) return;
    const above = region.scrollTop > 4;
    const below = region.scrollHeight - region.clientHeight - region.scrollTop > 4;
    setHidden((prev) => (prev.above === above && prev.below === below ? prev : { above, below }));
  };

  useLayoutEffect(() => {
    const region = regionRef.current;
    const mark = markRef.current;
    if (region && mark) {
      region.scrollTop += mark.getBoundingClientRect().top - region.getBoundingClientRect().top - PEEK;
    }
    measure();
    // 휴대폰에서 고정된 입력창 뒤로 본문과 안내가 숨지 않게 필요한 만큼만 화면을 옮긴다
    boxRef.current?.scrollIntoView?.({ block: 'nearest' });
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text]);

  const more = hidden.above && hidden.below ? '앞뒤로 원문이 더 있습니다. 이 칸을 위아래로 밀어 보세요.'
    : hidden.below ? '아래로 원문이 더 있습니다. 이 칸을 밀어 보세요.'
      : '원문의 끝입니다. 앞부분은 이 칸을 아래로 당기면 보입니다.';

  return (
    <span ref={boxRef} className="block scroll-mb-32 scroll-mt-28">
      <span className="relative block">
        <span
          ref={regionRef}
          onScroll={measure}
          tabIndex={0}
          role="region"
          aria-label={label}
          className={`block overflow-y-auto whitespace-pre-wrap leading-relaxed text-ink-2 scrollbar-thin print:max-h-none print:overflow-visible ${passage ? 'max-h-[min(26rem,52svh)]' : 'max-h-80'}`}
        >
          {passage ? (
            <>
              {passage.before}
              <mark ref={markRef} className="block rounded-[3px] bg-way-law-tint px-1.5 py-1 text-ink">{passage.target}</mark>
              {passage.after.replace(/^\n/, '')}
            </>
          ) : text}
        </span>
        {hidden.above && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 block h-7 bg-gradient-to-b from-paper-2 to-transparent print:hidden" />}
        {hidden.below && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 block h-10 bg-gradient-to-t from-paper-2 to-transparent print:hidden" />}
      </span>
      {(hidden.above || hidden.below) && (
        <span className="mt-1.5 block min-h-[2.75em] sm:min-h-0 font-sign text-sm font-bold text-ink print:hidden">{more}</span>
      )}
    </span>
  );
}
