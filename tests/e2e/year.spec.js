const { test, expect } = require('playwright/test');

const rows = page => page.locator('#benchmark-table tbody .device-name-trigger');
const shownIds = page => rows(page).evaluateAll(buttons => buttons.map(button => button.dataset.deviceId).sort());

async function yearFixture(page) {
  const devices = await (await page.request.get('/devices.json')).json();
  const ids = devices.slice(0, 4).map(device => device.id);
  const years = [2026, 2024, 2025, null];
  await page.route('**/device-specs.json', route => route.fulfill({ json: Object.fromEntries(ids.map((id, i) => [id, { release_year: years[i] }])) }));
  return { devices, ids };
}

test('release year filter keeps that year or newer, shows a chip, and persists in shared URLs', async ({ page }) => {
  const { devices, ids } = await yearFixture(page);
  await page.goto('/');
  await page.locator('#filter-toggle').click();
  await page.locator('.filter-section[data-filter-group="year"] summary').click();
  await expect(page.locator('#filter-year option')).toHaveText(['Any year', '2026 or newer', '2025 or newer', '2024 or newer']);
  await page.locator('#filter-year').selectOption('2025');
  await expect(rows(page)).toHaveCount(2);
  expect(await shownIds(page)).toEqual([ids[0], ids[2]].sort());
  await expect.poll(() => new URL(page.url()).searchParams.get('year_min')).toBe('2025');
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator('#filter-year')).toHaveValue('2025');
  await expect(page.locator('#filter-chips, .filter-chip').filter({ hasText: 'Released: 2025 or newer' }).first()).toBeVisible();
  await page.locator('.filter-chip-remove[data-filter="yearMin"]').click();
  await expect(rows(page)).toHaveCount(devices.length);
  await expect(page.locator('#filter-year')).toHaveValue('');
  await expect.poll(() => new URL(page.url()).searchParams.has('year_min')).toBe(false);
});

test('unknown release years follow the missing-data choice', async ({ page }) => {
  const { devices } = await yearFixture(page);
  await page.goto('/?year_min=2025&unknown=1');
  await expect(rows(page)).toHaveCount(devices.length - 1);
  await page.locator('#filter-toggle').click();
  await page.locator('#filter-clear').click();
  await expect(page.locator('#filter-year')).toHaveValue('');
  await expect(rows(page)).toHaveCount(devices.length);
});

test('details and comparison show the release year', async ({ page }) => {
  const { ids } = await yearFixture(page);
  await page.goto(`/?device=${ids[1]}&compare=${[ids[0], ids[1], ids[3]].join(',')}`);
  await expect(page.locator('#device-detail-overlay')).toContainText('2024');
  await page.locator('#device-detail-close').click();
  await page.locator('.tab-btn[data-view="compare"]').click();
  const year = page.locator('#compare-view tr').filter({ has: page.locator('th.compare-metric', { hasText: /^Released$/ }) });
  await expect(year.locator('td')).toHaveText(['2026', '2024', 'Unknown']);
});

test('the release year filter stays hidden without data and ignores its URL value', async ({ page }) => {
  const devices = await (await page.request.get('/devices.json')).json();
  await page.route('**/device-specs.json', route => route.fulfill({ json: { [devices[0].id]: { ram_type: 'slot' } } }));
  await page.goto('/?year_min=2025');
  await expect(rows(page)).toHaveCount(devices.length);
  await page.locator('#filter-toggle').click();
  await expect(page.locator('.filter-section[data-filter-group="ram"]')).toHaveCount(1);
  await expect(page.locator('.filter-section[data-filter-group="year"]')).toHaveCount(0);
});
