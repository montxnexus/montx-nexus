const { test, expect } = require('@playwright/test');

const pages = ['/', '/login.html', '/attendance.html', '/material-inward.html'];

for (const route of pages) {
  test('hosted ' + route + ' responds and renders', async ({ page, request }) => {
    const base = process.env.MONTX_PREVIEW_URL;
    if (!base) throw new Error('MONTX_PREVIEW_URL must be configured');
    const response = await request.get(new URL(route, base).toString(), { timeout: 20000 });
    expect(response.status(), route + ' HTTP status').toBe(200);
    expect(response.headers()['content-type'] || '').toContain('text/html');
    const failed = [];
    page.on('response', r => {
      if (r.status() >= 400 && r.url().startsWith(base)) failed.push(r.status() + ' ' + r.url());
    });
    await page.goto(new URL(route, base).toString(), { waitUntil: 'domcontentloaded', timeout: 30000 });
    await expect(page.locator('body')).not.toBeEmpty();
    expect(failed, route + ' missing resources').toEqual([]);
    await page.screenshot({ path: 'test-results/' + test.info().project.name + '-' + route.replace(/[^a-z0-9]/gi, '-') + '.png', fullPage: true });
  });
}

test('hosted required website assets', async ({ request }) => {
  for (const route of ['/assets/css/style.css', '/assets/js/app.js']) {
    const url = new URL(route, process.env.MONTX_PREVIEW_URL).toString();
    const r = await request.get(url, { timeout: 20000 });
    expect(r.status(), route).toBe(200);
    expect(r.headers()['content-type'] || '').not.toContain('text/html');
  }
});
