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
const tile = (page, id) => shown(page).locator(`[data-node-id="${id}"] > a`);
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

test('parts sit inside the tile of the device that holds them', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'system-components').click();

  const parent = tileBox(page, 'um890-pro');
  await expect(parent.locator('[data-node-children] [data-node-id="um890-pro-ram"]')).toBeVisible();
  await expect(parent.locator('[data-node-children] [data-node-id="oculink-adapter"]')).toBeVisible();
  // A part belongs to its parent and is not also a tile of the group.
  await expect(shown(page).locator('[data-node-id="um890-pro-ram"]')).toHaveCount(1);
  await expect(status(page)).toHaveText('System components, 6 devices.');
});

test('a device level reports its wires and links its parts', async ({ page }) => {
  await page.goto('/#homelab/device/um890-pro');

  await expect(levelById(page, 'um890-pro')).toBeVisible();
  await expect(wireTile(page, 'oculink-cable')).toBeVisible();
  await expect(shown(page).locator('a[href="#homelab/device/um890-pro-ram"]')).toBeVisible();
  await expect(status(page)).toHaveText('UM890 Pro, 3 parts, 5 connections.');
});

test('a device with nothing attached says its name alone', async ({ page }) => {
  await page.goto('/#homelab/device/second-mini-monitor');

  await expect(status(page)).toHaveText('Second mini monitor.');
});

test('a wire opened directly links both of its endpoints', async ({ page }) => {
  await page.goto('/#homelab/wire/oculink-cable');

  const detail = shown(page).locator('[data-homelab-detail]');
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
  await expect(status(page)).toHaveText('DEG1, 2 connections.');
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
  await expect(tileBox(page, 'monitor')).toHaveCSS('position', 'static');
  // The list is the whole picture on a narrow screen, so the wire layer goes.
  await expect(page.locator('[data-homelab-wires]')).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('keyboard only: Tab reaches a tile, Enter opens it, focus lands on the detail heading', async ({ page }) => {
  await page.goto('/#homelab/group/human-interface-devices');

  // The level heading takes the focus without joining the tab order, so one
  // Tab from it lands on the first tile, whatever sits above the panel.
  await levelById(page, 'human-interface-devices').locator('[data-level-heading]').focus();
  await page.keyboard.press('Tab');
  await expect(tile(page, 'monitor')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(
    page.locator('[data-level-kind="device"][data-level-id="monitor"] [data-level-heading]'),
  ).toBeFocused();
});

test('the status line announces the level politely', async ({ page }) => {
  await page.goto('/#homelab');
  await expect(page.locator('[data-homelab-status]')).toHaveAttribute('role', 'status');
  await page.locator('a[href="#homelab/group/system-components"]').click();
  await expect(page.locator('[data-homelab-status]')).toHaveText('System components, 6 devices.');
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

test('at 1280 x 720 the tiles take the panel width and stay inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#homelab/group/system-interface-devices');

  await expect(page.locator('[data-homelab-figure]')).toHaveAttribute('data-figure', 'positioned');
  // The rule that places a tile lives behind a scoped selector, so a tile that
  // stays in the flow means the style never reached it.
  await expect(tileBox(page, 'deg1-dock')).toHaveCSS('position', 'absolute');
  await expect(page.locator('[data-homelab-wires]')).toBeVisible();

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
        item.querySelector('[data-node-children]') ? 1 : 0,
      ]),
    );
  for (const [id, tileHeight, linkHeight, holds] of filled) {
    // A tile that holds a part is taller than its link on purpose: the part sits
    // inside the box, below the name.
    if (holds) continue;
    expect(Math.abs(tileHeight - linkHeight), `${id} fills its box`).toBeLessThanOrEqual(1);
  }

  // One level puts its tiles in one row, so the strip is no taller than its
  // tallest tile. A figure that measured its own text would stack them into a
  // tall column of near empty boxes instead. The tallest tile here holds a
  // part inside its box, which is why the row is taller than one plain tile.
  const list = await shown(page).locator('[data-homelab-nodes]').boundingBox();
  const tallest = Math.max(...laid.map(([, , , height]) => parseInt(height, 10)));
  expect(list.height, 'a level is one row, not a column').toBeLessThanOrEqual(tallest + 40);
  for (const [id, , width, height] of laid) {
    expect(parseInt(height, 10), `${id} fits the strip`).toBeLessThanOrEqual(Math.round(list.height));
    expect(parseInt(width, 10), `${id} fits the figure`).toBeLessThanOrEqual(Math.round(host.width));
  }

  // Only a cable with both ends on this level is drawn across the figure. Four
  // are: the DAC to its hub, that hub to the CD drive, the flash disk to the CD
  // drive, and the Babyface Pro FS to the DAC. Every other cable here has an end
  // in another group, and the cable rows below the figure carry each one.
  await expect(page.locator('[data-homelab-wires] path')).toHaveCount(4);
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

test('a part sits inside the box of the device that holds it, under its name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#homelab/group/system-components');

  const result = await page.evaluate(() => {
    const level = document.querySelector('[data-homelab-level]:not([hidden])');
    const box = (id) => level.querySelector(`[data-node-id="${id}"]`).getBoundingClientRect();
    const parent = box('um890-pro');
    // The parent names itself in a band across the top of its own box, so the
    // band has a height and every part starts at or below it.
    const band = level
      .querySelector('[data-node-id="um890-pro"] > a')
      .getBoundingClientRect();
    const parts = ['um890-pro-ram', 'um890-pro-storage', 'oculink-adapter'].map(box);
    return {
      inside: parts.map(
        (part) =>
          part.width > 0 &&
          part.left >= parent.left - 1 &&
          part.top >= parent.top - 1 &&
          part.right <= parent.right + 1 &&
          part.bottom <= parent.bottom + 1,
      ),
      clear: parts.map((part) => part.top >= band.bottom - 1),
      bandHeight: Math.round(band.height),
    };
  });

  expect(result.inside, 'a part stays inside the box of its device').toEqual([
    true,
    true,
    true,
  ]);
  expect(
    result.clear,
    'every part starts below the band that names the device',
  ).toEqual([true, true, true]);
  expect(result.bandHeight, 'the band has a height of its own').toBeGreaterThan(24);
});

test('a connection says whether it is a cable or a slot', async ({ page }) => {
  await page.goto('/#homelab/wire/deg1-slot');

  await expect(status(page)).toHaveText('DEG1 slot, 2 endpoints.');
  const facts = shown(page).locator('[data-homelab-detail] .homelab-facts');
  await expect(facts).toContainText('TYPE');
  await expect(facts).toContainText('Slot');

  // The row that leads to it says the same word, so the two kinds are told
  // apart before the page is opened.
  await page.goto('/#homelab/group/system-components');
  await expect(wireTile(page, 'deg1-slot')).toContainText('Slot');
  await expect(wireTile(page, 'oculink-cable')).toContainText('Cable');
});
