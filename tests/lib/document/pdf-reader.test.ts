// @vitest-environment node
import { existsSync } from 'fs';
import { describe, expect, it } from 'vitest';
import nextConfig from '@/next.config.mjs';
import { readPdfText } from '@/lib/document/pdf-reader';
import { KOREAN_PDF_TEXT, buildKoreanPdf, buildPdf } from '../../helpers/minimal-pdf';

describe('readPdfText (실제 pdf-parse)', () => {
  it('PDF 본문만 돌려준다', async () => {
    await expect(readPdfText(buildPdf('Lease deposit 100'))).resolves.toEqual({ text: 'Lease deposit 100' });
  });

  it.each(['KSCms-UHC-H', 'Identity-H'] as const)('ToUnicode 표가 없는 한글 글꼴(%s)도 읽는다', async (encoding) => {
    await expect(readPdfText(buildKoreanPdf(encoding))).resolves.toEqual({ text: KOREAN_PDF_TEXT });
  });

  it('한글 문자 코드표를 업로드 함수의 배포 파일에 넣는다', () => {
    expect(nextConfig.experimental?.outputFileTracingIncludes?.['/api/upload'])
      .toEqual(['./node_modules/pdfjs-dist/cmaps/**/*']);
    expect(existsSync('node_modules/pdfjs-dist/cmaps/KSCms-UHC-H.bcmap')).toBe(true);
  });

  it('PDF가 아니면 실패한다', async () => {
    await expect(readPdfText(Buffer.from('not a pdf'))).rejects.toThrow();
  });
});
