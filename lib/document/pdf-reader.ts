/** pdf-parse 2.x로 PDF 본문을 읽는다 (서버 전용) */
import path from 'path';
// 서버리스에는 DOMMatrix가 없으므로 이를 채워 주는 worker 모듈을 pdf-parse보다 먼저 불러와야 한다
import { CanvasFactory } from 'pdf-parse/worker';
import { PDFParse } from 'pdf-parse';

/**
 * 한글 글꼴의 문자 코드표. 없으면 macOS에서 만든 PDF나 KSCms-UHC-H 글꼴의 한글이 오류 없이 사라진다
 * - 배포 파일에 들어가도록 next.config.mjs의 outputFileTracingIncludes에도 적어 둔다
 */
const CMAP_DIR = path.join(process.cwd(), 'node_modules/pdfjs-dist/cmaps/');

export async function readPdfText(buffer: Buffer): Promise<{ text: string }> {
  const parser = new PDFParse({
    data: new Uint8Array(buffer),
    CanvasFactory,
    cMapUrl: CMAP_DIR,
    cMapPacked: true,
  });
  try {
    // 기본값은 페이지마다 "-- 1 of 3 --"을 끼워 넣는다
    const { text } = await parser.getText({ pageJoiner: '' });
    return { text: text.trim() };
  } finally {
    await parser.destroy();
  }
}
