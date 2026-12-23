const HELVETICA = ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];

/** 글자 한 줄이 든 최소 PDF를 만든다 */
export function buildPdf(text: string): Buffer {
  return assemblePdf(`(${text})`, HELVETICA);
}

/** buildKoreanPdf에 들어 있는 글 */
export const KOREAN_PDF_TEXT = '임대차보증금일억원';

/** KOREAN_PDF_TEXT를 글꼴 인코딩별 문자 코드로 적은 값 */
const KOREAN_CODES = {
  /** 완성형 코드 */
  'KSCms-UHC-H': 'C0D3B4EBC2F7BAB8C1F5B1DDC0CFBEEFBFF8',
  /** macOS Quartz: Adobe-Korea1 글리프 번호 */
  'Identity-H': '0A5006000B3008010AD004D80A4C09B00A17',
} as const;

/** ToUnicode 표가 없는 한글 CID 글꼴 PDF. 문자 코드표(cmap)가 있어야만 읽힌다 */
export function buildKoreanPdf(encoding: keyof typeof KOREAN_CODES): Buffer {
  return assemblePdf(`<${KOREAN_CODES[encoding]}>`, [
    `<< /Type /Font /Subtype /Type0 /BaseFont /Batang /Encoding /${encoding} /DescendantFonts [6 0 R] >>`,
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /Batang /CIDSystemInfo << /Registry (Adobe) /Ordering (Korea1) /Supplement 0 >> /FontDescriptor 7 0 R >>',
    '<< /Type /FontDescriptor /FontName /Batang /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 900 /Descent -200 /CapHeight 700 /StemV 80 >>',
  ]);
}

/** fontObjects의 첫 객체 번호는 5다 */
function assemblePdf(textOperand: string, fontObjects: readonly string[]): Buffer {
  const stream = `BT /F1 12 Tf 40 100 Td ${textOperand} Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...fontObjects,
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}
