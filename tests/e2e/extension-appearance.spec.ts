import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

function contrast(foreground: string, background: string) {
  function luminance(rgb: string) {
    const channels = rgb.match(/[\d.]+/g)?.map(Number) ?? [];
    const [r, g, b] = channels.map((channel) => {
      const s = channel / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    if (channels.length !== 3 || r === undefined || g === undefined || b === undefined) {
      throw new Error(`Expected an opaque RGB color, got ${rgb}`);
    }
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('popup and settings follow the system theme and keep the form usable at phone widths', async () => {
  const extension = resolve('.output/chrome-mv3');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const base = await worker.evaluate(() => chrome.runtime.getURL(''));
    const options = await context.newPage();
    const popup = await context.newPage();
    await options.goto(`${base}options.html`);
    await popup.goto(`${base}popup.html`);
    await expect(options.getByLabel('服务预设')).toBeEnabled();
    await expect(popup.getByRole('button', { name: '打开设置' })).toBeVisible();

    for (const scheme of ['light', 'dark'] as const) {
      for (const page of [popup, options]) {
        await page.emulateMedia({ colorScheme: scheme });
        await expect(page.locator('html')).toHaveCSS('color-scheme', scheme);
      }
      const primary = popup.locator('.primary-button');
      const save = options.getByRole('button', { name: '测试连接并保存' });
      const [ink, fill] = await primary.evaluate((el) => {
        const style = getComputedStyle(el);
        return [style.color, style.backgroundColor];
      });
      await expect(save).toHaveCSS('background-color', fill);
      await expect(primary.locator('svg')).toHaveCSS('stroke', ink);
      await expect(popup.locator('.settings-button')).toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      );
      expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
      const [secondaryInk, paper] = await popup
        .locator('.pdf-button')
        .evaluate((el) => [
          getComputedStyle(el).color,
          getComputedStyle(document.documentElement).backgroundColor,
        ]);
      expect(contrast(secondaryInk, paper)).toBeGreaterThanOrEqual(4.5);
      const [border, surface] = await options
        .getByLabel('API 地址')
        .evaluate((el) => [
          getComputedStyle(el).borderTopColor,
          getComputedStyle(el.closest('.settings-card')!).backgroundColor,
        ]);
      expect(contrast(border, surface)).toBeGreaterThanOrEqual(3);
    }

    for (const width of [1100, 900, 320]) {
      await options.setViewportSize({ width, height: 720 });
      const preset = (await options.getByLabel('服务预设').boundingBox())!;
      const endpoint = (await options.getByLabel('API 地址').boundingBox())!;
      const form = (await options.locator('.settings-card').boundingBox())!;
      const privacy = (await options.locator('.notice-card').boundingBox())!;
      if (width >= 920) {
        expect(privacy.x).toBeGreaterThan(form.x + form.width);
        expect(privacy.y).toBe(form.y);
      } else {
        expect(privacy.y).toBeGreaterThan(form.y + form.height);
      }
      if (width !== 320) {
        expect(endpoint.y).toBe(preset.y);
        expect(endpoint.x).toBeGreaterThan(preset.x + preset.width);
      } else {
        expect(endpoint.y).toBeGreaterThan(preset.y + preset.height);
        expect(endpoint.x).toBe(preset.x);
      }
      expect(
        await options.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const checkbox = options.getByRole('checkbox');
      await checkbox.focus();
      await expect(checkbox).toBeFocused();
    }

    const save = options.getByRole('button', { name: '测试连接并保存' });
    const endpoint = options.getByRole('textbox', { name: 'API 地址' });
    const key = options.getByLabel('API Key', { exact: true });
    const model = options.getByRole('textbox', { name: '模型名称' });
    await save.click();
    await expect(key).toBeFocused();
    await expect(key).toHaveAttribute('aria-invalid', 'true');
    await expect(key).toHaveAccessibleDescription(/该服务需要 API Key/);
    await expect(options.getByRole('alert')).toHaveCount(1);
    await expect(model).not.toHaveAttribute('aria-invalid', 'true');
    await key.fill('example');
    await expect(options.getByRole('alert')).toHaveCount(0);
    await model.fill('');
    await save.click();
    await expect(model).toBeFocused();
    await expect(model).toHaveAccessibleDescription(/请输入模型名称/);
    await endpoint.fill('not-an-address');
    await save.click();
    await expect(endpoint).toBeFocused();
    await expect(endpoint).toHaveAccessibleDescription(/API 地址格式无效/);

    await options.getByLabel('服务预设').selectOption('ollama');
    await expect(options.locator('[aria-invalid=true]')).toHaveCount(0);
    // Denying permission must not mark a valid address or an optional credential as invalid.
    await options.evaluate(() => {
      Object.defineProperty(chrome.permissions, 'request', { value: async () => false });
    });
    await save.click();
    await expect(options.getByRole('status')).toContainText('未获得');
    await expect(options.locator('[aria-invalid=true]')).toHaveCount(0);
    await options.evaluate(() => {
      Object.defineProperty(chrome.permissions, 'contains', { value: async () => true });
      Object.defineProperty(chrome.runtime, 'sendMessage', {
        value: async () => ({
          ok: false,
          code: 'NETWORK_ERROR',
          message: '无法连接模型服务。',
        }),
      });
    });
    await save.click();
    await expect(options.getByRole('status')).toHaveText('无法连接模型服务。');
    await expect(options.locator('[aria-invalid=true]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
