import { test, expect, type APIRequestContext } from '@playwright/test';
import { KOREAN_PDF_TEXT, buildKoreanPdf, buildPdf } from '../helpers/minimal-pdf';
import path from 'path';
import fs from 'fs';

const FIXTURE_DIR = path.join(__dirname, 'fixtures');

test.describe('POST /api/upload', () => {
  test('TXT 파일 업로드 시 추출된 텍스트를 반환해야 한다', async ({ request }) => {
    const filePath = path.join(FIXTURE_DIR, 'sample-contract.txt');
    const fileContent = fs.readFileSync(filePath);

    const response = await request.post('/api/upload', {
      multipart: {
        file: {
          name: 'sample-contract.txt',
          mimeType: 'text/plain',
          buffer: fileContent,
        },
      },
    });

    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.fileName).toBe('sample-contract.txt');
    expect(body.data.fileType).toBe('txt');
    expect(body.data.extractedText).toContain('제1조');
    expect(body.data.extractedText).toContain('보증금');
    expect(body.data.extractedTextLength).toBeGreaterThan(0);
    expect(body.data.fileSize).toBeGreaterThan(0);
  });

  test('빈 파일 업로드 시 400 에러를 반환해야 한다', async ({ request }) => {
    const response = await request.post('/api/upload', {
      multipart: {
        file: {
          name: 'empty.txt',
          mimeType: 'text/plain',
          buffer: Buffer.alloc(0),
        },
      },
    });

    expect(response.status()).toBe(400);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toBeTruthy();
  });

  test('미지원 파일 형식 업로드 시 400 에러를 반환해야 한다', async ({ request }) => {
    const response = await request.post('/api/upload', {
      multipart: {
        file: {
          name: 'image.png',
          mimeType: 'image/png',
          buffer: Buffer.from('fake-png-data'),
        },
      },
    });

    expect(response.status()).toBe(400);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain('지원하지 않는 파일 형식');
  });

  test('크기 초과 파일 업로드 시 413 에러를 반환해야 한다', async ({ request }) => {
    // 4.5MB + 1 byte
    const oversizedBuffer = Buffer.alloc(4_500_001, 'a');

    const response = await request.post('/api/upload', {
      multipart: {
        file: {
          name: 'large.txt',
          mimeType: 'text/plain',
          buffer: oversizedBuffer,
        },
      },
    });

    expect(response.status()).toBe(413);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain('4.5MB');
  });

  test('파일 없이 요청 시 400 에러를 반환해야 한다', async ({ request }) => {
    const response = await request.post('/api/upload', {
      multipart: {},
    });

    expect(response.status()).toBe(400);

    const body = await response.json();
    expect(body.success).toBe(false);
  });

  const uploadPdf = (request: APIRequestContext, buffer: Buffer) =>
    request.post('/api/upload', {
      multipart: { file: { name: 'test.pdf', mimeType: 'application/pdf', buffer } },
    });

  test('PDF 업로드 시 200 응답 및 텍스트를 추출해야 한다', async ({ request }) => {
    const response = await uploadPdf(request, buildPdf('Lease deposit 100'));

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.fileType).toBe('pdf');
    expect(body.data.extractedText).toBe('Lease deposit 100');
  });

  for (const encoding of ['KSCms-UHC-H', 'Identity-H'] as const) {
    test(`ToUnicode 표가 없는 한글 PDF(${encoding})의 글자를 빠뜨리지 않아야 한다`, async ({ request }) => {
      const response = await uploadPdf(request, buildKoreanPdf(encoding));

      expect(response.status()).toBe(200);
      expect((await response.json()).data.extractedText).toBe(KOREAN_PDF_TEXT);
    });
  }

  test('손상된 파일은 422와 이유로 거부해야 한다', async ({ request }) => {
    const response = await uploadPdf(request, Buffer.from('not a pdf'));

    expect(response.status()).toBe(422);
    expect((await response.json()).error).toContain('파일을 읽지 못했습니다');
  });

  test('글자가 없는 PDF(스캔 이미지)는 이유와 함께 거부해야 한다', async ({ request }) => {
    const response = await uploadPdf(request, buildPdf(''));

    expect(response.status()).toBe(422);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain('글자를 찾지 못했습니다');
  });
});
