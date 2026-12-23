import { validateFile } from '@/lib/document/validator';
import { UnreadableDocumentError, extractFromTxt, extractFromPdf, extractFromDocx, applyTextLimit } from '@/lib/document/extractor';
import { MAX_EXTRACTED_TEXT_LENGTH } from '@/lib/constants';

/** 파일명에서 확장자 추출 */
function getFileType(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length >= 2 ? parts[parts.length - 1].toLowerCase() : '';
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return Response.json(
        { success: false, error: '파일이 첨부되지 않았습니다.' },
        { status: 400 },
      );
    }

    const fileName = file.name;
    const fileSize = file.size;

    // 파일 검증
    const validation = validateFile(fileName, fileSize);
    if (!validation.valid) {
      const status = validation.error?.includes('4.5MB') ? 413 : 400;
      return Response.json(
        { success: false, error: validation.error },
        { status },
      );
    }

    // 파일 버퍼 읽기 및 텍스트 추출 (형식별 lazy import로 불필요한 의존성 방지)
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileType = getFileType(fileName) as 'pdf' | 'docx' | 'txt';

    let rawText: string;
    if (fileType === 'txt') {
      rawText = extractFromTxt(buffer);
    } else if (fileType === 'pdf') {
      const { readPdfText } = await import('@/lib/document/pdf-reader');
      rawText = await extractFromPdf(buffer, { pdfParse: readPdfText });
    } else {
      const mammoth = await import('mammoth');
      rawText = await extractFromDocx(buffer, { mammoth });
    }

    // 스캔한 이미지 문서: 빈 문서를 분석 대상으로 넘기지 않는다
    if (!rawText.trim()) {
      return Response.json(
        { success: false, error: '문서에서 글자를 찾지 못했습니다. 스캔한 이미지라면 글자를 선택할 수 있는 파일로 바꿔 올려 주세요.' },
        { status: 422 },
      );
    }

    // 텍스트 길이 제한 (LLM 컨텍스트 보호) + 절단 메타데이터 산출 (공유 헬퍼)
    const { text: extractedText, truncated, originalLength: originalTextLength } =
      applyTextLimit(rawText, MAX_EXTRACTED_TEXT_LENGTH);

    return Response.json({
      success: true,
      data: {
        fileName,
        fileType,
        fileSize,
        extractedText,
        extractedTextLength: extractedText.length,
        truncated,
        originalTextLength,
      },
    });
  } catch (error) {
    if (error instanceof UnreadableDocumentError) {
      return Response.json(
        { success: false, error: '파일을 읽지 못했습니다. 파일이 손상되었거나 암호가 걸려 있는지 확인해 주세요.' },
        { status: 422 },
      );
    }
    console.error('[upload] 처리 실패:', error instanceof Error ? error.message : String(error));
    return Response.json(
      { success: false, error: '파일 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
      { status: 500 },
    );
  }
}
