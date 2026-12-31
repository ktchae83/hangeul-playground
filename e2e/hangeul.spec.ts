import { expect, test, type Page } from '@playwright/test';

async function readProgressPercent(page: Page): Promise<number> {
  const widthStyle = await page.locator('.progress-fill').evaluate((el) => {
    return (el as HTMLElement).style.width || '0%';
  });
  return Number.parseFloat(widthStyle.replace('%', '')) || 0;
}

async function scrubCenterCanvas(page: Page) {
  const canvas = page.locator('.drawing-canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Drawing canvas bounding box not found');

  for (const yRatio of [0.3, 0.45, 0.6, 0.72]) {
    const startX = box.x + box.width * 0.2;
    const endX = box.x + box.width * 0.8;
    const y = box.y + box.height * yRatio;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 10 });
    await page.mouse.up();
  }
}

async function fillWholeCanvas(page: Page) {
  const canvas = page.locator('.drawing-canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Drawing canvas bounding box not found');

  for (let yRatio = 0.14; yRatio <= 0.88; yRatio += 0.06) {
    const startX = box.x + box.width * 0.12;
    const endX = box.x + box.width * 0.88;
    const y = box.y + box.height * yRatio;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(endX, y, { steps: 8 });
    await page.mouse.up();
  }
}

test.describe('한글 놀이터 E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { name: '한글 놀이터' })).toBeVisible();
  });

  test('초기 로드 시 1단계 자음 5개, 모음 4개, 크레파스 6종 및 기본 글자 가가 표시된다', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await expect(page.locator('.playground-board')).toHaveAttribute('data-stage', '1');
    await expect(page.locator('.consonant-tile')).toHaveCount(5);
    await expect(page.locator('.vowel-tile')).toHaveCount(4);
    await expect(page.locator('.crayon-swatch')).toHaveCount(6);
    await expect(page.locator('.result-char')).toHaveText('가');
    expect(pageErrors).toEqual([]);
  });

  test('자음과 모음 타일을 선택하면 한글 음절이 즉시 조합된다', async ({ page }) => {
    await page.locator('.consonant-tile', { hasText: 'ㄴ' }).click();
    await expect(page.locator('.result-char')).toHaveText('나');

    await page.locator('.vowel-tile', { hasText: 'ㅗ' }).click();
    await expect(page.locator('.result-char')).toHaveText('노');

    await page.locator('.consonant-tile', { hasText: 'ㅁ' }).click();
    await expect(page.locator('.result-char')).toHaveText('모');
    await expect(page.locator('.consonant-chip .chip-char')).toHaveText('ㅁ');
    await expect(page.locator('.vowel-chip .chip-char')).toHaveText('ㅗ');
  });

  test('크레파스 색상 전환, 캔버스 색칠 진행률 증가 및 지우기 초기화가 동작한다', async ({
    page,
  }) => {
    const blueBrush = page.getByRole('button', { name: '파랑' });
    await blueBrush.click();
    await expect(blueBrush).toHaveAttribute('aria-pressed', 'true');

    const rainbowBrush = page.getByRole('button', { name: '무지개' });
    await rainbowBrush.click();
    await expect(rainbowBrush).toHaveAttribute('aria-pressed', 'true');

    expect(await readProgressPercent(page)).toBe(0);

    await scrubCenterCanvas(page);
    await expect.poll(() => readProgressPercent(page), { timeout: 5_000 }).toBeGreaterThan(0);

    const clearBtn = page.getByRole('button', { name: /지우기|다시 칠하기/ });
    await clearBtn.click();
    await expect.poll(() => readProgressPercent(page), { timeout: 5_000 }).toBe(0);
  });

  test('어른 설정 모달에서 2·3단계 전환, 새로고침 유지 및 단계 하향 폴백이 동작한다', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '어른 설정' }).click();
    const dialog = page.getByRole('dialog', { name: '어른 설정' });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /2단계/ }).click();
    await expect(page.locator('.playground-board')).toHaveAttribute('data-stage', '2');
    await expect(page.locator('.consonant-tile')).toHaveCount(10);
    await expect(page.locator('.vowel-tile')).toHaveCount(6);

    await dialog.getByRole('button', { name: /3단계/ }).click();
    await expect(page.locator('.playground-board')).toHaveAttribute('data-stage', '3');
    await expect(page.locator('.consonant-tile')).toHaveCount(14);
    await expect(page.locator('.vowel-tile')).toHaveCount(10);

    await dialog.getByRole('button', { name: '설정 닫기' }).click();
    await expect(dialog).toBeHidden();

    // 새로고침 후 3단계 설정 유지 확인
    await page.reload();
    await expect(page.locator('.playground-board')).toHaveAttribute('data-stage', '3');
    await expect(page.locator('.consonant-tile')).toHaveCount(14);
    await expect(page.locator('.vowel-tile')).toHaveCount(10);

    // 3단계 전용 자모 선택 후 1단계로 하향 시 1단계 기본 글자(가)로 안전 폴백
    await page.locator('.consonant-tile', { hasText: 'ㅎ' }).click();
    await page.locator('.vowel-tile', { hasText: 'ㅠ' }).click();
    await expect(page.locator('.result-char')).toHaveText('휴');

    await page.getByRole('button', { name: '어른 설정' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /1단계/ }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await expect(page.locator('.playground-board')).toHaveAttribute('data-stage', '1');
    await expect(page.locator('.result-char')).toHaveText('가');
  });

  test('글자 색칠을 완료하면 대표 낱말 축하 카드, 다음 글자 이동, 글자 도감 저장이 동작한다', async ({
    page,
  }) => {
    const stickerBtn = page.getByRole('button', { name: '글자 도감' });
    await expect(stickerBtn).toContainText('0/20');

    await fillWholeCanvas(page);

    const banner = page.locator('.completion-banner');
    await expect(banner).toBeVisible({ timeout: 5_000 });
    await expect(banner).toContainText('가방');
    await expect(stickerBtn).toContainText('1/20');

    // 다음 글자 버튼으로 미완료 다음 글자(거)로 자동 이동
    await page.getByRole('button', { name: '다음 글자' }).click();
    await expect(page.locator('.result-char')).toHaveText('거');
    await expect(banner).toBeHidden();
    await expect.poll(() => readProgressPercent(page), { timeout: 5_000 }).toBe(0);

    // 글자 도감 모달에서 완성 글자 확인 및 다른 글자로 바로 이동
    await stickerBtn.click();
    const stickerDialog = page.getByRole('dialog', { name: '글자 도감' });
    await expect(stickerDialog).toBeVisible();
    await expect(stickerDialog).toContainText('1 / 20 글자 완성');
    await expect(
      stickerDialog.locator('.sticker-card.is-collected', { hasText: '가' })
    ).toBeVisible();

    await stickerDialog.locator('.sticker-card', { hasText: '모' }).click();
    await expect(stickerDialog).toBeHidden();
    await expect(page.locator('.result-char')).toHaveText('모');

    // 새로고침 후에도 완성 스티커 기록이 유지된다
    await page.reload();
    await expect(page.getByRole('button', { name: '글자 도감' })).toContainText('1/20');
  });

  test('어른 설정에서 자음 읽기 방식과 효과음 설정을 전환하고 새로고침 후 유지한다', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '어른 설정' }).click();
    const dialog = page.getByRole('dialog', { name: '어른 설정' });
    await expect(dialog).toBeVisible();

    const phoneticBtn = dialog.getByRole('button', { name: '소리 (그·느)' });
    await phoneticBtn.click();
    await expect(phoneticBtn).toHaveAttribute('aria-pressed', 'true');

    const sfxOffBtn = dialog.getByRole('button', { name: '꺼짐' });
    await sfxOffBtn.click();
    await expect(sfxOffBtn).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await page.getByRole('button', { name: '어른 설정' }).click();
    const reloadedDialog = page.getByRole('dialog', { name: '어른 설정' });
    await expect(reloadedDialog.getByRole('button', { name: '소리 (그·느)' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(reloadedDialog.getByRole('button', { name: '꺼짐' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('대부분 칠한 뒤 잠시 멈추면 덜 칠한 획 위치에 반짝임 힌트가 표시된다', async ({
    page,
  }) => {
    const canvas = page.locator('.drawing-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Drawing canvas bounding box not found');

    // 상단부터 한 줄씩 칠하다 진행률이 65% 이상이 되면 멈춰 덜 칠한 획 힌트 조건 유도
    for (let yRatio = 0.14; yRatio <= 0.6; yRatio += 0.06) {
      const startX = box.x + box.width * 0.12;
      const endX = box.x + box.width * 0.88;
      const y = box.y + box.height * yRatio;
      await page.mouse.move(startX, y);
      await page.mouse.down();
      await page.mouse.move(endX, y, { steps: 8 });
      await page.mouse.up();
      if ((await readProgressPercent(page)) >= 65) {
        break;
      }
    }

    const pct = await readProgressPercent(page);
    expect(pct).toBeGreaterThanOrEqual(65);
    expect(pct).toBeLessThan(100);

    await expect(page.locator('.stroke-hint-pulse')).toBeVisible({ timeout: 5_000 });
  });

  test('브라우저 전체 확대(ctrl+wheel/dblclick)를 차단하고 비정상 확대 시 축소 탈출구를 연다', async ({
    page,
  }) => {
    const result = await page.evaluate(() => {
      const wheelZoomIn = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: -100,
      });
      window.dispatchEvent(wheelZoomIn);

      const dblEvt = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
      document.body.dispatchEvent(dblEvt);

      const vv = window.visualViewport;
      if (!vv) {
        return {
          wheelBlocked: wheelZoomIn.defaultPrevented,
          dblBlocked: dblEvt.defaultPrevented,
          escapeOpened: true,
          zoomOutAllowed: true,
        };
      }

      const originalDescriptor = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(vv),
        'scale'
      );
      let mockedScale = 1.5;
      Object.defineProperty(vv, 'scale', {
        configurable: true,
        get: () => mockedScale,
      });

      try {
        vv.dispatchEvent(new Event('resize'));
        const escapeOpened = document.documentElement.dataset.browserZoomed === 'true';
        const wheelZoomOut = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: 80,
        });
        window.dispatchEvent(wheelZoomOut);
        mockedScale = 1.0;
        vv.dispatchEvent(new Event('resize'));
        return {
          wheelBlocked: wheelZoomIn.defaultPrevented,
          dblBlocked: dblEvt.defaultPrevented,
          escapeOpened,
          zoomOutAllowed: !wheelZoomOut.defaultPrevented,
        };
      } finally {
        if (originalDescriptor) {
          Object.defineProperty(vv, 'scale', originalDescriptor);
        } else {
          delete (vv as unknown as Record<string, unknown>).scale;
        }
        vv.dispatchEvent(new Event('resize'));
      }
    });

    expect(result).toEqual({
      wheelBlocked: true,
      dblBlocked: true,
      escapeOpened: true,
      zoomOutAllowed: true,
    });
  });
});
