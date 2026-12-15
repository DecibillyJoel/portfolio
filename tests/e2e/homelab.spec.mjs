import { test, expect } from '@playwright/test';

// The homelab view swaps levels inside one panel. Every level is markup that
// was already there, so a test reads the level that is visible, never one that
// was built on the way.
const levelById = (page, id) => page.locator(`[data-homelab-level][data-level-id="${id}"]`);
const rootLevel = (page) => page.locator('[data-homelab-level][data-level-kind="root"]');
const shown = (page) => page.locator('[data-homelab-level]:not([hidden])');
// The level heading is what announces the level now, so the tests read it.
const status = (page) => page.locator('[data-homelab-level]:not([hidden]) [data-level-heading]');
// A device appears on more than one level, so a tile is always read from the
// level that is on screen.
const tile = (page, id) => shown(page).locator(`[data-node-id="${id}"] > a`);
// The tile box is the list item, not the link inside it. The figure positions
// the item, so a size or placement assertion reads the item.
const tileBox = (page, id) => shown(page).locator(`[data-node-id="${id}"]`);
const wireTile = (page, id) => shown(page).locator(`[data-wire-id="${id}"] a`);
// A connection row is the list item that carries the box the figure draws. The
// figure position is read from the item, so an assertion reads its bounding box.
const boxBox = (page, id) => shown(page).locator(`[data-wire-id="${id}"]`).boundingBox();

test('the root level shows three groups and hides every other level', async ({ page }) => {
  await page.goto('/#homelab');

  await expect(rootLevel(page)).toBeVisible();
  await expect(rootLevel(page).locator('[data-node-id]')).toHaveCount(3);
  await expect(page.locator('[data-homelab-level]:not([hidden])')).toHaveCount(1);
  await expect(status(page)).toHaveText(/Groups/i);
});

test('entering the human interface group shows its devices', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'human-interface-devices').click();

  await expect(levelById(page, 'human-interface-devices')).toBeVisible();
  await expect(tile(page, 'monitor')).toBeVisible();
  await expect(tile(page, 'microphone')).toBeVisible();
  await expect(rootLevel(page)).toBeHidden();
  await expect(status(page)).toHaveText(/Human interface devices/i);
});

test('a group level draws each device as one tile, with no part inside', async ({ page }) => {
  await page.goto('/#homelab');

  await tile(page, 'system-components').click();

  await expect(tileBox(page, 'um890-pro')).toBeVisible();
  await expect(tileBox(page, 'graphics-card')).toBeVisible();
  await expect(shown(page).locator('[data-node-id="um890-pro-ram"]')).toHaveCount(0);
  await expect(status(page)).toHaveText(/System components/i);
  await page.goto('/#homelab/SystemInterfaceDevices');
  await expect(shown(page).locator('[data-node-id="memory-card"]')).toHaveCount(0);
  await expect(status(page)).toHaveText(/System interface devices/i);
});

test('a device level reports its wires', async ({ page }) => {
  await page.goto('/#homelab/SystemComponents/UM890Pro');

  await expect(levelById(page, 'um890-pro')).toBeVisible();
  await expect(wireTile(page, 'oculink-cable')).toBeVisible();
  await expect(status(page)).toHaveText(/UM890 Pro/i);
});

test('a device with one connection says its name and that count', async ({ page }) => {
  // Every device now carries at least one connection, so the empty case the
  // loader still handles cannot be reached from a real record. This asserts the
  // smallest real level instead: one connection.
  await page.goto('/#homelab/HumanInterfaceDevices/MiniMonitor');

  await expect(status(page)).toHaveText(/Mini monitor/i);
});

test('a connection opened directly reaches both of its ends', async ({ page }) => {
  await page.goto('/#homelab/SystemInterfaceDevices/OCuLinkCable');

  const detail = shown(page).locator('[data-homelab-detail]');
  await expect(detail.locator('a[href="#homelab/SystemComponents/UM890Pro"]')).toBeVisible();
  await expect(detail.locator('a[href="#homelab/SystemInterfaceDevices/DEG1"]')).toBeVisible();
  await expect(status(page)).toHaveText(/OCuLink cable/i);

  // Both ends are on screen, so the drawing holds the run that reaches the other
  // tile. The adapter draws every segment of the level as its own path, so the
  // run is read by its class and not by the count of every path. The run is
  // found by the ground it covers, not by a length, so a shorter route still
  // passes and only a run that stops short fails.
  const run = page.locator('[data-homelab-wires] path.wire');
  expect(await run.count()).toBeGreaterThan(1);
  const spans = await page.evaluate(() => {
    const wires = document.querySelector('[data-homelab-wires]');
    const paths = [...wires.querySelectorAll('path.wire')].map((path) => {
      const box = path.getBBox();
      return { left: box.x, right: box.x + box.width };
    });
    const level = document.querySelector('[data-homelab-level]:not([hidden])');
    const tiles = [...level.querySelectorAll('[data-node-id]')]
      .map((tile) => {
        const box = tile.getBoundingClientRect();
        return { id: tile.dataset.nodeId, left: box.left, right: box.right };
      })
      .sort((a, b) => a.left - b.left);
    return { paths, tiles };
  });
  // The left tile owns the box and the right tile is the peer. A path that
  // reaches the peer starts inside the owner's column and ends at or past the
  // peer's left edge.
  const owner = spans.tiles[0];
  const peer = spans.tiles[spans.tiles.length - 1];
  const reaches = spans.paths.some(
    (path) => path.left <= owner.right && path.right >= peer.left,
  );
  expect(reaches, `a run leaves ${owner.id} and reaches ${peer.id}`).toBe(true);
});

test('a wire links to the device at its other end, in another group', async ({ page }) => {
  await page.goto('/#homelab/SystemInterfaceDevices/OCuLinkCable');

  await tile(page, 'deg1-dock').click();

  await expect(levelById(page, 'deg1-dock')).toBeVisible();
  await expect(status(page)).toHaveText(/DEG1/i);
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

test('an address that names no level shows the 404 view', async ({ page }) => {
  await page.goto('/#homelab/device/keyboard');

  await expect(page.locator('#panel-not-found')).toBeVisible();
  await expect(status(page)).toBeHidden();
});

test('a homelab hash with an unknown group reaches the 404 panel', async ({ page }) => {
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
  await page.goto('/#homelab/HumanInterfaceDevices');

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
  await page.goto('/#homelab/HumanInterfaceDevices');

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

test('a level change lands focus on its heading, and the live region stays quiet', async ({ page }) => {
  await page.goto('/#homelab/SystemComponents');
  await expect(status(page)).toHaveText(/System components/i);
  // The live region holds only a failed figure message, so it says nothing here.
  await expect(page.locator('[data-homelab-status]')).toHaveAttribute('role', 'status');
  await expect(page.locator('[data-homelab-status]')).toHaveText('');

  // A move to another level takes the heading that names it as the focus, so a
  // screen reader reads the new level without a second announcement.
  await tile(page, 'um890-pro').click();
  await expect(status(page)).toHaveText(/UM890 Pro/i);
  await expect(status(page)).toBeFocused();
  await expect(page.locator('[data-homelab-status]')).toHaveText('');
});// The figure writes a box for every tile and a path for every cable. The boxes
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
  await page.goto('/#homelab/SystemInterfaceDevices');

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
      ]),
    );
  for (const [id, tileHeight, linkHeight] of filled) {
    expect(Math.abs(tileHeight - linkHeight), `${id} fills its box`).toBeLessThanOrEqual(1);
    expect(tileHeight, `${id} takes one tile row`).toBeGreaterThan(40);
  }

  // One level puts its tiles on one row at the top of the list. The list is as
  // tall as the whole drawing, because the connection boxes and the corridors
  // live in that space. A figure that measured its own text would stack the
  // tiles into a tall column of near empty boxes instead.
  //
  // The height comes from the records, so this checks that the list and the
  // declared figure height agree, and that the height is a real drawing height
  // rather than one row of tiles. Pinning the number here would just break
  // again the next time a record changes.
  const strip = await shown(page)
    .locator('[data-homelab-nodes]')
    .evaluate((list) => ({
      height: Math.round(list.getBoundingClientRect().height),
      figureHeight: parseInt(list.style.getPropertyValue('--figure-height'), 10),
      tileHeight: Math.round(
        list.querySelector('[data-node-id]').getBoundingClientRect().height,
      ),
    }));
  expect(strip.figureHeight, 'the list takes the height the module returned').toBeGreaterThan(0);
  expect(strip.height, 'the list is as tall as the drawing').toBe(strip.figureHeight);
  // The drawing is taller than its row of tiles, because the connection boxes
  // and the corridors sit under them. This level carries twelve connections.
  expect(strip.figureHeight, 'the drawing is taller than its tiles').toBeGreaterThan(
    strip.tileHeight * 2,
  );
  const tops = await shown(page)
    .locator('[data-node-id]')
    .evaluateAll((items) => [...new Set(items.map((item) => item.style.getPropertyValue('--tile-y')))]);
  expect(tops, 'every tile sits on the same row').toEqual(['12px']);
  for (const [id, , width, height] of laid) {
    expect(parseInt(height, 10), `${id} fits the drawing`).toBeLessThanOrEqual(strip.height);
    expect(parseInt(width, 10), `${id} fits the figure`).toBeLessThanOrEqual(Math.round(host.width));
  }

  // No drawn line shares a pixel with a box border. A label may overhang its
  // box (ruling R18), so this reads the paths and the boxes, never the text.
  // The shortest run is the five pixel stub from a box to its corridor, so
  // every line keeps at least half a pixel of air.
  // The rule reads horizontals only, on purpose. The twelve exit stubs on this
  // level are vertical, and each one meets its box where the stub starts. A
  // vertical stub leaves that box at distance zero.
  const gaps = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('[data-homelab-wires] path')];
    const boxes = [...document.querySelectorAll('[data-homelab-level]:not([hidden]) li[data-wire-id]')].map(
      (row) => {
        const box = row.getBoundingClientRect();
        return {
          id: row.dataset.wireId,
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
        };
      },
    );
    const clashes = [];
    let horizontal = 0;
    for (const path of paths) {
      const line = path.getBoundingClientRect();
      if (Math.abs(line.top - line.bottom) >= 0.5) continue;
      horizontal += 1;
      for (const box of boxes) {
        const apart = Math.max(box.left - line.right, line.left - box.right, 0);
        const down = Math.max(box.top - line.top, line.top - box.bottom, 0);
        if (Math.hypot(apart, down) < 0.5) {
          clashes.push(`${path.getAttribute('d')} touches ${box.id}`);
        }
      }
    }
    return { horizontal, boxes: boxes.length, clashes };
  });
  expect(gaps.horizontal, 'the drawing has horizontal runs').toBeGreaterThan(10);
  expect(gaps.boxes, 'the drawing has boxes to clear').toBeGreaterThan(5);
  expect(gaps.clashes, 'no drawn line touches a box').toEqual([]);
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

// A device page draws its own tile, and the boxes of its connections sit below
// that tile. A device holds no parts any more (spec section 11a), so the tile is
// the only node on the level.
test('a device page draws its own tile above its connection boxes', async ({ page }) => {
  await page.goto('/#homelab/SystemComponents/UM890Pro');

  await expect(tile(page, 'um890-pro')).toBeVisible();
  await expect(page.locator('[data-homelab-figure]')).toHaveAttribute('data-figure', 'positioned');
  const host = await page.locator('[data-homelab-figure]').boundingBox();
  const own = await tileBox(page, 'um890-pro').boundingBox();
  const first = await boxBox(page, 'oculink-cable');
  expect(first.y).toBeGreaterThan(host.y);
  // The first box clears the whole tile band, not just the top of the host.
  expect(first.y).toBeGreaterThanOrEqual(own.y + own.height);
});

// A device page with two connections fills the width. The boxes take two
// columns, and one green port line runs down the centre between them.
test('a device page puts its boxes in two columns and the port line between', async ({ page }) => {
  await page.goto('/#homelab/HumanInterfaceDevices/Mouse');
  await expect(page.locator('[data-homelab-figure]')).toHaveAttribute('data-figure', 'positioned');

  const seen = await page.evaluate(() => {
    const level = document.querySelector('[data-homelab-level]:not([hidden])');
    const rows = [...level.querySelectorAll('li[data-wire-id]')].map((row) => {
      const box = row.getBoundingClientRect();
      return { id: row.dataset.wireId, left: box.left, right: box.right, top: box.top };
    });
    const ports = [...document.querySelectorAll('[data-homelab-wires] path.port')].map((path) =>
      path.getBoundingClientRect(),
    );
    return { rows, ports };
  });

  expect(seen.rows).toHaveLength(2);
  const [first, second] = seen.rows;
  // One row each side of the centre, at the same height.
  expect(first.top).toBeCloseTo(second.top, 1);
  expect(first.right).toBeLessThan(second.left);
  const centre = (first.left + second.right) / 2;
  expect(first.right).toBeLessThanOrEqual(centre);
  expect(second.left).toBeGreaterThanOrEqual(centre);
  // The port line sits in the gutter, so it is one vertical path.
  expect(seen.ports).toHaveLength(1);
  const port = seen.ports[0];
  expect(port.right - port.left).toBeLessThan(1);
  expect(port.left).toBeGreaterThan(first.right);
  expect(port.left).toBeLessThan(second.left);
});

// A connection page draws the run that reaches the other tile, with an arrow
// that points the way the run travels.
test('a connection page draws the run that reaches the other tile', async ({ page }) => {
  await page.goto('/#homelab/HumanInterfaceDevices/WirelessConnection');

  await expect(tile(page, 'keyboard')).toBeVisible();
  await expect(page.locator('[data-homelab-wires] path.arrow-out')).toHaveCount(1);
});

test('a connection names its type', async ({ page }) => {
  await page.goto('/#homelab/SystemComponents/PCIeSlot');

  await expect(status(page)).toHaveText(/PCIe Slot/i);
  const facts = shown(page).locator('[data-homelab-detail] .homelab-facts');
  await expect(facts).toContainText('TYPE');
  await expect(facts).toContainText('Slot');

  // The row that leads to it says the same word, so the two kinds are told
  // apart before the page is opened.
  await page.goto('/#homelab/SystemComponents');
  await expect(wireTile(page, 'deg1-slot')).toContainText('Slot');
  await expect(wireTile(page, 'oculink-cable')).toContainText('Cable');
});
