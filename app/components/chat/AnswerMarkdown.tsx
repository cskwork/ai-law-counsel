import ReactMarkdown, { type Components, defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CitationCard } from './CitationCard';
import { PhoneLink } from '@/app/components/common/PhoneLink';
import { prepareAnswerMarkdown } from '@/lib/chat/answer-markdown';

/** 조문 인용(cite:)과 전화(tel:) 주소를 허용하는 URL 변환기 */
function answerUrlTransform(url: string): string {
  if (url.startsWith('cite:') || /^tel:[\d-]+$/.test(url)) return url;
  return defaultUrlTransform(url);
}

// 법률 콘텐츠 가독성 최적화 커스텀 렌더러
const markdownComponents: Components = {
  h2: ({ children }) => (
    <h2 className="mb-3 mt-8 border-b border-rule pb-2 font-sign text-[1.15rem] font-extrabold tracking-[-0.01em] text-ink first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-5 flex items-center gap-2 font-sign text-[0.95rem] font-bold text-ink">
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-sign" />
      <span>{children}</span>
    </h3>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-4 rounded-[4px] border border-rule bg-paper-2 px-4 py-2.5 text-base not-italic text-ink-2 [&>p]:my-1">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-[4px] border border-rule scrollbar-thin">
      <table className="my-0 w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-rule-strong bg-paper-2">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2.5 text-left font-sign text-xs font-bold text-ink">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="tabular border-t border-rule px-3 py-2.5 align-top text-ink-2">{children}</td>
  ),
  tr: ({ children }) => (
    <tr className="transition-colors hover:bg-paper-2/70">{children}</tr>
  ),
  hr: () => <hr className="my-6 border-rule" />,
  a: ({ href, children }) => {
    // cite: 프로토콜 감지 시 CitationCard 렌더링
    if (href && href.startsWith('cite:')) {
      return <CitationCard citeUrl={href}>{children}</CitationCard>;
    }
    if (href?.startsWith('tel:')) return <PhoneLink number={href.slice(4)} />;
    // 일반 링크
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="text-way-law underline decoration-way-law/40 underline-offset-[3px] hover:decoration-way-law">
        {children}
      </a>
    );
  },
};

const PROSE_CLASS = 'prose prose-base max-w-none break-words prose-headings:text-ink prose-p:my-2.5 prose-p:leading-[1.8] prose-p:text-ink-2 prose-li:my-0.5 prose-li:leading-[1.8] prose-li:text-ink-2 prose-li:marker:text-ink-3 prose-ol:my-2.5 prose-ul:my-2.5 prose-strong:font-bold prose-strong:text-ink prose-code:rounded-chip prose-code:bg-paper-2 prose-code:px-1.5 prose-code:py-0.5 prose-code:text-[0.875em] prose-code:font-normal prose-code:text-ink prose-code:before:content-none prose-code:after:content-none prose-pre:my-3 prose-pre:rounded-[4px] prose-pre:bg-ink prose-pre:text-paper';

interface AnswerMarkdownProps {
  content: string;
  className?: string;
}

// 법률 글 본문: 조문은 눌러서 원문을 펼치고, 전화번호는 눌러서 건다
export function AnswerMarkdown({ content, className = '' }: AnswerMarkdownProps) {
  return (
    <div className={`${PROSE_CLASS} ${className}`}>
      <ReactMarkdown urlTransform={answerUrlTransform} remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {prepareAnswerMarkdown(content)}
      </ReactMarkdown>
    </div>
  );
}
