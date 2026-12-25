'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_USER_MESSAGE_LENGTH } from '@/lib/constants';

interface ChatInputProps {
  onSend: (message: string) => void;
  /** 답변 생성 중단 (스트리밍 중에만 노출) */
  onStop: () => void;
  /** 답변을 받는 중: 다음 질문을 미리 쓸 수 있지만 보낼 수는 없다 */
  streaming: boolean;
  /** 대화를 읽는 중: 한 줄로 줄여 답변 자리를 넓힌다 */
  compact?: boolean;
  draft?: string;
  /** 입력창 위 첨부 표시 */
  attachment?: ReactNode;
  /** 입력창 아래 왼쪽 도구 (파일 첨부) */
  tools?: ReactNode;
}

/** 이 길이부터 글자 수를 보여 준다 */
const COUNTER_FROM = MAX_USER_MESSAGE_LENGTH * 0.8;
const MAX_HEIGHT_PX = 200;

function supportsFieldSizing(): boolean {
  return typeof CSS !== 'undefined' && (CSS.supports?.('field-sizing', 'content') ?? false);
}

// 질문 접수대: 입력창, 첨부, 글자 수, 접수/중단
export function ChatInput({ onSend, onStop, streaming, compact = false, draft = '', attachment, tools }: ChatInputProps) {
  const [input, setInput] = useState(draft);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 미리 채운 질문은 바로 고치거나 보낼 수 있게 커서를 둔다
  useEffect(() => {
    if (!draft) return;
    const field = textareaRef.current;
    field?.focus();
    field?.setSelectionRange(draft.length, draft.length);
  }, [draft]);

  // CSS field-sizing: content를 지원하지 않는 브라우저만 JS로 높이를 맞춘다
  useEffect(() => {
    const field = textareaRef.current;
    if (!field || supportsFieldSizing()) return;
    field.style.height = 'auto';
    if (input) field.style.height = `${Math.min(field.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [input]);

  const length = input.trim().length;
  const tooLong = length > MAX_USER_MESSAGE_LENGTH;
  const canSend = !streaming && length > 0 && !tooLong;

  const handleSubmit = () => {
    if (!canSend) return;
    onSend(input.trim());
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // 한글 IME 조합 중 Enter는 전송하지 않음 (keyCode 229: 조합 중 keydown을 보내는 브라우저 대응)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const placeholder = streaming ? '다음 질문 적기' : compact ? '이어서 질문하기' : '법률 관련 질문을 입력하세요...';

  return (
    <div className={`mx-auto max-w-6xl px-3 sm:px-5 ${compact ? 'py-2 sm:py-2.5' : 'py-2.5 sm:py-3.5'}`}>
      {attachment}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-end rounded-[4px] border border-rule-strong bg-paper transition-colors focus-within:border-sign focus-within:ring-2 focus-within:ring-sign/25">
        <label htmlFor="chat-input" className="sr-only">
          법률 관련 질문
        </label>
        <textarea
          id="chat-input"
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          aria-invalid={tooLong}
          aria-describedby={length >= COUNTER_FROM ? 'chat-input-count' : undefined}
          className={`block max-h-[12.5rem] w-full resize-none overflow-y-auto bg-transparent text-base leading-normal text-ink [field-sizing:content] placeholder:text-ink-3 focus:outline-none focus-visible:outline-none ${
            compact ? 'col-start-2 row-start-1 min-h-[3.25rem] px-1.5 py-3.5' : 'col-span-3 row-start-1 min-h-[2.75rem] px-3.5 pb-1 pt-3'
          }`}
        />
        <div className={`col-start-1 min-w-0 p-1 ${compact ? 'row-start-1' : 'col-span-2 row-start-2'}`}>{tools}</div>
        <div className={`col-start-3 flex items-center gap-3 p-1 ${compact ? 'row-start-1' : 'row-start-2'}`}>
          {length >= COUNTER_FROM && (
            <span id="chat-input-count" role={tooLong ? 'alert' : undefined} className={`tabular text-xs ${tooLong ? 'font-bold text-error' : 'text-ink-3'}`}>
              {tooLong && <span className="sr-only">질문이 너무 깁니다. </span>}
              {length.toLocaleString()} / {MAX_USER_MESSAGE_LENGTH.toLocaleString()}자
            </span>
          )}
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-11 items-center gap-2 rounded-[4px] border border-error/60 bg-paper px-4 font-sign text-base font-bold text-error transition-colors hover:bg-error-tint"
            >
              <span aria-hidden="true" className="h-3 w-3 rounded-[2px] bg-current" />
              중단
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSend}
              className="flex h-11 items-center gap-2 rounded-[4px] bg-sign px-5 font-sign text-base font-bold text-sign-ink transition-[background-color,transform] duration-150 hover:bg-sign-hover active:translate-y-px disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink-3"
            >
              접수
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8h9.5M8.5 4 12.5 8l-4 4" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
