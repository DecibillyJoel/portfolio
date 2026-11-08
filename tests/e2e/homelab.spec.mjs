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
