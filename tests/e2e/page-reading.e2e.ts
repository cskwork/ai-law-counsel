import { expect, test, type Page } from '@playwright/test';

const QUESTION = '아파트경비 3년일하고 지난달 그만뒀는대 퇴직금을 안줌니다 어디다전화 해야되나요';
const ANSWER = `## 한눈에 보기\n고용노동부 **1350**에 전화하세요.\n\n${'1. 증거를 모으세요. 근로자퇴직급여 보장법 제9조.\n\n'.repeat(30)}`;

async function ask(page: Page, question: string) {
  await page.route('**/api/chat', (route) => route.fulfill({
    status: 200,
    contentType: 'text/event-stream',
    body: `data: ${JSON.stringify({ type: 'content', content: ANSWER })}\n\ndata: {"type":"done"}\n\n`,
  }));
  await page.goto('/');
  await page.getByLabel('글자 크기 키우기').click();
  await page.getByLabel('글자 크기 키우기').click();
  await page.getByLabel('법률 관련 질문').fill(question);
  await page.getByRole('button', { name: '접수', exact: true }).click();
}

test.describe('작은 휴대폰에서 큰 글씨로 답변 읽기', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('답변을 읽는 자리가 화면의 70% 이상이고 법률 자문이 아니라는 고지가 남아 있다', async ({ page }) => {
    await ask(page, '층간소음 분쟁은 어떻게 하나요');
    await expect(page.getByRole('article', { name: '답변' })).toBeVisible();
    await page.mouse.wheel(0, 900);
    await expect(page.getByText('법률 자문이 아닙니다', { exact: true })).toBeInViewport();

    const header = await page.getByRole('banner').boundingBox();
    const input = await page.getByLabel('법률 관련 질문').boundingBox();
    const room = (input?.y ?? 0) - ((header?.y ?? 0) + (header?.height ?? 0));
    expect(room / 740).toBeGreaterThan(0.7);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test('답변이 나오면 첫 부분이 저절로 화면 위쪽에 온다', async ({ page }) => {
    await ask(page, '층간소음 분쟁은 어떻게 하나요');
    await expect.poll(async () => (await page.getByRole('article', { name: '답변' }).boundingBox())?.y ?? 999).toBeLessThan(150);
  });

  test('퇴직금 안내와 전화 단추가 먼저 보이고, 가려진 답변으로 내려가는 단추가 있다', async ({ page }) => {
    await ask(page, QUESTION);
    const brief = page.getByRole('region', { name: '퇴직금을 못 받았을 때 먼저 확인할 것' });
    await expect(brief).toBeInViewport();
    await expect(brief.getByRole('link', { name: '고용노동부 고객상담센터 1350 전화 걸기' })).toHaveAttribute('href', 'tel:1350');

    await page.getByRole('button', { name: '답변이 나왔습니다. 내려가서 보기' }).click();
    await expect(page.getByRole('heading', { name: '한눈에 보기' })).toBeInViewport();
    await expect(page.getByRole('button', { name: '답변이 나왔습니다. 내려가서 보기' })).toBeHidden();
  });

  test('항까지 적은 조문을 누르면 그 항이 보이고, 원문이 더 있다는 말도 입력창에 가려지지 않는다', async ({ page }) => {
    const fullText = Array.from({ length: 9 }, (_, index) => `${'①②③④⑤⑥⑦⑧⑨'[index]} ${'조문 본문입니다. '.repeat(20)}`).join('\n');
    await page.route('**/api/citation**', (route) => route.fulfill({
      json: { success: true, data: { type: 'statute', name: '주택임대차보호법', articleNumber: '3-3', fullText, externalUrl: 'https://www.law.go.kr/', verified: true, fetchedAt: '2026-12-25T00:00:00.000Z' } },
    }));
    await page.route('**/api/chat', (route) => route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ type: 'content', content: '## 한눈에 보기\n등기 후에 이사하세요(주택임대차보호법 제3조의3 제5항).' })}\n\ndata: {"type":"done"}\n\n`,
    }));
    await page.goto('/');
    await page.getByLabel('법률 관련 질문').fill('등기 뒤에 이사해도 되나요');
    await page.getByRole('button', { name: '접수', exact: true }).click();
    await page.getByRole('button', { name: '주택임대차보호법 제3조의3 제5항' }).click();

    const mark = page.getByRole('region', { name: '주택임대차보호법 원문' }).locator('mark');
    await expect(mark).toContainText('⑤');
    const hint = page.getByText('앞뒤로 원문이 더 있습니다.', { exact: false });
    await expect(hint).toBeVisible();
    const [markBox, hintBox, inputBox] = await Promise.all([mark.boundingBox(), hint.boundingBox(), page.getByLabel('법률 관련 질문').boundingBox()]);
    expect(markBox?.y).toBeGreaterThan(50);
    expect(markBox?.y).toBeLessThan(hintBox?.y ?? 0);
    expect((hintBox?.y ?? 999) + (hintBox?.height ?? 0)).toBeLessThan(inputBox?.y ?? 0);
  });
});
