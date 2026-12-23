import { expect, test } from '@playwright/test';

test.describe('기한 계산', () => {
  test('첫 화면에서 기한 계산으로 이동해 마지막 날을 확인하고 달력 파일을 받는다', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: '부당해고 구제신청' }).click();
    await expect(page).toHaveURL(/\/deadlines\?rule=unfair-dismissal/);

    await page.getByLabel('해고된 날').fill('2099-12-01');
    await expect(page.getByText('2100년 3월 1일 (월)').first()).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '달력 파일로 저장' }).click();
    expect((await download).suggestedFilename()).toBe('기한-unfair-dismissal.ics');
  });

  test('이 상황으로 질문하기는 질문을 채우기만 하고 보내지 않는다', async ({ page }) => {
    let sent = 0;
    await page.route('**/api/chat', (route) => {
      sent += 1;
      return route.abort();
    });
    await page.goto('/deadlines?rule=payment-order');
    await page.getByRole('link', { name: '이 상황으로 질문하기' }).click();
    await expect(page.locator('#chat-input')).toHaveValue(/지급명령/);
    await expect(page).toHaveURL(/\/$/);
    expect(sent).toBe(0);
  });

  test('휴대폰 너비에서 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/', '/deadlines?rule=lease-renewal']) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
