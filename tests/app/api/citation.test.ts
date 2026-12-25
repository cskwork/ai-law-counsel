import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { LawSearchResult, LawDetail, PrecedentSearchResult, PrecedentDetail } from '@/lib/law/types';

vi.mock('@/lib/law/client', () => ({
  createLawApiClient: vi.fn(() => ({})),
}));

vi.mock('@/lib/law/search-law', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/law/search-law')>()),
  searchLaw: vi.fn(),
}));

vi.mock('@/lib/law/get-law-detail', () => ({
  getLawDetail: vi.fn(),
}));

vi.mock('@/lib/law/get-public-law-article', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/law/get-public-law-article')>()),
  getPublicLawArticle: vi.fn(),
}));

vi.mock('@/lib/law/search-precedent', () => ({
  searchPrecedent: vi.fn(),
}));

vi.mock('@/lib/law/get-precedent-detail', () => ({
  getPrecedentDetail: vi.fn(),
}));

import { createLawApiClient } from '@/lib/law/client';
import { searchLaw } from '@/lib/law/search-law';
import { getLawDetail } from '@/lib/law/get-law-detail';
import { PublicLawNotFoundError, getPublicLawArticle } from '@/lib/law/get-public-law-article';
import { searchPrecedent } from '@/lib/law/search-precedent';
import { getPrecedentDetail } from '@/lib/law/get-precedent-detail';

const importRoute = () => import('@/app/api/citation/route');

function createRequest(params: Record<string, string>): Request {
  const url = new URL('http://localhost:3000/api/citation');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new Request(url.toString());
}

describe('GET /api/citation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('법령 인용 조회 시 200 응답을 반환해야 한다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({
      totalCount: 1,
      items: [{ lawId: '001234', lawNameKo: '주택임대차보호법', lawAbbreviation: '', lawType: '법률', department: '', promulgationDate: '', promulgationNumber: '', enforcementDate: '', amendmentType: '', detailLink: 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=276291' }],
    } satisfies LawSearchResult);

    vi.mocked(getLawDetail).mockResolvedValue({
      lawId: '001234',
      lawNameKo: '주택임대차보호법',
      lawType: '법률',
      department: '법무부',
      promulgationDate: '',
      enforcementDate: '',
      articles: [{ articleNumber: '3-2', articleTitle: '보증금의 회수', articleContent: '임차인이...' }],
    } satisfies LawDetail);

    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute', id: '주택임대차보호법', article: '3-2' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.type).toBe('statute');
    expect(body.data.name).toBe('주택임대차보호법');
    expect(body.data.fullText).toContain('임차인이');
    expect(body.data.externalUrl).toContain('lsiSeq=276291');
    expect(vi.mocked(getLawDetail)).toHaveBeenCalledWith(expect.anything(), '001234', {
      articleJo: '000302',
      lawIdentifierType: 'ID',
    });
  });

  it('판례 인용 조회 시 200 응답을 반환해야 한다', async () => {
    vi.mocked(searchPrecedent).mockResolvedValue({
      totalCount: 1,
      items: [{ precedentId: 'PREC_567', caseName: '손해배상 판결', caseNumber: '2023다12345', judgmentDate: '', judgment: '', courtName: '', caseType: '', holding: '', summary: '요지...' }],
    } satisfies PrecedentSearchResult);

    vi.mocked(getPrecedentDetail).mockResolvedValue({
      precedentId: 'PREC_567',
      caseName: '손해배상 판결',
      caseNumber: '2023다12345',
      judgmentDate: '',
      judgment: '',
      courtName: '대법원',
      caseType: '민사',
      holding: '',
      summary: '요지...',
      referenceArticles: '',
      referencePrecedents: '',
      fullText: '판결 전문...',
    } satisfies PrecedentDetail);

    const { GET } = await importRoute();
    const request = createRequest({ type: 'precedent', id: '2023다12345' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.type).toBe('precedent');
    expect(body.data.fullText).toContain('판결 전문');
    expect(vi.mocked(getPrecedentDetail)).toHaveBeenCalledWith(expect.anything(), 'PREC_567');
  });

  it('검색 결과 없을 때 미검증 응답을 반환해야 한다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({ totalCount: 0, items: [] });

    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute', id: '존재하지않는법', article: '1' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.verified).toBe(false);
    expect(body.data.fullText).toBe('해당 법령을 찾을 수 없습니다.');
  });

  it('의 조문 번호도 정상 매칭해야 한다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({
      totalCount: 1,
      items: [{ lawId: '001234', lawNameKo: '주택임대차보호법', lawAbbreviation: '', lawType: '법률', department: '', promulgationDate: '', promulgationNumber: '', enforcementDate: '', amendmentType: '', detailLink: 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=276291' }],
    } satisfies LawSearchResult);

    vi.mocked(getLawDetail).mockResolvedValue({
      lawId: '001234',
      lawNameKo: '주택임대차보호법',
      lawType: '법률',
      department: '법무부',
      promulgationDate: '',
      enforcementDate: '',
      articles: [{ articleNumber: '3-2', articleTitle: '보증금의 회수', articleContent: '임차인이...' }],
    } satisfies LawDetail);

    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute', id: '주택임대차보호법', article: '3의2' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.articleNumber).toBe('3-2');
    expect(body.data.fullText).toContain('임차인이');
  });

  const statuteItem = (lawId: string, lawNameKo: string) => ({
    lawId, lawNameKo, lawAbbreviation: '', lawType: '법률', department: '', promulgationDate: '',
    promulgationNumber: '', enforcementDate: '', amendmentType: '',
  });

  it('이름이 다른 법령이 검색되면 그 조문을 보여 주지 않고 공개 페이지에서 찾는다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({
      totalCount: 1,
      items: [statuteItem('1', '1980년해직공무원의보상등에관한특별조치법')],
    });
    vi.mocked(getPublicLawArticle).mockResolvedValueOnce({
      name: '상법', articleNumber: '3', fullText: '일방적 상행위', externalUrl: 'https://www.law.go.kr/법령/상법/제3조',
    });

    const { GET } = await importRoute();
    const body = await (await GET(createRequest({ type: 'statute', id: '상법', article: '3' }))).json();

    expect(vi.mocked(getLawDetail)).not.toHaveBeenCalled();
    expect(body.data).toMatchObject({ name: '상법', verified: true, fullText: '일방적 상행위' });
  });

  it('요청한 조문이 없으면 다른 조문을 검증됨으로 표시하지 않는다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({ totalCount: 1, items: [statuteItem('1', '근로기준법')] });
    vi.mocked(getLawDetail).mockResolvedValue({
      lawId: '1', lawNameKo: '근로기준법', lawType: '법률', department: '', promulgationDate: '', enforcementDate: '',
      articles: [{ articleNumber: '1', articleTitle: '목적', articleContent: '제1조(목적)' }],
    });

    const { GET } = await importRoute();
    const body = await (await GET(createRequest({ type: 'statute', id: '근로기준법', article: '999' }))).json();

    expect(body.data.verified).toBe(false);
    expect(body.data.fullText).not.toContain('목적');
  });

  it('사건번호가 다른 판례는 검증됨으로 표시하지 않는다', async () => {
    vi.mocked(searchPrecedent).mockResolvedValue({
      totalCount: 1,
      items: [{ precedentId: '9', caseName: '다른 사건', caseNumber: '2020다1', judgmentDate: '', judgment: '', courtName: '', caseType: '', holding: '', summary: '' }],
    });

    const { GET } = await importRoute();
    const body = await (await GET(createRequest({ type: 'precedent', id: '2023두54914' }))).json();

    expect(vi.mocked(getPrecedentDetail)).not.toHaveBeenCalled();
    expect(body.data.verified).toBe(false);
  });

  it('별표 인용은 별표 본문과 별표 원문 주소를 돌려준다', async () => {
    vi.mocked(searchLaw).mockResolvedValue({
      totalCount: 1,
      items: [{ lawId: '003058', lawNameKo: '근로기준법 시행령', lawAbbreviation: '', lawType: '대통령령', department: '', promulgationDate: '', promulgationNumber: '', enforcementDate: '', amendmentType: '', detailLink: 'https://www.law.go.kr/x' }],
    } satisfies LawSearchResult);
    vi.mocked(getLawDetail).mockResolvedValue({
      lawId: '003058', lawNameKo: '근로기준법 시행령', lawType: '대통령령', department: '', promulgationDate: '', enforcementDate: '', articles: [],
      appendices: [{ appendixNumber: '1', appendixTitle: '적용하는 법 규정', appendixContent: '제26조' }],
    } satisfies LawDetail);
    const { GET } = await importRoute();

    const { data } = await (await GET(createRequest({ type: 'statute', id: '근로기준법 시행령', article: '별표1' }))).json();

    expect(data).toMatchObject({ verified: true, articleNumber: '별표1', fullText: '적용하는 법 규정\n제26조' });
    expect(decodeURIComponent(data.externalUrl)).toBe('https://www.law.go.kr/법령별표서식/(근로기준법 시행령,별표1)');
  });

  it('필수 파라미터 누락 시 400 응답을 반환해야 한다', async () => {
    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute' }); // id 누락
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
  });

  it('외부 API 호출 실패 시 검증 대기 응답을 반환해야 한다', async () => {
    vi.mocked(searchLaw).mockRejectedValue(new Error('fetch failed'));
    vi.mocked(getPublicLawArticle).mockRejectedValue(new Error('public fallback failed'));

    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute', id: '민법', article: '750' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.verified).toBe(false);
    expect(body.data.fullText).toContain('원문을 확인');
  });

  it('공개 페이지에 없는 조문은 연결 문제라고 하지 않고 찾지 못했다고 알려야 한다', async () => {
    vi.mocked(searchLaw).mockRejectedValue(new Error('fetch failed'));
    vi.mocked(getPublicLawArticle).mockRejectedValue(new PublicLawNotFoundError('공개 법령 조문 추출 실패'));

    const { GET } = await importRoute();
    const body = await (await GET(createRequest({ type: 'statute', id: '근로기준법', article: '999' }))).json();

    expect(body.data.verified).toBe(false);
    expect(body.data.fullText).toContain('찾지 못했습니다');
    expect(body.data.fullText).not.toContain('불안정');
  });

  it('DRF 실패 시 공개 페이지 fallback으로 조문 전문을 반환해야 한다', async () => {
    vi.mocked(searchLaw).mockRejectedValue(new Error('fetch failed'));
    vi.mocked(getPublicLawArticle).mockResolvedValue({
      name: '민법',
      articleNumber: '750',
      fullText: '불법행위의 내용\n고의 또는 과실로 인한 위법행위로 타인에게 손해를 가한 자는 그 손해를 배상할 책임이 있다.',
      externalUrl: 'https://www.law.go.kr/법령/민법/제750조',
    });

    const { GET } = await importRoute();
    const request = createRequest({ type: 'statute', id: '민법', article: '750' });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.verified).toBe(true);
    expect(body.data.fullText).toContain('불법행위의 내용');
    expect(vi.mocked(getPublicLawArticle)).toHaveBeenCalledWith('민법', '750');
  });
  describe('LAW_API_KEY 미설정', () => {
    beforeEach(() => {
      vi.mocked(createLawApiClient).mockImplementation(() => {
        throw new Error('LAW_API_KEY 환경변수가 설정되지 않았습니다');
      });
    });

    afterEach(() => {
      vi.mocked(createLawApiClient).mockImplementation(() => ({}) as ReturnType<typeof createLawApiClient>);
    });

    it('행정규칙 인용은 API 키 없이도 원문 링크를 반환해야 한다', async () => {
      const { GET } = await importRoute();
      const response = await GET(createRequest({ type: 'rule', id: '행정규칙명' }));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.type).toBe('rule');
      expect(body.data.verified).toBe(false);
      expect(body.data.externalUrl).toContain('law.go.kr');
    });

    it('법령 인용은 503과 국가법령정보센터 안내를 반환해야 한다', async () => {
      const { GET } = await importRoute();
      const response = await GET(createRequest({ type: 'statute', id: '민법', article: '750' }));
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body.success).toBe(false);
      expect(body.error).toContain('국가법령정보센터');
      expect(body.error).not.toContain('LAW_API_KEY');
    });
  });
});
