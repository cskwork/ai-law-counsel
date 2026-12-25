import { buildExternalUrl, buildPrecedentDetailUrl } from '@/lib/citation/builder';
import type { CitationType } from '@/lib/citation/types';
import { createLawApiClient } from '@/lib/law/client';
import { getLawDetail } from '@/lib/law/get-law-detail';
import { PublicLawNotFoundError, getPublicLawArticle } from '@/lib/law/get-public-law-article';
import { getPrecedentDetail } from '@/lib/law/get-precedent-detail';
import { normalizeArticleNumber, parseAppendixNumber, toLawServiceArticleCode } from '@/lib/law/article-number';
import { LAW_NAME_LOOKUP_DISPLAY, pickLawByName, searchLaw } from '@/lib/law/search-law';
import { extractCaseNumber, pickPrecedentByCaseNumber } from '@/lib/law/case-number';
import { searchPrecedent } from '@/lib/law/search-precedent';
import type { LawArticle } from '@/lib/law/types';

export const runtime = 'nodejs';
export const preferredRegion = 'icn1';
export const maxDuration = 15;

/** 조문번호 매칭 (다양한 형식 허용: "6의3", "6-3", "6조의3" 등) */
function matchArticle(articles: readonly LawArticle[], target: string): LawArticle | undefined {
  const normalizedTarget = normalizeArticleNumber(target) ?? target;

  return articles.find((article) => {
    const normalizedArticle = normalizeArticleNumber(article.articleNumber) ?? article.articleNumber;
    return normalizedArticle === normalizedTarget;
  });
}

function isDependencyFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'AbortError' || err.message.includes('fetch failed') || err.message.includes('API 요청 실패');
}

const UNAVAILABLE_TEXT = '국가법령정보센터 연결이 불안정하여 전문을 불러오지 못했습니다. 아래 링크에서 원문을 확인하세요.';
const APPENDIX_TEXT = '별표는 표와 그림이 섞여 있어 이 화면에 옮기지 못했습니다. 아래 링크를 누르면 국가법령정보센터의 별표 원문이 바로 열립니다.';
const NOT_FOUND_TEXT = '국가법령정보센터에서 이 법령이나 조문을 찾지 못했습니다. 법령 이름과 조문 번호가 맞는지 아래 링크에서 확인하세요.';

function buildUnverifiedResponse(type: CitationType, name: string, articleNumber: string | undefined, fullText: string) {
  return Response.json({
    success: true,
    data: {
      type,
      name,
      articleNumber,
      fullText,
      externalUrl: buildExternalUrl(type, name, articleNumber),
      verified: false,
      fetchedAt: new Date().toISOString(),
    },
  });
}

/** 국가법령정보센터 공개 페이지에서 조문을 읽는다. 읽지 못하면 이유를 돌려준다 */
async function publicArticleResponse(lawName: string, article?: string): Promise<Response | 'not-found' | 'unavailable'> {
  if (!article || parseAppendixNumber(article)) return 'unavailable';
  try {
    const { name, articleNumber, fullText, externalUrl } = await getPublicLawArticle(lawName, article);
    return Response.json({
      success: true,
      data: {
        type: 'statute',
        name,
        articleNumber,
        fullText,
        externalUrl,
        verified: true,
        fetchedAt: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    console.error('[citation] 공개 페이지 조회 실패:', err instanceof Error ? err.message : String(err));
    return err instanceof PublicLawNotFoundError ? 'not-found' : 'unavailable';
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const type = url.searchParams.get('type') as CitationType | null;
  const id = url.searchParams.get('id');
  const article = url.searchParams.get('article') ?? undefined;
  const appendix = article ? parseAppendixNumber(article) : undefined;
  const normalizedArticle = appendix ? `별표${appendix}` : article ? normalizeArticleNumber(article) : undefined;

  if (!type || !id) {
    return Response.json(
      { success: false, error: '필수 파라미터가 누락되었습니다. (type, id)' },
      { status: 400 },
    );
  }

  // 행정규칙은 상세 조회를 지원하지 않으므로 API 키 없이 원문 링크만 돌려준다
  if (type === 'rule') {
    return Response.json({
      success: true,
      data: {
        type,
        name: id,
        articleNumber: normalizedArticle ?? article,
        fullText: '해당 내용을 찾을 수 없습니다.',
        externalUrl: buildExternalUrl(type, id, normalizedArticle ?? article),
        verified: false,
        fetchedAt: new Date().toISOString(),
      },
    });
  }

  let client;
  try {
    client = createLawApiClient();
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('[citation] 설정 오류:', detail);
    return Response.json(
      { success: false, error: '국가법령정보센터 조회 설정이 올바르지 않습니다.' },
      { status: 503 },
    );
  }

  try {
    let fullText = '';
    let name = id;
    let articleNumber = normalizedArticle ?? article;
    let externalUrl = buildExternalUrl(type, id, articleNumber);

    if (type === 'statute') {
      // 1단계: 법령명으로 검색 → 법령 ID 해석
      const searchResult = await searchLaw(client, { query: id, display: LAW_NAME_LOOKUP_DISPLAY });
      const lawItem = pickLawByName(searchResult.items, id);

      if (!lawItem) {
        const fallback = await publicArticleResponse(id, normalizedArticle);
        if (fallback instanceof Response) return fallback;

        return Response.json({
          success: true,
          data: {
            type,
            name: id,
            articleNumber,
            fullText: '해당 법령을 찾을 수 없습니다.',
            externalUrl,
            verified: false,
            fetchedAt: new Date().toISOString(),
          },
        });
      }

      name = lawItem.lawNameKo || id;
      externalUrl = appendix ? buildExternalUrl(type, name, normalizedArticle) : lawItem.detailLink || externalUrl;

      // 2단계: 법령 ID + JO 단건 조회로 조문 전문 확보
      const detail = await getLawDetail(client, lawItem.lawId, {
        lawIdentifierType: 'ID',
        articleJo: article && !appendix ? toLawServiceArticleCode(article) : undefined,
      });
      name = detail.lawNameKo || name;

      if (appendix) {
        const matched = detail.appendices?.find((item) => item.appendixNumber === appendix);
        fullText = matched?.appendixContent
          ? [matched.appendixTitle, matched.appendixContent].filter(Boolean).join('\n')
          : '';
      } else if (article && detail.articles.length > 0) {
        const matched = matchArticle(detail.articles, article)
          // 단건 조회인데 응답의 조문 번호를 해석할 수 없을 때만 그대로 쓴다. 번호가 다르면 다른 조문이다
          ?? (detail.articles.length === 1 && !normalizeArticleNumber(detail.articles[0].articleNumber)
            ? detail.articles[0]
            : undefined);

        if (matched) {
          fullText = matched.articleTitle
            ? `${matched.articleTitle}\n${matched.articleContent}`
            : matched.articleContent;
          articleNumber = normalizeArticleNumber(matched.articleNumber) ?? matched.articleNumber;
        }
      }

      // 조문 번호 없이 법령만 인용한 경우에만 앞부분을 보여 준다
      if (!article && detail.articles.length > 0) {
        fullText = detail.articles
          .slice(0, 5)
          .map((lawArticle) => lawArticle.articleTitle
            ? `${lawArticle.articleTitle}: ${lawArticle.articleContent}`
            : lawArticle.articleContent)
          .join('\n\n');
      }
    } else if (type === 'precedent') {
      // 1단계: 사건번호로 검색 → 번호가 정확히 같은 판례만 사용
      const caseNumber = extractCaseNumber(id);
      const precItem = caseNumber
        ? pickPrecedentByCaseNumber((await searchPrecedent(client, { query: caseNumber, display: 20 })).items, caseNumber)
        : undefined;

      if (precItem) {
        const detail = await getPrecedentDetail(client, precItem.precedentId);
        name = detail.caseName || id;
        fullText = detail.fullText || detail.summary || '';
        externalUrl = buildPrecedentDetailUrl(precItem.precedentId);
      }
    }

    return Response.json({
      success: true,
      data: {
        type,
        name,
        articleNumber,
        fullText: fullText || (appendix ? APPENDIX_TEXT : '해당 내용을 찾을 수 없습니다.'),
        externalUrl,
        verified: fullText.length > 0,
        fetchedAt: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    if (isDependencyFailure(err)) {
      if (type === 'statute' && normalizedArticle) {
        const fallback = await publicArticleResponse(id, normalizedArticle);
        if (fallback instanceof Response) return fallback;
        if (fallback === 'not-found') return buildUnverifiedResponse(type, id, normalizedArticle, NOT_FOUND_TEXT);
      }

      return buildUnverifiedResponse(type, id, normalizedArticle ?? article, appendix ? APPENDIX_TEXT : UNAVAILABLE_TEXT);
    }

    const detail = err instanceof Error ? err.message : String(err);
    console.error('[citation] 조회 실패:', detail);
    return Response.json(
      { success: false, error: '국가법령정보센터에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.' },
      { status: 503 },
    );
  }
}
