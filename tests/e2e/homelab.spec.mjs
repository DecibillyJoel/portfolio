import { test, expect } from '@playwright/test';

// The homelab view swaps levels inside one panel. Every level is markup that
// was already there, so a test reads the level that is visible, never one that
// was built on the way.
const levelById = (page, id) => page.locator(`[data-homelab-level][data-level-id="${id}"]`);
const rootLevel = (page) => page.locator('[data-homelab-level][data-level-kind="root"]');
const shown = (page) => page.locator('[data-homelab-level]:not([hidden])');
const status = (page) => page.locator('[data-homelab-status]');
// A device appears on more than one level, so a tile is always read from the
// level that is on screen.
const tile = (page, id) => shown(page).locator(`[data-node-id="${id}"] a`);
// The tile box is the list item, not the link inside it. The figure positions
// the item, so a size or placement assertion reads the item.
const tileBox = (page, id) => shown(page).locator(`[data-node-id="${id}"]`);
const wireTile = (page, id) => shown(page).locator(`[data-wire-id="${id}"] a`);

test('the root level shows three groups and hides every other level', async ({ page }) => {
  await page.goto('/#homelab');

  await expect(rootLevel(page)).toBeVisible();
  await expect(rootLevel(page).locator('[data-node-id]')).toHaveCount(3);
  await expect(page.locator('[data-homelab-level]:not([hidden])')).toHaveCount(1);
  await expect(status(page)).toHaveText('3 groups.');
});

test('entering the human interface group shows its devices', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'human-interface-devices').click();

  await expect(levelById(page, 'human-interface-devices')).toBeVisible();
  await expect(tile(page, 'monitor')).toBeVisible();
  await expect(tile(page, 'microphone')).toBeVisible();
  await expect(rootLevel(page)).toBeHidden();
  await expect(status(page)).toHaveText('Human interface devices, 8 devices.');
});

test('a device level reports its parts and its wires', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'system-components').click();
  await tile(page, 'um890-pro').click();

  await expect(levelById(page, 'um890-pro')).toBeVisible();
  await expect(tile(page, 'um890-pro-ram')).toBeVisible();
  await expect(wireTile(page, 'oculink-cable')).toBeVisible();
  await expect(status(page)).toHaveText('UM890 Pro, 3 parts, 1 wire.');
});

test('a wire opened directly links both of its endpoints', async ({ page }) => {
  await page.goto('/#homelab/wire/oculink-cable');

  const detail = page.locator('[data-level-kind="wire"] [data-homelab-detail]');
  await expect(detail.locator('a[href="#homelab/device/um890-pro"]')).toBeVisible();
  await expect(detail.locator('a[href="#homelab/device/deg1-dock"]')).toBeVisible();
  await expect(status(page)).toHaveText('Oculink cable, 2 endpoints.');

  // Both ends are on screen, so the cable is drawn between the two tiles.
  const cable = page.locator('[data-homelab-wires] path');
  await expect(cable).toHaveCount(1);
  expect(await cable.evaluate((item) => item.getTotalLength())).toBeGreaterThan(0);
});

test('a wire links to the device at its other end, in another group', async ({ page }) => {
  await page.goto('/#homelab/wire/oculink-cable');

  await tile(page, 'deg1-dock').click();

  await expect(levelById(page, 'deg1-dock')).toBeVisible();
  await expect(status(page)).toHaveText('DEG1, 0 parts, 1 wire.');
});

test('the back and forward buttons return the previous and the later selection', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'human-interface-devices').click();
  await expect(levelById(page, 'human-interface-devices')).toBeVisible();

  await tile(page, 'monitor').click();
  await expect(levelById(page, 'monitor')).toBeVisible();

  await page.goBack();
  await expect(levelById(page, 'human-interface-devices')).toBeVisible();

  await page.goForward();
  await expect(levelById(page, 'monitor')).toBeVisible();
});

test('a homelab hash with an unknown id shows the root level and says so', async ({ page }) => {
  await page.goto('/#homelab/device/no-such-device');

  await expect(rootLevel(page)).toBeVisible();
  await expect(status(page)).toHaveText('No device called "no-such-device". Showing all groups.');
});

test('a homelab hash with an unknown kind reaches the 404 panel', async ({ page }) => {
  await page.goto('/#homelab/bogus/x');

  await expect(page.locator('#panel-not-found')).toBeVisible();
  await expect(rootLevel(page)).toBeHidden();
});

test('the view fits the panel at 1280 x 720', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#homelab');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('at 390px the view is a list and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/#homelab/group/human-interface-devices');

  await expect(shown(page).locator('[data-homelab-nodes]')).toHaveCSS('position', 'static');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('keyboard only: Tab reaches a tile, Enter opens it, focus lands on the detail heading', async ({ page }) => {
  await page.goto('/#homelab/group/human-interface-devices');
  await page.locator('a[href="#homelab/device/monitor"]').focus();
  await page.keyboard.press('Enter');
  await expect(
    page.locator('[data-level-kind="device"][data-level-id="monitor"] [data-level-heading]'),
  ).toBeFocused();
});

test('the status line announces the level politely', async ({ page }) => {
  await page.goto('/#homelab');
  await expect(page.locator('[data-homelab-status]')).toHaveAttribute('role', 'status');
  await page.locator('a[href="#homelab/group/system-components"]').click();
  await expect(page.locator('[data-homelab-status]')).toHaveText('System components, 3 devices.');
});

// The figure writes a box for every tile and a path for every cable. The boxes
// are inline custom properties, and the wide media query is the only rule that
// reads them, so the same document serves the list and the figure.
const boxes = (page) =>
  shown(page)
    .locator('[data-node-id]')
    .evaluateAll((items) =>
      items.map((item) => [
        item.dataset.nodeId,
        item.style.getPropertyValue('--tile-x'),
        item.style.getPropertyValue('--tile-w'),
        item.style.getPropertyValue('--tile-h'),
      ]),
    );

test('at 1280 x 720 the tiles are positioned and the wires are drawn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#homelab/group/system-interface-devices');

  await expect(page.locator('[data-homelab-figure]')).toHaveAttribute('data-figure', 'positioned');

  const laid = await boxes(page);
  expect(laid.length).toBeGreaterThan(1);
  for (const [id, x, width, height] of laid) {
    expect(x, `${id} sits at an x`).toMatch(/^\d+px$/);
    expect(width, `${id} has a width`).toMatch(/^\d+px$/);
    expect(height, `${id} has a height`).toMatch(/^\d+px$/);
  }
  expect(new Set(laid.map(([, x]) => x)).size, 'the tiles do not all start at one point').toBeGreaterThan(1);

  // A figure that measured the width of its own text would stack every tile in
  // a narrow column, so the tiles have to fill the panel and stay inside it.
  const host = await page.locator('[data-homelab-figure]').boundingBox();
  const widths = laid.map(([, , width]) => parseInt(width, 10));
  const rights = laid.map(([, x, width]) => parseInt(x, 10) + parseInt(width, 10));
  expect(host.width, 'the figure takes the panel width').toBeGreaterThan(600);
  // Every tile is a share of one row here, so the shares together cover the
  // figure. A figure that measured its own text would leave most of it empty.
  const spread = widths.reduce((sum, width) => sum + width, 0);
  expect(spread, 'the tiles together span the figure').toBeGreaterThan(host.width * 0.9);
  expect(Math.max(...rights), 'a tile stays inside the figure').toBeLessThanOrEqual(Math.ceil(host.width) + 1);

  // The link fills the box, so the border draws the box the figure gave the
  // tile. A link that kept its text height would draw a thin strip instead.
  const filled = await shown(page)
    .locator('[data-node-id]')
    .evaluateAll((items) =>
      items.map((item) => [
        item.dataset.nodeId,
        Math.round(item.getBoundingClientRect().height),
        Math.round(item.querySelector('a').getBoundingClientRect().height),
      ]),
    );
  for (const [id, tileHeight, linkHeight] of filled) {
    expect(Math.abs(tileHeight - linkHeight), `${id} fills its box`).toBeLessThanOrEqual(1);
  }

  // A level of plain tiles is one short strip, not a tall column of near empty
  // boxes, and every tile fits inside it.
  const list = await shown(page).locator('[data-homelab-nodes]').boundingBox();
  expect(list.height, 'a flat level is a short strip').toBeLessThan(200);
  for (const [id, , width, height] of laid) {
    expect(parseInt(height, 10), `${id} fits the strip`).toBeLessThanOrEqual(Math.round(list.height));
    expect(parseInt(width, 10), `${id} fits the figure`).toBeLessThanOrEqual(Math.round(host.width));
  }

  // Every cable on this level has an end in another group, so none of them
  // joins two tiles here and nothing is drawn across the figure. The cable
  // rows below the figure carry each one.
  await expect(page.locator('[data-homelab-wires] path')).toHaveCount(0);
});

test('at 390px the chunk still loads and the CSS keeps the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto('/#homelab');

  await expect(page.locator('[data-homelab-figure]')).toHaveAttribute('data-figure', 'positioned');
  await expect(shown(page).locator('[data-homelab-nodes]')).toHaveCSS('position', 'static');
  await expect(tileBox(page, 'human-interface-devices')).toHaveCSS('position', 'static');

  expect(requests.filter((url) => /\/_astro\/homelab\./.test(url)).length).toBe(1);
});

test('a resize from narrow to wide positions the tiles with no new request', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/#homelab');
  await expect(tileBox(page, 'human-interface-devices')).toHaveCSS('position', 'static');

  const before = await shown(page)
    .locator('[data-node-id]')
    .first()
    .evaluate((item) => item.style.getPropertyValue('--tile-w'));

  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(tileBox(page, 'human-interface-devices')).toHaveCSS('position', 'absolute');
  // The figure is already here, so the new width is a redraw and not a request.
  await expect
    .poll(async () =>
      shown(page).locator('[data-node-id]').first().evaluate((item) => item.style.getPropertyValue('--tile-w')),
    )
    .not.toBe(before);

  expect(requests.filter((url) => /\/_astro\//.test(url)).length).toBe(0);
});

test('entering a device redraws the figure for that level', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#homelab');

  await tile(page, 'system-components').click();
  await tile(page, 'um890-pro').click();

  const laid = await boxes(page);
  expect(laid.map(([id]) => id).sort()).toEqual([
    'oculink-adapter',
    'um890-pro-ram',
    'um890-pro-storage',
  ]);
  for (const [id, , width] of laid) expect(width, `${id} has a width`).toMatch(/^\d+px$/);
});
