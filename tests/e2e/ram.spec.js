const { test, expect } = require('playwright/test');

const rows = page => page.locator('#benchmark-table tbody .device-name-trigger');
const shownIds = page => rows(page).evaluateAll(buttons => buttons.map(button => button.dataset.deviceId).sort());

async function ramFixture(page) {
  const devices = await (await page.request.get('/devices.json')).json();
  const ids = devices.slice(0, 4).map(device => device.id);
  const types = ['slot', 'soldered', 'slot', null];
  await page.route('**/device-specs.json', route => route.fulfill({ json: Object.fromEntries(ids.map((id, i) => [id, { ram_type: types[i] }])) }));
  return { devices, ids };
}

test('RAM filter selects soldered or slots, shows a chip, and persists in shared URLs', async ({ page }) => {
  const { devices, ids } = await ramFixture(page);
  await page.goto('/');
  await page.locator('#filter-toggle').click();
  await page.locator('.filter-section[data-filter-group="ram"] summary').click();
  await page.locator('#filter-ram').selectOption('slot');
  await expect(rows(page)).toHaveCount(2);
  expect(await shownIds(page)).toEqual([ids[0], ids[2]].sort());
  await expect.poll(() => new URL(page.url()).searchParams.get('ram')).toBe('slot');
  await page.locator('#filter-ram').selectOption('soldered');
  await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => new URL(page.url()).searchParams.get('ram')).toBe('soldered');
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('#filter-ram')).toHaveValue('soldered');
  await page.locator('.filter-chip-remove[data-filter="ram"]').click();
  await expect(rows(page)).toHaveCount(devices.length);
  await expect(page.locator('#filter-ram')).toHaveValue('');
  await expect.poll(() => new URL(page.url()).searchParams.has('ram')).toBe(false);
});

test('unknown RAM follows the missing-data choice', async ({ page }) => {
  const { devices } = await ramFixture(page);
  await page.goto('/?ram=slot&unknown=1');
  await expect(rows(page)).toHaveCount(devices.length - 1);
  await page.locator('#filter-toggle').click();
  await page.locator('#filter-clear').click();
  await expect(page.locator('#filter-ram')).toHaveValue('');
  await expect(rows(page)).toHaveCount(devices.length);
});

test('a mini sold with either type appears under both choices', async ({ page }) => {
  const devices = await (await page.request.get('/devices.json')).json();
  const ids = devices.slice(0, 3).map(device => device.id);
  const types = ['slot', 'soldered', 'both'];
  await page.route('**/device-specs.json', route => route.fulfill({ json: Object.fromEntries(ids.map((id, i) => [id, { ram_type: types[i] }])) }));
  await page.goto('/?ram=slot');
  await expect(rows(page)).toHaveCount(2);
  expect(await shownIds(page)).toEqual([ids[0], ids[2]].sort());
  await page.goto(`/?ram=soldered&device=${ids[2]}`);
  await expect(page.locator('#device-detail-overlay')).toContainText('Slots or soldered (depends on version)');
  await page.locator('#device-detail-close').click();
  await expect(rows(page)).toHaveCount(2);
  expect(await shownIds(page)).toEqual([ids[1], ids[2]].sort());
});

test('details and comparison show the RAM type', async ({ page }) => {
  const { ids } = await ramFixture(page);
  await page.goto(`/?device=${ids[1]}&compare=${[ids[0], ids[1], ids[3]].join(',')}`);
  await expect(page.locator('#device-detail-overlay')).toContainText('Soldered (not upgradeable)');
  await page.locator('#device-detail-close').click();
  await page.locator('.tab-btn[data-view="compare"]').click();
  const ram = page.locator('#compare-view tr').filter({ has: page.locator('th.compare-metric', { hasText: /^RAM$/ }) });
  await expect(ram.locator('td')).toHaveText(['Slots (upgradeable)', 'Soldered (not upgradeable)', 'Unknown']);
});

test('the RAM filter stays hidden without RAM data and ignores its URL value', async ({ page }) => {
  const devices = await (await page.request.get('/devices.json')).json();
  await page.route('**/device-specs.json', route => route.fulfill({ json: { [devices[0].id]: { ethernet_ports_mbps: [2500] } } }));
  await page.goto('/?ram=slot');
  await expect(rows(page)).toHaveCount(devices.length);
  await page.locator('#filter-toggle').click();
  await expect(page.locator('.filter-section[data-filter-group="lan"]')).toHaveCount(1);
  await expect(page.locator('.filter-section[data-filter-group="ram"]')).toHaveCount(0);
});
