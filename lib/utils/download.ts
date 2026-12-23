/** 브라우저에서 만든 텍스트를 파일로 내려받는다 */
export function downloadText(fileName: string, content: string, mimeType = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // 일부 브라우저는 click 직후 URL을 회수하면 저장에 실패한다
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
