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

test('material request SmartFlow uses the current release and responsive panel', async ({ page, request }) => {
  const html = await (await request.get('/index.html')).text();
  const sw = await (await request.get('/sw.js')).text();
  expect(html).toContain('name="montx-release" content="7.6-smartflow-02"');
  expect(html).toContain('corbel-fluid.css?v=7.6-smartflow-02');
  expect(html).toContain('turbo-ui.js?v=7.6-smartflow-02');
  expect(sw).toContain("montx-offline-7.6-smartflow-02");
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  const measurements = await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.id = 'mx7Dialog';
    dialog.className = 'mx7-dialog mx8-mini-action mx8-smartflow';
    dialog.innerHTML = '<div class="mx7-row"><h2>Confirm order</h2></div><div><form class="mx7-form"><button type="button">Confirm order</button></form></div>';
    document.body.append(dialog);
    dialog.showModal();
    const rect = dialog.getBoundingClientRect();
    const result = { left: rect.left, right: rect.right, bottom: rect.bottom, width: innerWidth, height: innerHeight };
    dialog.close();
    dialog.remove();
    return result;
  });
  if (measurements.width > 768) {
    expect(measurements.right).toBeGreaterThan(measurements.width - 60);
    expect(measurements.left).toBeGreaterThan(measurements.width / 2);
  } else {
    expect(measurements.bottom).toBeGreaterThan(measurements.height - 65);
  }
});
