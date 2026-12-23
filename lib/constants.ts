// 채팅 API 메시지 제한 (서버 검증 + 클라이언트 windowing 공유)
export const MAX_CONTEXT_MESSAGES = 50;
export const MAX_CONTEXT_CHARACTERS = 20_000;
export const MAX_USER_MESSAGE_LENGTH = 2_000;
export const MAX_CONTEXT_MESSAGE_LENGTH = 50_000;

// 문서 업로드 제한
export const MAX_FILE_SIZE = 4_500_000; // 4.5MB (Vercel payload 제한)
export const SUPPORTED_FILE_TYPES = ['pdf', 'docx', 'txt'] as const;
export const MAX_EXTRACTED_TEXT_LENGTH = 50_000; // LLM 컨텍스트 보호

// 답변마다 붙는 면책 문구 (시스템 프롬프트와 복사·저장 텍스트가 함께 사용)
export const DISCLAIMER =
  '이 답변은 AI 기반 법률 정보이며, 정식 법률 자문이 아닙니다. 구체적인 사안은 변호사와 상담하시기 바랍니다.';
