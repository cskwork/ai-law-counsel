import { ToolCallIndicator } from './ToolCallIndicator';
import type { ProcessStep } from '@/lib/chat/thread';

interface ProcessLogProps {
  steps: readonly ProcessStep[];
  /** 이 묶음의 자료를 지금 확인하는 중인지 */
  active: boolean;
}

// 자료 확인 기록: 진행 중에는 펼쳐 보여 주고, 끝나면 한 줄로 접는다
export function ProcessLog({ steps, active }: ProcessLogProps) {
  const rows = (
    <ol>
      {steps.map((step) => (
        <li key={step.id}>
          <ToolCallIndicator
            toolName={step.toolName}
            status={step.done ? 'done' : active ? 'calling' : 'stopped'}
            summary={step.summary}
          />
        </li>
      ))}
    </ol>
  );

  if (active) return <div className="px-1 animate-settle">{rows}</div>;

  const doneCount = steps.filter((step) => step.done).length;
  return (
    <details className="group px-1 text-xs print:hidden">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-chip text-ink-2 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3 w-3 transition-transform duration-200 group-open:rotate-90" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 3.5 10.5 8 6 12.5" />
        </svg>
        법령과 판례를 {doneCount}번 확인했습니다
      </summary>
      <div className="pb-2 pl-5">{rows}</div>
    </details>
  );
}
