// 헤더 LED 전광판: 현재 처리 중인 창구(도구)와 상태를 표시하고 스크린리더에 알림
interface StatusBoardProps {
  status: string;
  active: boolean;
}

export function StatusBoard({ status, active }: StatusBoardProps) {
  return (
    // 휴대폰에서는 입력칸 위 대기 표시가 대신하므로 읽어 주는 문구만 남긴다
    <div
      className="sm:ml-auto sm:w-60"
      role="status"
      aria-live="polite"
      aria-label={`진행 상태: ${status}`}
    >
      <div
        aria-hidden="true"
        className="led-board hidden h-9 items-center gap-2.5 rounded-chip px-3 sm:flex"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full bg-led shadow-[0_0_6px_rgb(var(--led)/0.8)] ${active ? 'animate-led' : 'opacity-40'}`}
        />
        <span className="led-text truncate text-[0.95rem] leading-none">{status}</span>
      </div>
      <span className="sr-only">{status}</span>
    </div>
  );
}
