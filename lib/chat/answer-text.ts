/** 답변 마크다운을 문서나 메신저에 붙여 넣을 수 있는 일반 텍스트로 바꾼다 */
import { DISCLAIMER } from '@/lib/constants';
import type { SourceItem } from '@/lib/utils/sse';
import { sanitizeContent } from '@/lib/utils/sanitize-content';

const SOURCE_TYPE_LABEL: Record<SourceItem['type'], string> = {
  law: '법령',
  precedent: '판례',
  admin_rule: '행정규칙',
};

export function markdownToPlainText(markdown: string): string {
  return sanitizeContent(markdown)
    // cite: 링크는 앱 안에서만 열리므로 이름만 남긴다
    .replace(/\[([^\]]+)\]\(cite:[^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)]*)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*\n/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
}

/** 답변 본문 + 참조 출처 + 면책 문구 */
export function formatAnswerText(markdown: string, sources: readonly SourceItem[] = []): string {
  const body = markdownToPlainText(markdown);
  const parts = [body];
  if (sources.length > 0) {
    parts.push([
      '참조 출처',
      ...sources.map((source) =>
        `- [${SOURCE_TYPE_LABEL[source.type]}] ${source.name}${source.url ? `\n  ${source.url}` : ''}`),
    ].join('\n'));
  }
  if (!body.includes('법률 자문이 아닙니다')) parts.push(DISCLAIMER);
  return parts.join('\n\n');
}
