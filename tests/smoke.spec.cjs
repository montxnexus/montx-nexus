const { test, expect } = require('@playwright/test');

const routes = [
  'index.html','login.html','attendance.html','sites.html','vendors.html',
  'salary.html','machinery.html','material-inward.html','inventory.html',
  'expenses.html','payments.html','contacts.html','data.html','permissions.html'
];

test('critical website assets exist', async ({ request }) => {
  for (const asset of [
    '/assets/js/app.js',
    '/assets/css/style.css',
  ]) {
    const response = await request.get(asset);
    expect(response.status(), asset + ' is missing').toBe(200);
    expect(response.headers()['content-type'] || '').not.toMatch(/text\/html/);
  }
});

for (const route of routes) {
  test(route + ' renders without broken static resources', async ({ page }) => {
    const missing = [];
    page.on('response', response => {
      if (response.status() >= 400 && response.url().startsWith('http://127.0.0.1:4173/')) {
        missing.push(response.status() + ' ' + response.url());
      }
    });
    await page.goto('/' + route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).not.toBeEmpty();
    await page.waitForTimeout(250);
    expect(missing).toEqual([]);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(overflow, route + ' has horizontal overflow').toBe(false);
  });
}
