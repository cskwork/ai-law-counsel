import { toolLabel, toolWayLine, type WayLine } from '@/lib/chat/tool-labels';
import { LoadingDots } from '@/app/components/common/LoadingDots';

/** stopped: 결과를 받기 전에 답변이 끝나거나 중단됨 */
export type ToolCallStatus = 'calling' | 'done' | 'stopped';

interface ToolCallIndicatorProps {
  toolName: string;
  status: ToolCallStatus;
  summary?: string;
}

const WAY_DOT: Record<WayLine, string> = {
  law: 'bg-way-law',
  precedent: 'bg-way-precedent',
  admin: 'bg-way-admin',
  neutral: 'bg-ink-3',
};

// 창구 처리 기록 한 줄: 어떤 창구(도구)가 질문을 받아 처리 중/완료했는지 표시
export function ToolCallIndicator({ toolName, status, summary }: ToolCallIndicatorProps) {
  const done = status === 'done';

  return (
    <div className="flex items-center gap-2.5 py-1 text-xs">
      <span aria-hidden="true" className={`h-1.5 w-5 shrink-0 rounded-full ${WAY_DOT[toolWayLine(toolName)]} ${done ? '' : 'opacity-60'}`} />
      <span className={`shrink-0 font-sign font-bold ${done ? 'text-ink' : 'text-ink-2'}`}>{toolLabel(toolName)}</span>
      {status === 'calling' && (
        <span className="flex items-center gap-1.5 text-ink-3">
          처리 중
          <LoadingDots />
        </span>
      )}
      {status === 'stopped' && <span className="text-ink-3">중단됨</span>}
      {done && <span className="min-w-0 truncate text-ink-3">{summary ?? '완료'}</span>}
    </div>
  );
}
