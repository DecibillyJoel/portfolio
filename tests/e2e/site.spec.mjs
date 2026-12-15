import { test, expect } from '@playwright/test';
import {
  mobileMax,
  pairRowMin,
  statusRowMax,
  tabsInlineMin,
  tabsWrapMax,
  toggleHideMax,
  toggleInlineMin,
  wideMin,
} from '../../src/data/layout.js';

const tab = (page, id) => page.locator(`#tab-${id}`);
const viewLink = (page, id) => page.locator(`[data-view="${id}"]`);
const panel = (page, id) => page.locator(`#panel-${id}`);
const subTab = (page, id) => page.locator(`[data-sub-tab-target="${id}"]`);
const projectBar = (page) => page.locator('[data-panel="projects"] [role="tablist"]');
const loadedFrames = (page) => page.locator('iframe[data-loaded="true"]');

// The chooser folds away as soon as a project is chosen, so a test that wants a
// second project brings the bar back through the Projects tab first. That press
// toggles the bar, and the route may still be settling when it lands, so the
// press is retried until the bar is really there.
async function chooseProject(page, id) {
  await expect
    .poll(async () => {
      if (await projectBar(page).isVisible()) return true;
      await tab(page, 'projects').click();
      return projectBar(page).isVisible();
    })
    .toBe(true);
  await subTab(page, id).click();
  await expect(projectBar(page)).toBeHidden();
}

async function blockEmbed(page) {
  await page.route(/live365\.com/, (route) => route.abort());
  await page.route(/decibillyjoel\.github\.io/, (route) => route.abort());
  await page.route(/soundcloud\.com/, (route) => route.abort());
}

// A stub keeps the focus tests offline. It stays cross-origin, and its focusable
// canvas keeps the frame in the parent tab order the way the real embeds do.
const EMBED_STUB =
  '<!doctype html><html lang="en"><body><canvas tabindex="0"></canvas></body></html>';

async function stubEmbed(page) {
  await page.route(/live365\.com|decibillyjoel\.github\.io|soundcloud\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: EMBED_STUB }),
  );
}

async function tabIntoEmbed(page, selector) {
  await page.evaluate(() => document.getElementById('main')?.focus());
  // The budget covers the sub-tabs, the scrolling body and the project link that
  // sit between the top of the panel and the frame.
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(
      (sel) => document.activeElement === document.querySelector(sel),
      selector,
    );
    if (inside) return true;
  }
  return false;
}

test('viewport below 320px does not scroll sideways', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 319, height: 700 });
  await page.goto('/');
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test('resizing across the 900px breakpoint does not swap or reload the embed', async ({ page }) => {
  await blockEmbed(page);
  await page.addInitScript(() => {
    window.__loads = (window.__loads ?? 0) + 1;
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');

  await tab(page, 'projects').click();
  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveAttribute('src', /live365\.com/);
  const before = await page.evaluate(() => {
    const frame = document.querySelector('iframe');
    window.__iframeRef = frame;
    return frame.getAttribute('src');
  });
  expect(before).toContain('s=xl');

  await page.setViewportSize({ width: 390, height: 844 });
  const afterShrink = await page.evaluate(() => ({
    loads: window.__loads,
    same: document.querySelector('iframe') === window.__iframeRef,
    src: document.querySelector('iframe').getAttribute('src'),
  }));
  expect(afterShrink.loads).toBe(1);
  expect(afterShrink.same).toBe(true);
  expect(afterShrink.src).toContain('s=xl');

  await page.setViewportSize({ width: 1280, height: 720 });
  const afterGrow = await page.evaluate(() => ({
    loads: window.__loads,
    same: document.querySelector('iframe') === window.__iframeRef,
    src: document.querySelector('iframe').getAttribute('src'),
  }));
  expect(afterGrow.loads).toBe(1);
  expect(afterGrow.same).toBe(true);
  expect(afterGrow.src).toContain('s=xl');
});

test('blocked embeds still render the page and switch tabs', async ({ page }) => {
  await blockEmbed(page);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(panel(page, 'about')).toBeVisible();

  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(page.locator('[data-project="maximum-slappage"] h2')).toHaveText('MAXIMUM SLAPPAGE');
  await expect(page.locator('[data-project="maximum-slappage"] .tagline')).toContainText('live internet radio');
  await expect(subTab(page, 'maximum-slappage')).toBeVisible();
  await expect(subTab(page, 'portfolio')).toBeVisible();
  await expect(subTab(page, 'smiles')).toBeVisible();

  await viewLink(page, 'about').click();
  await expect(panel(page, 'about')).toBeVisible();
  await expect(panel(page, 'projects')).toBeHidden();

  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();

  await tab(page, 'certifications').click();
  await expect(panel(page, 'certifications')).toBeVisible();

  await viewLink(page, 'about').click();
  await expect(panel(page, 'about')).toBeVisible();

  expect(errors).toEqual([]);
});

test('keyboard alone reaches the tab bar and the sub-tabs and loads a project', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(viewLink(page, 'about')).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(tab(page, 'projects')).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'certifications')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(tab(page, 'projects')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(tab(page, 'certifications')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'projects')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'certifications')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'projects')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'true');

  let onSubTab = false;
  for (let i = 0; i < 5 && !onSubTab; i += 1) {
    await page.keyboard.press('Tab');
    onSubTab = await page.evaluate(() => !!document.activeElement?.closest('.sub-tabs'));
  }
  expect(onSubTab).toBe(true);
  await expect(subTab(page, 'portfolio')).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(subTab(page, 'maximum-slappage')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(subTab(page, 'smiles')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#game$/);
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(page.locator('[data-on-air]')).toHaveText('[ PLAYING ]');
});

test('first load defaults to #about and reload keeps the current hash', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await expect(page).toHaveURL(/#about$/);
  await expect(panel(page, 'about')).toBeVisible();
  // About Me is a view, not a tab, so the landing view selects no tab.
  await expect(viewLink(page, 'about')).toHaveAttribute('aria-current', 'true');
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'false');
  await expect(tab(page, 'certifications')).toHaveAttribute('aria-selected', 'false');

  // The press opens the view on the project it holds, so the address takes that
  // project and Back returns the visitor to About Me.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(panel(page, 'projects')).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(panel(page, 'projects')).toBeVisible();

  const autoplay = await page.evaluate(() => ({
    attributeCount: document.querySelectorAll('[autoplay]').length,
    sources: [...document.querySelectorAll('iframe[data-embed]')].map((frame) => frame.getAttribute('src') ?? ''),
  }));
  expect(autoplay.attributeCount).toBe(0);
  // The players hold the autoplay permission, but no frame is asked to load
  // until its own project is chosen.
  expect(autoplay.sources.every((src) => src === '')).toBe(true);
});

test('the Projects view opens on its first project and loads no embed', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();

  // The view opens on the Portfolio project, which carries no embed of its own,
  // so nothing third party loads until a project with one is chosen.
  await expect(page.locator('[data-project]:visible')).toHaveCount(1);
  await expect(page.locator('[data-project="portfolio"]')).toBeVisible();
  await expect(loadedFrames(page)).toHaveCount(0);
  await expect(page.locator('[data-project-empty]')).toHaveCount(0);
  await expect(subTab(page, 'portfolio')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#portfolio$/);

  // The old Projects address is no address of its own, so a direct load of it
  // ends on the project the view always holds.
  await page.goto('/#projects');
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(page.locator('[data-project="portfolio"]')).toBeVisible();
  await expect(subTab(page, 'portfolio')).toHaveAttribute('aria-selected', 'true');
});

test('the Projects tab opens its view on a real address and leaves the chooser up', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/#certs');
  await expect(panel(page, 'certifications')).toBeVisible();
  await expect(projectBar(page)).toBeHidden();

  // The view is not on screen, so the press opens it as a navigation. The
  // address takes the project on screen, so Back returns the visitor to the
  // view they came from, and the chooser stays up.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(page.locator('[data-project="portfolio"]')).toBeVisible();
  await expect(projectBar(page)).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#certs$/);
  await expect(panel(page, 'certifications')).toBeVisible();
});

test('the Projects tab only folds the chooser while its view is on screen', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/#radio');
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeVisible();
  await expect(projectBar(page)).toBeHidden();

  // The view is already on screen, so the press only brings the chooser back.
  // The address keeps the project that stays on screen.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#radio$/);
  await expect(projectBar(page)).toBeVisible();
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeVisible();

  // A second press puts the bar back where the route left it.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#radio$/);
  await expect(projectBar(page)).toBeHidden();
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeVisible();
});

test('the Projects tab opens on Enter and folds the chooser on Space', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/#certs');
  await tab(page, 'certifications').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'projects')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(projectBar(page)).toBeVisible();

  // Space activates the button too, and the view is on screen now, so the press
  // folds the chooser without touching the address.
  await tab(page, 'projects').focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(projectBar(page)).toBeHidden();
});

test('only one project embed is loaded at a time', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();

  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /live365\.com/);
  await expect(page.locator('[data-project]:visible')).toHaveCount(1);
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeVisible();

  await chooseProject(page, 'smiles');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);
  await expect(page.locator('[data-project]:visible')).toHaveCount(1);
  await expect(page.locator('[data-project="smiles"]')).toBeVisible();

  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /live365\.com/);
  await expect(page.locator('[data-project]:visible')).toHaveCount(1);
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeVisible();
});

test('the Portfolio project leaves the radio player mounted', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();

  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /live365\.com/);
  await page.evaluate(() => {
    window.__radio = document.querySelector('[data-project="maximum-slappage"] iframe[data-embed]');
  });

  await chooseProject(page, 'portfolio');
  await expect(page.locator('[data-project="portfolio"]')).toBeVisible();
  await expect(page.locator('[data-project="maximum-slappage"]')).toBeHidden();
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(page.locator('[data-on-air]')).toHaveText('[ ON AIR ]');

  const radio = await page.evaluate(() => ({
    same: window.__radio === document.querySelector('[data-project="maximum-slappage"] iframe[data-embed]'),
    src: window.__radio.getAttribute('src'),
  }));
  expect(radio.same).toBe(true);
  expect(radio.src).toMatch(/live365\.com/);

  await chooseProject(page, 'smiles');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);
  await expect(page.locator('[data-project="maximum-slappage"] iframe[data-embed]')).toHaveAttribute(
    'src',
    'about:blank',
  );
});

test('the Portfolio project leaves the game mounted', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();

  await chooseProject(page, 'smiles');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);

  await chooseProject(page, 'portfolio');
  await expect(page.locator('[data-project="portfolio"]')).toBeVisible();
  await expect(page.locator('[data-project="smiles"]')).toBeHidden();
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);
  await expect(page.locator('[data-on-air]')).toHaveText('[ PLAYING ]');
});

test('status badge announces the current state and never takes focus', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  const badge = page.locator('[data-on-air]');

  async function expectState(text) {
    await expect(badge).toHaveText(text);
    await expect(badge).toHaveAttribute('role', 'status');
    await expect(badge).not.toHaveAttribute('href');
    expect(await badge.evaluate((element) => element.tagName)).toBe('SPAN');
    expect(await badge.evaluate((element) => element.tabIndex)).toBe(-1);
    expect(
      await badge.evaluate((element) => {
        element.focus();
        return document.activeElement === element;
      }),
    ).toBe(false);
  }

  await expectState('[ OFF AIR ]');

  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    const onBadge = await page.evaluate(
      () => document.activeElement?.hasAttribute('data-on-air') ?? false,
    );
    expect(onBadge).toBe(false);
  }

  await tab(page, 'projects').click();
  await expectState('[ OFF AIR ]');

  await chooseProject(page, 'maximum-slappage');
  await expectState('[ ON AIR ]');

  await chooseProject(page, 'smiles');
  await expectState('[ PLAYING ]');

  await viewLink(page, 'about').click();
  await expectState('[ PAUSED ]');
  await expect(panel(page, 'about')).toBeVisible();

  await tab(page, 'projects').click();
  await expectState('[ PLAYING ]');

  await chooseProject(page, 'soundcloud');
  await expectState('[ VIBING ]');

  await viewLink(page, 'about').click();
  await expectState('[ VIBING ]');
});

test('the tab bar moves focus with arrow keys and activates with Enter', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#about$/);

  const focusableTabs = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role="tablist"] [role="tab"]')]
        .filter((item) => item.dataset.tabTarget)
        .filter((item) => item.tabIndex === 0)
        .map((item) => item.id),
    );
  expect(await focusableTabs()).toEqual(['tab-projects']);

  await tab(page, 'projects').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'certifications')).toBeFocused();
  await expect(page).toHaveURL(/#about$/);

  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'projects')).toBeFocused();

  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'certifications')).toBeFocused();

  await page.keyboard.press('Home');
  await expect(tab(page, 'projects')).toBeFocused();

  await page.keyboard.press('End');
  await expect(tab(page, 'certifications')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#certs$/);
  await expect(panel(page, 'certifications')).toBeVisible();
  await expect(tab(page, 'certifications')).toBeFocused();
  expect(await focusableTabs()).toEqual(['tab-certifications']);
});

test('the brand row link opens the About Me view and marks itself current', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#portfolio$/);

  const link = viewLink(page, 'about');
  await link.focus();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/#about$/);
  await expect(panel(page, 'about')).toBeVisible();
  await expect(link).toHaveAttribute('aria-current', 'true');
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'false');

  await page.goBack();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(link).not.toHaveAttribute('aria-current', 'true');
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'true');
});

test('the skip link reaches main content without changing the visible view', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/#projects');
  await expect(panel(page, 'projects')).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator('#main')).toBeFocused();
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(panel(page, 'not-found')).toBeHidden();
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'true');
});

test('leaving Projects to a non-project tab keeps the project loaded', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();
  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveCount(1);
  await page.evaluate(() => {
    window.__radioFrame = document.querySelector('iframe[data-embed-kind="player"]');
  });

  await viewLink(page, 'about').click();
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(page.locator('[data-on-air]')).toHaveText('[ ON AIR ]');

  await tab(page, 'projects').click();
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(subTab(page, 'maximum-slappage')).toHaveAttribute('aria-selected', 'true');
  expect(
    await page.evaluate(
      () => document.querySelector('iframe[data-embed-kind="player"]') === window.__radioFrame,
    ),
  ).toBe(true);
});

test('every About Me card shows a brand icon', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await expect(panel(page, 'about')).toBeVisible();
  await expect(page.locator('#panel-about .card')).toHaveCount(9);
  await expect(page.locator('#panel-about .card .icon')).toHaveCount(9);
});

test('every Certification card shows its issuer, dates, and an official page', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await tab(page, 'certifications').click();
  await expect(panel(page, 'certifications')).toBeVisible();

  const cards = page.locator('#panel-certifications .cert');
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText('CompTIA A+');
  await expect(cards.nth(0)).toContainText('Sep 2026 – Sep 2029');
  await expect(cards.nth(3)).toContainText('Autodesk AutoCAD Certified User');
  await expect(cards.nth(3)).toContainText('Jan 2016');

  const anchors = page.locator('#panel-certifications .cert a');
  await expect(anchors).toHaveCount(4);
  expect(await anchors.evaluateAll((nodes) => nodes.map((node) => node.href))).toEqual([
    'https://www.comptia.org/certifications/a',
    'https://learn.microsoft.com/en-us/credentials/certifications/mos-excel-expert-m365-apps/',
    'https://learn.microsoft.com/en-us/credentials/certifications/exams/98-349',
    'https://certiport.pearsonvue.com/Certifications/Autodesk/Certifications/Certify#AutoCAD',
  ]);
  expect(
    await anchors.evaluateAll((nodes) =>
      nodes.every((node) => node.target === '_blank' && node.rel.includes('noopener')),
    ),
  ).toBe(true);

  // Each name opens the description of the certification, and the page sends the
  // reader to LinkedIn for the certificate itself without linking to it.
  await expect(page.locator('#panel-certifications a[href*="linkedin"]')).toHaveCount(0);
  await expect(panel(page, 'certifications')).toContainText('Each name opens the official description');
  await expect(panel(page, 'certifications')).toContainText('They are on my LinkedIn page');
});

test('every view has its own hash URL', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#about$/);

  // The Projects tab writes the project the view holds, not the view name.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#portfolio$/);

  await tab(page, 'certifications').click();
  await expect(page).toHaveURL(/#certs$/);

  await viewLink(page, 'about').click();
  await expect(page).toHaveURL(/#about$/);

  await tab(page, 'projects').click();
  await chooseProject(page, 'maximum-slappage');
  await expect(page).toHaveURL(/#radio$/);

  await chooseProject(page, 'smiles');
  await expect(page).toHaveURL(/#game$/);
});

test('a deep link opens the matching view on first load', async ({ page }) => {
  await blockEmbed(page);

  await page.goto('/#game');
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(subTab(page, 'smiles')).toHaveAttribute('aria-selected', 'true');
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);
  await expect(page.locator('[data-on-air]')).toHaveText('[ PLAYING ]');

  await page.goto('/#radio');
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(subTab(page, 'maximum-slappage')).toHaveAttribute('aria-selected', 'true');
  await expect(loadedFrames(page)).toHaveAttribute('src', /live365\.com/);
  await expect(page.locator('[data-on-air]')).toHaveText('[ ON AIR ]');

  await page.goto('/#certs');
  await expect(panel(page, 'certifications')).toBeVisible();
  await expect(tab(page, 'certifications')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-certifications h3')).toHaveCount(4);
});

test('browser back and forward move between views without a reload', async ({ page }) => {
  await blockEmbed(page);
  await page.addInitScript(() => {
    window.__loads = (window.__loads ?? 0) + 1;
  });
  await page.goto('/');
  await tab(page, 'projects').click();
  await chooseProject(page, 'maximum-slappage');
  await expect(page).toHaveURL(/#radio$/);

  await page.goBack();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(panel(page, 'projects')).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#about$/);
  await expect(panel(page, 'about')).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(/#portfolio$/);

  expect(await page.evaluate(() => window.__loads)).toBe(1);
});

test('an unknown path returns a 404 page with links back to the views', async ({ page }) => {
  await blockEmbed(page);

  const response = await page.goto('/some/typo');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
  await expect(page.locator('.skip-link')).toHaveAttribute('href', '#main');
  await expect(page.locator('#main')).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveCount(0);

  // The Projects view carries no address, so the list offers none.
  const links = page.locator('.routes a');
  await expect(links).toHaveCount(7);
  const hrefs = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  expect(hrefs).toEqual([
    '/#about',
    '/#certs',
    '/#portfolio',
    '/#radio',
    '/#game',
    '/#audio',
    '/#homelab',
  ]);

  await page.locator('.routes a', { hasText: 'Portfolio' }).click();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(panel(page, 'projects')).toBeVisible();
});

test('an unknown hash shows the 404 view in place, without a reload', async ({ page }) => {
  await blockEmbed(page);
  await page.addInitScript(() => {
    window.__loads = (window.__loads ?? 0) + 1;
  });
  await page.goto('/#about');
  await expect(panel(page, 'about')).toBeVisible();

  await page.evaluate(() => {
    window.location.hash = '#thisdoesntexist';
  });

  await expect(panel(page, 'not-found')).toBeVisible();
  await expect(page).toHaveURL(/#thisdoesntexist$/);
  await expect(page.locator('[data-panel]:visible')).toHaveCount(1);
  await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveCount(0);
  await expect(page).toHaveTitle('404 - @JoeOfSomeTrades');

  await page.goBack();
  await expect(page).toHaveURL(/#about$/);
  await expect(panel(page, 'about')).toBeVisible();
  await expect(viewLink(page, 'about')).toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveTitle('@JoeOfSomeTrades');

  expect(await page.evaluate(() => window.__loads)).toBe(1);
});

test('the 404 view links back to every live view without a reload', async ({ page }) => {
  await blockEmbed(page);
  await page.addInitScript(() => {
    window.__loads = (window.__loads ?? 0) + 1;
  });
  await page.goto('/#nope');
  await expect(panel(page, 'not-found')).toBeVisible();

  const links = page.locator('#panel-not-found .routes a');
  await expect(links).toHaveCount(7);
  const hrefs = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  expect(hrefs).toEqual([
    '#about',
    '#certs',
    '#portfolio',
    '#radio',
    '#game',
    '#audio',
    '#homelab',
  ]);

  await page.locator('#panel-not-found .routes a', { hasText: 'Certifications' }).click();
  await expect(page).toHaveURL(/#certs$/);
  await expect(panel(page, 'certifications')).toBeVisible();
  await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
  await expect(page).toHaveTitle('@JoeOfSomeTrades');

  expect(await page.evaluate(() => window.__loads)).toBe(1);
});

test('the game frame shows the site focus ring for keyboard focus only', async ({ page }) => {
  await stubEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#game');
  await expect(loadedFrames(page)).toHaveCount(1);

  const frame = page.locator('#project-smiles iframe');
  const wrap = page.locator('#project-smiles .game');
  await expect(wrap).toHaveAttribute('data-embed-focus', 'false');

  expect(await tabIntoEmbed(page, '#project-smiles iframe')).toBe(true);
  await expect(wrap).toHaveAttribute('data-embed-focus', 'true');
  // A token resolves to a different colour in each theme, so the expectation
  // comes from rendering the same token rather than from a literal.
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('#project-smiles .game'));
    const probe = document.createElement('span');
    probe.style.color = 'var(--magenta)';
    document.body.appendChild(probe);
    const token = getComputedStyle(probe).color;
    probe.remove();
    return {
      outline: `${style.outlineStyle} ${style.outlineWidth}`,
      color: style.outlineColor,
      token,
    };
  });
  expect(ring.color).toBe(ring.token);
  expect(ring.outline).toBe('solid 2px');

  // A mouse click in the page drops the ring, and a later mouse click into the
  // game does not bring it back, because no keyboard reached the frame.
  await page.locator('#project-smiles h2').click();
  await expect(wrap).toHaveAttribute('data-embed-focus', 'false');

  const box = await frame.boundingBox();
  const body = await page.locator('.projects-scroll').boundingBox();
  // The frame is taller than the scrolling body, so its middle can sit below
  // the fold. Click the middle of the part that is on screen.
  const bottom = Math.min(box.y + box.height, body.y + body.height);
  await page.mouse.click(box.x + box.width / 2, box.y + (bottom - box.y) / 2);
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('IFRAME');
  await expect(wrap).toHaveAttribute('data-embed-focus', 'false');

  expect(await tabIntoEmbed(page, '#project-smiles iframe')).toBe(true);
  await expect(wrap).toHaveAttribute('data-embed-focus', 'true');
});

test('the radio player uses the same focus ring', async ({ page }) => {
  await stubEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#radio');
  await expect(loadedFrames(page)).toHaveCount(1);

  const wrap = page.locator('#project-maximum-slappage .player');
  await expect(wrap).toHaveAttribute('data-embed-focus', 'false');

  expect(await tabIntoEmbed(page, '#project-maximum-slappage iframe')).toBe(true);
  await expect(wrap).toHaveAttribute('data-embed-focus', 'true');
});

const SHELL_VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 844, height: 390 },
  { width: 390, height: 844 },
];

test('the page fills the viewport at every size and only the panel body scrolls', async ({ page }) => {
  await blockEmbed(page);
  // This view keeps the chooser up, so the sub-tab bar is part of the shell
  // that has to fit above the scrolling body.
  await page.goto('/');
  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(projectBar(page)).toBeVisible();

  for (const size of SHELL_VIEWPORTS) {
    await page.setViewportSize(size);
    const m = await page.evaluate(() => {
      const de = document.documentElement;
      const header = document.querySelector('.site-header');
      const row = document.querySelector('.breadcrumb');
      const tabs = document.querySelector('#panel-projects .sub-tabs');
      return {
        docHeight: [de.scrollHeight, de.clientHeight],
        docWidth: [de.scrollWidth, de.clientWidth],
        scrollY: window.scrollY,
        rowTop: row.getBoundingClientRect().top,
        rowBottom: row.getBoundingClientRect().bottom,
        headerTop: header.getBoundingClientRect().top,
        headerBottom: header.getBoundingClientRect().bottom,
        tabsTop: tabs.getBoundingClientRect().top,
        panelOverflow: [...document.querySelectorAll('[data-panel]')]
          .filter((p) => !p.hidden)
          .map((p) => p.scrollHeight - p.clientHeight),
      };
    });
    const where = `${size.width}x${size.height}`;
    expect(m.docHeight[0], `document height at ${where}`).toBe(m.docHeight[1]);
    expect(m.docWidth[0], `document width at ${where}`).toBeLessThanOrEqual(m.docWidth[1]);
    expect(m.scrollY, `document scroll at ${where}`).toBe(0);
    // The row owns the top of the shell. The header sits under it.
    expect(m.rowTop, `row top at ${where}`).toBe(0);
    expect(m.headerTop, `header top at ${where}`).toBe(m.rowBottom);
    expect(m.headerBottom, `header bottom at ${where}`).toBeLessThanOrEqual(size.height);
    expect(m.tabsTop, `sub-tab top at ${where}`).toBeLessThan(size.height);
    expect(m.panelOverflow, `panel scroll at ${where}`).toEqual([0]);
  }
});

test('a project route folds the chooser, and the body starts under the header', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/#game');

  await expect(projectBar(page)).toBeHidden();
  const before = await page.evaluate(() => {
    const header = document.querySelector('.site-header');
    const body = document.querySelector('#panel-projects .projects-scroll');
    return {
      headerBottom: header.getBoundingClientRect().bottom,
      bodyTop: body.getBoundingClientRect().top,
    };
  });

  // The folded bar gives up its height, so the project starts directly under
  // the header and the whole pane belongs to the scroll body.
  expect(Math.abs(before.bodyTop - before.headerBottom)).toBeLessThanOrEqual(1);

  await page.evaluate(() => {
    const body = document.querySelector('#panel-projects .projects-scroll');
    body.scrollTop = body.scrollHeight;
  });

  const after = await page.evaluate(() => {
    const header = document.querySelector('.site-header');
    const panel = document.querySelector('#panel-projects');
    const body = document.querySelector('#panel-projects .projects-scroll');
    return {
      scrollable: body.scrollHeight > body.clientHeight,
      bodyScrollTop: body.scrollTop,
      panelScrolls: panel.scrollHeight > panel.clientHeight,
      rowTop: document.querySelector('.breadcrumb').getBoundingClientRect().top,
      scrollY: window.scrollY,
    };
  });

  expect(after.scrollable).toBe(true);
  expect(after.bodyScrollTop).toBeGreaterThan(0);
  expect(after.panelScrolls, 'the panel itself never scrolls').toBe(false);
  expect(after.rowTop).toBe(0);
  expect(after.scrollY).toBe(0);
});

test('the breadcrumb row names the view and stays in one line when narrow', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/#game');

  const crumbs = page.locator('.breadcrumb');
  await expect(crumbs).toHaveCount(1);
  await expect(crumbs.locator('ol li').last()).toContainText('Smiles Sadistic Adventure');

  // The row owns the top of the shell. The header sits under it.
  const order = await page.evaluate(() => ({
    rowTop: document.querySelector('.breadcrumb').getBoundingClientRect().top,
    headerTop: document.querySelector('.site-header').getBoundingClientRect().top,
  }));
  expect(order.rowTop).toBe(0);
  expect(order.headerTop).toBeGreaterThan(0);

  // The real game trail fits at 390 px, so plant a trail that does not. The
  // row must collapse its topmost steps until the rest fits. Without the
  // collapse the row overflows, so the fit measurement fails.
  await page.evaluate(() => {
    const nav = document.querySelector('[data-breadcrumb]');
    const span = document.createElement('span');
    span.hidden = true;
    span.dataset.trailFor = 'test-wide';
    span.dataset.trail =
      'LeftMostStepIsLong|a|SecondStepIsLong|b|ThirdStepIsLong|c|RightMostStep|';
    nav.append(span);
    document.dispatchEvent(new CustomEvent('viewchange', { detail: { name: 'test-wide' } }));
  });

  // The fit is the point. The row may clip only when the spec allows it, so
  // the nav itself must never scroll sideways.
  const fit = await page.evaluate(() => {
    const nav = document.querySelector('[data-breadcrumb]');
    return { scrollWidth: nav.scrollWidth, clientWidth: nav.clientWidth };
  });
  expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth);
  await expect(crumbs.locator('ol .crumb-more')).toHaveCount(1);
});

test('the row hides its topmost steps under one ellipsis and keeps the last two', async ({
  page,
}) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/#about');

  // A four-step trail that cannot fit. The real long trail arrives with the
  // homelab levels, so this test plants one to prove the collapse path.
  await page.evaluate(() => {
    const nav = document.querySelector('[data-breadcrumb]');
    const span = document.createElement('span');
    span.hidden = true;
    span.dataset.trailFor = 'test-long';
    span.dataset.trail = 'LeftMostStep|a|SecondStep|b|ThirdStep|c|RightMostStep|';
    nav.append(span);
    document.dispatchEvent(new CustomEvent('viewchange', { detail: { name: 'test-long' } }));
  });

  const crumbs = page.locator('.breadcrumb');
  const more = crumbs.locator('ol .crumb-more');

  // The fit is the point. The measured box is the nav, not the list, because
  // a nowrap flex list reports one rect even when it overflows.
  const fit = await page.evaluate(() => {
    const nav = document.querySelector('[data-breadcrumb]');
    return { scrollWidth: nav.scrollWidth, clientWidth: nav.clientWidth };
  });
  expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth);

  await expect(more).toHaveCount(1);
  await expect(more).toHaveAttribute('aria-hidden', 'true');
  await expect(crumbs.locator('ol li').last()).toContainText('RightMostStep');
  await expect(crumbs.locator('ol')).toContainText('ThirdStep');
});

test('a title too wide for the row is cut with an ellipsis, never clipped', async ({ page }) => {
  await blockEmbed(page);

  // A long real title on a real address. The row cannot fit it beside its
  // parent at this width, so the parent gives way first, then the title.
  for (const width of [390, 360, 320, 280, 220]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/#homelab/SystemInterfaceDevices/BabyfaceProFS');

    const where = `${width}px`;
    const fit = await page.evaluate(() => {
      const nav = document.querySelector('[data-breadcrumb]');
      const current = nav.querySelector('[aria-current="page"]');
      const box = current.getBoundingClientRect();
      const navBox = nav.getBoundingClientRect();
      return {
        overflow: nav.scrollWidth - nav.clientWidth,
        // The title must end at or before the row's own inner edge, so it can
        // never sit past the padding and leave the page.
        past: Math.round(box.right - (navBox.right - 24)),
        cut: current.scrollWidth - current.clientWidth,
        box: Math.round(box.width),
        text: current.textContent,
      };
    });

    // No sideways overflow: the row itself must never scroll.
    expect(fit.overflow, `row overflow at ${where}`).toBeLessThanOrEqual(0);
    // The title is inside the row, not beyond its right edge.
    expect(fit.past, `title past the row edge at ${where}`).toBeLessThanOrEqual(1);

    // No step may paint over the step before it. A step free to shrink past
    // its own label lets that label leave the step and cover the next one, so
    // the row must be read as a sequence of boxes that never cross.
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('[data-breadcrumb] ol > li')].map((li) => {
        const box = li.getBoundingClientRect();
        return { left: Math.round(box.left), right: Math.round(box.right) };
      }),
    );
    for (let i = 1; i < boxes.length; i += 1) {
      expect(boxes[i].left, `step ${i} overlaps step ${i - 1} at ${where}`).toBeGreaterThanOrEqual(
        boxes[i - 1].right - 1,
      );
    }

    // A label must stay INSIDE its own step. The step boxes never cross, so the
    // overlap check above cannot see the real fault: a step whose box shrinks to
    // nothing while its label keeps painting at full width. That label then
    // covers the step that follows it. Measure the label against its own step.
    const escapes = await page.evaluate(() =>
      [...document.querySelectorAll('[data-breadcrumb] ol > li')]
        .map((li) => {
          const label = li.querySelector('a, [aria-current]');
          if (!label) return null;
          const step = li.getBoundingClientRect();
          const text = label.getBoundingClientRect();
          return {
            name: label.textContent.trim().slice(0, 12),
            step: Math.round(step.width),
            label: Math.round(text.width),
            escapes: Math.round(text.right - step.right),
          };
        })
        .filter((row) => row !== null && row.escapes > 1),
    );
    expect(
      escapes,
      `a label left its own step at ${where}: ${JSON.stringify(escapes)}`,
    ).toEqual([]);
    // The cut runs in two stages. The PARENT gives way first, and it stops at
    // three letters plus the ellipsis. Only then does the CURRENT title shrink,
    // which is why the title matters more than the folder it sits in.
    const widths = await page.evaluate(() => {
      const nav = document.querySelector('[data-breadcrumb]');
      const steps = [...nav.querySelectorAll('ol > li')].map((li) => {
        const label = li.querySelector('a, [aria-current]') ?? li;
        // The FULL width of the label's text, measured in the row's own font,
        // so `natural` is what the label wants and `box` is what it got.
        const style = getComputedStyle(label);
        const probe = document.createElement('span');
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${style.font}`;
        probe.textContent = label.textContent;
        document.body.append(probe);
        const natural = probe.getBoundingClientRect().width;
        probe.remove();
        return {
          box: Math.round(label.getBoundingClientRect().width),
          natural: Math.round(natural),
        };
      });
      return { parent: steps.at(-2), current: steps.at(-1) };
    });
    // Stage one: the parent shrank, and it never went below its floor. Read the
    // declared floor rather than guessing it from the text, so a change to the
    // stylesheet updates this check instead of failing it.
    expect(widths.parent.box, `the parent did not give way at ${where}`).toBeLessThan(
      widths.parent.natural,
    );
    // The floor that matters is the PARENT step's, which is second from the end.
    // The current title is the last step and has its own, much smaller floor.
    const floor = await page.evaluate(() => {
      const li = document.querySelector('[data-breadcrumb] ol > li:nth-last-child(2)');
      const label = li.querySelector('a, [aria-current]');
      return Number.parseFloat(getComputedStyle(label).minWidth);
    });
    expect(
      widths.parent.box,
      `the parent fell under its own floor at ${where}`,
    ).toBeGreaterThanOrEqual(Math.floor(floor) - 1);
    // The floor is a real content floor, not an arbitrary width: three letters
    // plus the ellipsis must fit inside it, and a fourth letter must not. This
    // is what keeps the folder readable as three characters, never two, and it
    // is the defect the reader reported twice.
    const letters = await page.evaluate(() => {
      const li = document.querySelector('[data-breadcrumb] ol > li:nth-last-child(2)');
      const label = li.querySelector('a, [aria-current]');
      const style = getComputedStyle(label);
      const probe = document.createElement('span');
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${style.font}`;
      document.body.append(probe);
      const fits = (count) => {
        probe.textContent = `${label.textContent.slice(0, count)}\u2026`;
        return probe.getBoundingClientRect().width;
      };
      // The widest step that is not the title, measured at its floor.
      let count = 1;
      while (count < 8 && fits(count) <= label.getBoundingClientRect().width + 0.01) count += 1;
      probe.remove();
      return count - 1;
    });
    // Only meaningful where the parent has actually been cut to its floor.
    if (widths.parent.box <= Math.ceil(floor)) {
      expect(letters, `the parent showed ${letters} letters at ${where}`).toBeGreaterThanOrEqual(3);
    }
    // Stage two: the title keeps its whole width while the parent still has
    // room to give, and starts to shrink only after the parent hits the floor.
    const parentAtFloor = widths.parent.box <= Math.ceil(floor);
    if (!parentAtFloor) {
      expect(widths.current.box, `the title shrank early at ${where}`).toBeGreaterThanOrEqual(
        widths.current.natural - 1,
      );
    }

    // The row is always ONE line. A narrow row must never wrap a separator
    // onto a second line under its own label, which the old flex rules did.
    const rows = await page.evaluate(() => {
      const nav = document.querySelector('[data-breadcrumb]');
      const ol = nav.querySelector('ol');
      // A probe measures one line of text in the row's own font, so the check
      // needs no hard-coded pixel height.
      const probe = document.createElement('span');
      probe.textContent = 'X';
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(ol).font};`;
      nav.appendChild(probe);
      const oneLine = probe.getBoundingClientRect().height;
      probe.remove();
      return { rows: Math.round(ol.getBoundingClientRect().height / oneLine * 10) / 10 };
    });
    expect(rows.rows, `the row wrapped past one line at ${where}`).toBeLessThan(1.6);
  }
});

test('the parent folder gives way before the current title', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/#homelab/SystemInterfaceDevices/BabyfaceProFS');

  const read = () =>
    page.evaluate(() => {
      const nav = document.querySelector('[data-breadcrumb]');
      const steps = [...nav.querySelectorAll('ol > li')].map((li) => {
        const label = li.querySelector('a, [aria-current]') ?? li;
        // Measure the label's whole text in the row's own font. `scrollWidth`
        // reports the box, not the text, so it cannot tell a cut label from one
        // that happens to fit.
        const style = getComputedStyle(label);
        const probe = document.createElement('span');
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${style.font}`;
        probe.textContent = label.textContent;
        document.body.append(probe);
        const natural = probe.getBoundingClientRect().width;
        probe.remove();
        return {
          box: Math.round(label.getBoundingClientRect().width),
          natural: Math.round(natural),
        };
      });
      return { parent: steps.at(-2), current: steps.at(-1) };
    });

  // A width where the title still fits beside a shortened parent. The parent
  // gives way ON ITS OWN: the title keeps every pixel while the parent still
  // has room, which is the whole point of giving the parent the higher shrink
  // factor.
  await page.setViewportSize({ width: 390, height: 720 });
  await page.waitForTimeout(150);
  const snug = await read();
  expect(snug.parent.box).toBeLessThan(snug.parent.natural);
  expect(snug.current.box, 'the title shrank while the parent still had room').toBeGreaterThanOrEqual(
    snug.current.natural - 1,
  );

  // Walk the width down. The parent must give way ALONE until it reaches its
  // floor, and only then may the title start. A row that shrinks both at once
  // fails here, which is the defect the reader reported.
  // The parent's floor is the width the row declares for it, so read that
  // value rather than guess it from the text. A guessed value drifts from the
  // stylesheet and then reports a false failure.
  const floor = await page.evaluate(() => {
    const li = document.querySelector('[data-breadcrumb] ol > li:nth-last-child(2)');
    const label = li.querySelector('a, [aria-current]');
    return Number.parseFloat(getComputedStyle(label).minWidth);
  });
  let titleStarted = false;
  for (const width of [370, 350, 330, 310, 300, 290, 280, 260]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForTimeout(120);
    const step = await read();
    const parentSpent = step.parent.box <= floor + 1;
    if (!parentSpent && !titleStarted) {
      expect(
        step.current.box,
        `the title shrank before the parent reached its floor, at ${width}px`,
      ).toBeGreaterThanOrEqual(step.current.natural - 1);
    }
    if (parentSpent) titleStarted = true;
  }
  expect(titleStarted, 'the parent never reached its floor in the widths tested').toBe(true);

  // A width where the parent has nothing left to give. The title now shrinks,
  // and the row still holds one line without overflow.
  await page.setViewportSize({ width: 220, height: 720 });
  await page.waitForTimeout(150);
  const tight = await read();
  expect(tight.current.box).toBeLessThan(tight.current.natural);
  // The parent stays at its floor: three letters and the ellipsis remain.
  expect(tight.parent.box).toBeGreaterThanOrEqual(floor - 1);
  // The floor must really show THREE letters, not two. The floor and the
  // ellipsis advance are not exactly equal, so a floor that looks right can
  // still leave two letters on screen. Measure the letters that fit.
  const letters = await page.evaluate(() => {
    const li = document.querySelector('[data-breadcrumb] ol > li:nth-last-child(2)');
    const label = li.querySelector('a, [aria-current]');
    const style = getComputedStyle(label);
    const probe = document.createElement('span');
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${style.font}`;
    document.body.append(probe);
    const fits = (count) => {
      probe.textContent = `${label.textContent.slice(0, count)}\u2026`;
      return probe.getBoundingClientRect().width;
    };
    let count = 1;
    while (count < 8 && fits(count) <= label.getBoundingClientRect().width + 0.01) count += 1;
    probe.remove();
    return count - 1;
  });
  expect(letters, 'the parent must keep at least three letters').toBeGreaterThanOrEqual(3);
  const overflow = await page.evaluate(() => {
    const nav = document.querySelector('[data-breadcrumb]');
    return nav.scrollWidth - nav.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the sub-tab bar holds still above the scrolling body', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  // The radio project is the tall one. Pressing the Projects tab brings the
  // chooser back while that project stays on screen.
  await page.goto('/#radio');
  await expect(projectBar(page)).toBeHidden();
  await tab(page, 'projects').click();
  await expect(projectBar(page)).toBeVisible();

  const before = await page.evaluate(() => {
    const bar = document.querySelector('#panel-projects .sub-tabs');
    const body = document.querySelector('#panel-projects .projects-scroll');
    return {
      barTop: bar.getBoundingClientRect().top,
      barBottom: bar.getBoundingClientRect().bottom,
      bodyTop: body.getBoundingClientRect().top,
      bodyScrollable: body.scrollHeight > body.clientHeight,
    };
  });

  // The body starts below the bar, so the scrollbar never runs alongside it.
  expect(before.bodyScrollable).toBe(true);
  expect(before.bodyTop).toBeGreaterThanOrEqual(before.barBottom);

  const after = await page.evaluate(() => {
    const bar = document.querySelector('#panel-projects .sub-tabs');
    const body = document.querySelector('#panel-projects .projects-scroll');
    body.scrollTop = body.scrollHeight;
    return {
      barTop: bar.getBoundingClientRect().top,
      barBottom: bar.getBoundingClientRect().bottom,
      bodyTop: body.getBoundingClientRect().top,
      bodyScrollTop: body.scrollTop,
      scrollY: window.scrollY,
    };
  });

  // The bar lives outside the scroll body, so a scroll leaves it where it is.
  expect(after.bodyScrollTop).toBeGreaterThan(0);
  expect(after.barTop).toBe(before.barTop);
  expect(after.bodyTop).toBeGreaterThanOrEqual(after.barBottom);
  expect(after.scrollY).toBe(0);
});

test('the radio player scrolls inside the projects body on a short screen', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#radio');

  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const body = document.querySelector('#panel-projects .projects-scroll');
    return {
      docHeight: [de.scrollHeight, de.clientHeight],
      bodyHeight: [body.scrollHeight, body.clientHeight],
    };
  });

  expect(m.docHeight[0]).toBe(m.docHeight[1]);
  expect(m.bodyHeight[0]).toBeGreaterThan(m.bodyHeight[1]);
});

test('the projects body keeps its scroll position across a tab change', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/#game');

  await page.evaluate(() => {
    document.querySelector('#panel-projects .projects-scroll').scrollTop = 150;
  });
  await viewLink(page, 'about').click();
  await expect(panel(page, 'about')).toBeVisible();
  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();

  const m = await page.evaluate(() => {
    const body = document.querySelector('#panel-projects .projects-scroll');
    return { scrollTop: body.scrollTop, scrollable: body.scrollHeight > body.clientHeight };
  });
  expect(m.scrollable).toBe(true);
  expect(m.scrollTop).toBe(150);
});

// ---- Theme --------------------------------------------------------------

function bodyBackground(page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

function themeState(page) {
  return page.evaluate(() => {
    const button = document.querySelector('[data-theme-toggle]');
    const shown = [...document.querySelectorAll('[data-theme-icon]')]
      .filter((svg) => getComputedStyle(svg).display !== 'none')
      .map((svg) => svg.dataset.themeIcon);
    return {
      attr: document.documentElement.getAttribute('data-theme-pref'),
      label: button.getAttribute('aria-label'),
      title: button.title,
      shown,
      stored: window.localStorage.getItem('theme-pref'),
      bg: getComputedStyle(document.body).backgroundColor,
    };
  });
}

const LIGHT_BG = 'rgb(233, 239, 231)';
const DARK_BG = 'rgb(8, 11, 9)';

test('the auto theme follows the system setting with no attribute set', async ({ page }) => {
  await blockEmbed(page);

  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await page.locator('html').getAttribute('data-theme-pref')).toBe(null);
  expect(await bodyBackground(page)).toBe(LIGHT_BG);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => bodyBackground(page)).toBe(DARK_BG);
  expect(await page.locator('html').getAttribute('data-theme-pref')).toBe(null);
});

test('the toggle cycles auto, light, dark and back', async ({ page }) => {
  await blockEmbed(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  const toggle = page.locator('[data-theme-toggle]');
  const auto = {
    attr: null,
    label: 'Theme: auto',
    title: 'Theme: auto',
    shown: ['auto'],
    stored: null,
    bg: DARK_BG,
  };

  expect(await themeState(page)).toEqual(auto);

  await toggle.click();
  expect(await themeState(page)).toEqual({
    attr: 'light',
    label: 'Theme: light',
    title: 'Theme: light',
    shown: ['light'],
    stored: 'light',
    bg: LIGHT_BG,
  });

  await toggle.click();
  expect(await themeState(page)).toEqual({
    attr: 'dark',
    label: 'Theme: dark',
    title: 'Theme: dark',
    shown: ['dark'],
    stored: 'dark',
    bg: DARK_BG,
  });

  await toggle.click();
  expect(await themeState(page)).toEqual(auto);
});

test('a pinned theme overrides the system setting and survives a reload', async ({ page }) => {
  await blockEmbed(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  await page.locator('[data-theme-toggle]').click();
  expect(await bodyBackground(page)).toBe(LIGHT_BG);

  await page.reload();
  expect(await page.locator('html').getAttribute('data-theme-pref')).toBe('light');
  expect(await bodyBackground(page)).toBe(LIGHT_BG);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute(
    'aria-label',
    'Theme: light',
  );
});

test('the toggle sits in the header after the status badge and hides its icons', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await expect(page.locator('.site-header [data-on-air] + [data-theme-toggle]')).toHaveCount(1);
  await expect(page.locator('[data-theme-toggle] svg')).toHaveCount(3);
  await expect(page.locator('[data-theme-toggle] svg[aria-hidden="true"]')).toHaveCount(3);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('title', /^Theme: /);
});

test('neither theme scrolls the document at 1280x720 or 390x844', async ({ page }) => {
  await blockEmbed(page);

  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const size of [
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const m = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        headerHeight: Math.round(
          document.querySelector('.site-header').getBoundingClientRect().height,
        ),
      }));
      const note = JSON.stringify({ scheme, size, m });
      expect(m.scrollWidth, note).toBe(m.viewportWidth);
      expect(m.scrollHeight, note).toBe(m.viewportHeight);
      // The header is three rows at this width once the type is large, so the
      // guard is a share of the screen rather than a pixel height.
      if (size.width === 390) expect(m.headerHeight, note).toBeLessThan(m.viewportHeight / 3);
    }
  }
});

// The prompt and the brackets are decoration. A screen reader must hear the
// plain words, so check the accessible name, not the markup.
test('the tabs, the sub-tabs, the badge and the route links are named without decoration', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');

  await expect(tab(page, 'projects')).toHaveAccessibleName('Projects');
  await expect(tab(page, 'certifications')).toHaveAccessibleName('Certifications');
  await expect(page.locator('[data-on-air]')).toHaveText('[ OFF AIR ]');
  // A status region takes no name from content, so read what it exposes.
  expect(await page.locator('[data-on-air]').ariaSnapshot()).toBe('- status: OFF AIR');

  await tab(page, 'projects').click();
  // The names are read while the chooser is up. A folded bar leaves the
  // accessibility tree, and the fold itself is asserted by the helper.
  await expect(subTab(page, 'smiles')).toHaveAccessibleName('Smiles Sadistic Adventure');
  await expect(subTab(page, 'maximum-slappage')).toHaveAccessibleName('Maximum Slappage');
  await chooseProject(page, 'maximum-slappage');
  await expect(page.locator('[data-on-air]')).toHaveText('[ ON AIR ]');
  expect(await page.locator('[data-on-air]').ariaSnapshot()).toBe('- status: ON AIR');

  await page.goto('/#thisdoesntexist');
  await expect(page.locator('.routes a').first()).toHaveAccessibleName('About Me');
});

// The mobile browser bar should match the page, including when the choice is
// pinned against the system setting.
test('the browser chrome colour follows the page colour in both themes', async ({ page }) => {
  await blockEmbed(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  const metaColor = () => page.evaluate(
    () => document.querySelector('meta[name="theme-color"]')?.content ?? null,
  );

  await expect.poll(metaColor).toBe(DARK_BG);
  expect(await metaColor()).toBe(await bodyBackground(page));

  await page.click('[data-theme-toggle]');
  await expect.poll(() => bodyBackground(page)).toBe(LIGHT_BG);
  await expect.poll(metaColor).toBe(LIGHT_BG);
});

test('the sub-tab bar reads as the second level of chrome', async ({ page }) => {
  await blockEmbed(page);

  const measure = async (width) => {
    await page.setViewportSize({ width, height: 800 });
    // The chooser has to be up to be measured, and a project route folds it
    // away, so the bar is brought back with a press on the Projects tab.
    await page.goto('/');
    await tab(page, 'projects').click();
    await expect(projectBar(page)).toBeVisible();
    return page.evaluate(() => {
      const height = (el) => Math.round(el.getBoundingClientRect().height);
      const sub = document.querySelector('#panel-projects .sub-tabs a');
      return {
        header: height(document.querySelector('.site-header')),
        bar: height(document.querySelector('#panel-projects .sub-tabs')),
        tabFont: parseFloat(getComputedStyle(document.querySelector('.tab-bar a')).fontSize),
        subFont: parseFloat(getComputedStyle(sub).fontSize),
        subTarget: height(sub),
      };
    });
  };

  const wide = await measure(1280);
  expect(wide.bar, JSON.stringify(wide)).toBeLessThan(wide.header);
  expect(wide.subFont, JSON.stringify(wide)).toBeLessThan(wide.tabFont);
  expect(wide.subTarget, 'a sub-tab keeps a 24px pointer target').toBeGreaterThanOrEqual(24);

  // Below the mobile threshold the tabs step down, and the sub-tabs step down by
  // the same factor, so the two bars keep the ratio they wear in the wide layout.
  const narrow = await measure(390);
  expect(narrow.tabFont, JSON.stringify(narrow)).toBeLessThan(wide.tabFont);
  expect(narrow.subFont, JSON.stringify(narrow)).toBeLessThan(narrow.tabFont);
  expect(narrow.subTarget, 'a sub-tab keeps a 24px pointer target').toBeGreaterThanOrEqual(24);
  const ratio = (m) => m.subFont / m.tabFont;
  expect(
    Math.abs(ratio(narrow) - ratio(wide)),
    `the sub-tabs keep their step below the tabs: ${ratio(narrow)} narrow against ${ratio(wide)} wide`,
  ).toBeLessThan(0.02);
});

// Each part of the header gives way only at its own measured threshold, so the
// header keeps one row while the handle, the tabs and the status pair fit
// together, and only the part that no longer fits drops a line.
test('the header gives way one part at a time as the width falls', async ({ page }) => {
  await blockEmbed(page);

  const measure = async (width) => {
    await page.setViewportSize({ width, height: 800 });
    // The game view carries the widest badge, PLAYING, and a selected tab adds
    // its prompt to the tab list, so this is the tightest the header gets.
    await page.goto('/#game');
    await expect(panel(page, 'projects')).toBeVisible();
    return page.evaluate(() => {
      const box = (sel) => {
        const rect = document.querySelector(sel).getBoundingClientRect();
        return {
          top: Math.round(rect.top),
          bottom: Math.round(rect.bottom),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      };
      return {
        brand: box('.brand'),
        status: box('.status'),
        badge: box('.on-air'),
        toggle: box('.theme-toggle'),
        bar: box('.tab-bar'),
        divider: box('.divider'),
        dividerDisplay: getComputedStyle(document.querySelector('.divider')).display,
        badgeDisplay: getComputedStyle(document.querySelector('.on-air')).display,
        statusDisplay: getComputedStyle(document.querySelector('.status')).display,
        scrollW: document.documentElement.scrollWidth,
        vw: window.innerWidth,
      };
    });
  };

  // The pair reads as one control wherever it sits: the badge and the toggle
  // always share one row.
  const sameRow = (m) => Math.abs(m.badge.top - m.toggle.top) <= 8;
  // The divider belongs to the row the handle and the tabs share, so it goes as
  // soon as the tabs take a line of their own.
  const dividerShown = (m) => m.dividerDisplay !== 'none';
  // While the pair has room beside the handle it shares the handle's row.
  const sharesHandleRow = (m) => m.status.top <= m.brand.bottom;

  for (const width of [1280, 1200, wideMin, mobileMax, 960, tabsInlineMin, tabsWrapMax, 600, pairRowMin]) {
    const m = await measure(width);
    expect(sameRow(m), `the pair stays one row at ${width}`).toBe(true);
    // The badge sits on the tabs' row or above it, never below the tabs.
    expect(m.badge.top, `the badge against the tab bar at ${width}`).toBeLessThanOrEqual(m.bar.top + 4);
    expect(m.scrollW, `sideways scroll at ${width}`).toBe(m.vw);
    expect(m.badge.right, `the badge stays inside ${width}`).toBeLessThanOrEqual(m.vw);
  }

  // There is room for all three parts, so the tabs keep the top row and the
  // divider stands between the handle and the tabs.
  for (const width of [1280, wideMin, mobileMax, 960, tabsInlineMin]) {
    const m = await measure(width);
    expect(Math.abs(m.bar.top - m.badge.top), `the tabs share the top row at ${width}`).toBeLessThanOrEqual(20);
    expect(dividerShown(m), `the divider stands at ${width}`).toBe(true);
    expect(m.divider.bottom - m.divider.top, `the divider spans the handle at ${width}`).toBe(
      m.brand.bottom - m.brand.top,
    );
  }

  // The tabs no longer fit beside the pair, so they take a line of their own.
  // The divider goes with them. The pair takes the next row under the handle:
  // the handle is taller than the pair, so the pair never sits beside it once
  // the tabs have moved down.
  for (const width of [tabsWrapMax, 600, pairRowMin]) {
    const m = await measure(width);
    expect(m.bar.top, `the tabs drop a line at ${width}`).toBeGreaterThan(m.badge.top + 20);
    expect(dividerShown(m), `the divider goes at ${width}`).toBe(false);
    expect(sameRow(m), `the pair keeps its row at ${width}`).toBe(true);
    expect(m.status.top, `the pair sits under the handle at ${width}`).toBeGreaterThanOrEqual(
      m.brand.top,
    );
    expect(m.status.right, `the pair stays inside ${width}`).toBeLessThanOrEqual(m.vw);
  }

  // PairRowMin is the narrowest width that still shows the badge. One pixel
  // lower it is gone.
  {
    const m = await measure(pairRowMin);
    expect(m.badgeDisplay, `the badge is still shown at ${pairRowMin}`).not.toBe('none');
    const below = await measure(statusRowMax);
    expect(below.badgeDisplay, `the badge goes at ${statusRowMax}`).toBe('none');
  }

  // Under that width the badge has no room beside the handle either, so it
  // steps out of the header and the toggle keeps the handle's row on its own.
  // Under that width the badge has no room, so it steps out and the toggle
  // keeps its place on its own. ToggleInlineMin is the narrowest width that
  // still shows the toggle, and there the toggle has already wrapped to a row
  // of its own.
  for (const width of [statusRowMax, 390, toggleInlineMin]) {
    const m = await measure(width);
    expect(m.badgeDisplay, `the badge steps out at ${width}`).toBe('none');
    expect(m.statusDisplay, `the toggle stays at ${width}`).not.toBe('none');
    expect(m.toggle.top, `the toggle stays inside the header at ${width}`).toBeGreaterThanOrEqual(
      m.brand.top,
    );
    expect(m.toggle.right, `the toggle stays inside ${width}`).toBeLessThanOrEqual(m.vw);
    expect(m.bar.top, `the tabs take their own row at ${width}`).toBeGreaterThan(m.brand.bottom);
    expect(m.scrollW, `sideways scroll at ${width}`).toBe(m.vw);
  }

  // Under that width the toggle has no room either, so the header keeps only
  // the handle and the tabs. Neither control wraps to a line of its own.
  for (const width of [toggleHideMax, 320]) {
    const m = await measure(width);
    expect(m.statusDisplay, `the controls step out at ${width}`).toBe('none');
    expect(m.bar.top, `the tabs take their own row at ${width}`).toBeGreaterThan(m.brand.bottom);
    expect(m.brand.right, `the handle stays inside ${width}`).toBeLessThanOrEqual(m.vw);
    expect(m.scrollW, `sideways scroll at ${width}`).toBe(m.vw);
  }
});

test('the header never grows past two rows at any width', async ({ page }) => {
  test.setTimeout(180_000);
  await blockEmbed(page);
  await page.goto('/#game');
  await expect(panel(page, 'projects')).toBeVisible();

  // A control that does not fit beside the handle wraps to a line of its own.
  // That makes the header three rows tall, and a whole row for one small box
  // looks broken. Every control must HIDE at the width where it would wrap, so
  // the header is one row or two rows, never three.
  //
  // The heights a healthy header takes are 95 px (one row, wide), 77 px (one
  // row below the mobile breakpoint, with the smaller mark) and 129 px (two
  // rows). A wrapped control makes 177 px, so anything over 150 is a third row.
  //
  // Height is the signal, not a count of the children's tops. On a single row
  // the children align to different baselines, so their tops differ even though
  // they share the row.
  //
  // The walk is at every 1 px, because the fault this guards against is an
  // off-by-one boundary. The media queries are viewport based, so the viewport
  // itself must move. Viewport stepping is the slow part, so the timeout is
  // raised and the wait is left out, since `setViewportSize` resolves once the
  // resize has landed.
  const offenders = [];
  for (let width = 1280; width >= 320; width -= 1) {
    await page.setViewportSize({ width, height: 800 });
    const height = await page.evaluate(() =>
      Math.round(document.querySelector('.site-header').getBoundingClientRect().height),
    );
    if (height > 150) offenders.push(`${width}px is ${height}px tall`);
  }
  expect(offenders, 'the header grew past two rows').toEqual([]);
});

test('the landing view marks the brand row link as current', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#about$/);

  await expect(panel(page, 'about')).toBeVisible();
  await expect(viewLink(page, 'about')).toHaveAttribute('aria-current', 'true');
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'false');
  await expect(page.locator('.brand-link .prompt')).toBeVisible();

  // Leaving the view clears the mark, so only one item ever shows the prompt.
  await tab(page, 'projects').click();
  await expect(page).toHaveURL(/#portfolio$/);
  await expect(viewLink(page, 'about')).not.toHaveAttribute('aria-current', 'true');
  await expect(tab(page, 'projects')).toHaveAttribute('aria-selected', 'true');
});

test('the Audio Productions project loads one frame and unloads the others', async ({ page }) => {
  await blockEmbed(page);
  await page.goto('/');
  await tab(page, 'projects').click();

  await chooseProject(page, 'maximum-slappage');
  await expect(loadedFrames(page)).toHaveCount(1);

  await chooseProject(page, 'soundcloud');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /soundcloud\.com/);
  await expect(page.locator('[data-project="soundcloud"]')).toBeVisible();
  await expect(page.locator('[data-project="maximum-slappage"] iframe[data-embed]')).toHaveAttribute(
    'src',
    'about:blank',
  );
  await expect(page.locator('[data-on-air]')).toHaveText('[ VIBING ]');

  await chooseProject(page, 'smiles');
  await expect(loadedFrames(page)).toHaveCount(1);
  await expect(loadedFrames(page)).toHaveAttribute('src', /decibillyjoel\.github\.io/);
  await expect(page.locator('[data-project="soundcloud"] iframe[data-embed]')).toHaveAttribute(
    'src',
    'about:blank',
  );
});

test('the Audio Productions frame picks its size from the viewport', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await tab(page, 'projects').click();
  await chooseProject(page, 'soundcloud');

  const frame = page.locator('[data-project="soundcloud"] iframe[data-embed]');
  await expect(frame).toHaveAttribute('src', /soundcloud\.com/);
  await expect(frame).toHaveAttribute('width', '800');
  await expect(frame).toHaveAttribute('height', '450');

  await page.setViewportSize({ width: 390, height: 844 });
  // A reload is the only way to mount again, because mounting happens once.
  await page.reload();
  await expect(frame).toHaveAttribute('src', /soundcloud\.com/);
  await expect(frame).toHaveAttribute('width', '324');
  await expect(frame).toHaveAttribute('height', '520');
});

test('a wrapped row of tabs takes the same air the header uses between its rows', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();
  // The bar measures itself once it is on screen, so the marks follow the
  // first paint of the view.
  await expect(page.locator('#panel-projects .sub-tabs')).toHaveAttribute('data-wrapped', 'true');

  const marks = await page.evaluate(() => {
    const items = [...document.querySelectorAll('[data-sub-tab-target]')];
    return items.map((item) => ({
      label: item.textContent.trim(),
      rowEnd: item.dataset.rowEnd === 'true',
      hairline: getComputedStyle(item, '::after').display,
    }));
  });

  // Three rows at this width, so the two items that end a row carry no hairline
  // and every other item keeps one.
  expect(marks.filter((m) => m.rowEnd).map((m) => m.label)).toEqual([
    '> Maximum Slappage',
    '> Smiles Sadistic Adventure',
  ]);
  for (const mark of marks) {
    if (mark.rowEnd) expect(mark.hairline, `${mark.label} ends a row`).toBe('none');
  }
  expect(marks[0].hairline).not.toBe('none');

  const gaps = await page.evaluate(() => {
    // The bars are measured by the boxes of their items, which is what the row
    // rule is placed against: it sits midway between the two rows.
    const box = (el) => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    };
    const rows = (els) => {
      const groups = [];
      for (const el of els) {
        const rect = box(el);
        const last = groups.at(-1);
        if (last && Math.abs(last.top - rect.top) <= 2) last.bottom = Math.max(last.bottom, rect.bottom);
        else groups.push({ ...rect });
      }
      return groups;
    };
    const subs = rows([...document.querySelectorAll('[data-sub-tab-target]')]);
    const tabs = rows([...document.querySelectorAll('[data-tab-target]')]);
    const brand = box(document.querySelector('.brand-link'));
    const rule = document.querySelector('.sub-tabs > .row-rule').getBoundingClientRect();
    return {
      subRows: subs.length,
      subGap: subs[1].top - subs[0].bottom,
      // The gap the header leaves between the handle row and the row of tabs
      // when the tabs have a row of their own.
      headerGap: tabs[0].top - brand.bottom,
      // How far the rule stands off the row above and the row below it.
      above: Math.round(rule.top - subs[0].bottom),
      below: Math.round(subs[1].top - rule.bottom),
    };
  });

  expect(gaps.subRows).toBeGreaterThan(1);
  expect(Math.abs(gaps.subGap - gaps.headerGap)).toBeLessThanOrEqual(1);
  // The line clears both rows it divides by the same amount, and that amount is
  // the one the sections leave between their entries and their outlines.
  expect(gaps.above).toBeGreaterThanOrEqual(7);
  expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(1);
});

test('a single row of sub-tabs keeps its hairline between every pair', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();

  const marks = await page.evaluate(() => ({
    wrapped: document.querySelector('.sub-tabs').dataset.wrapped ?? null,
    items: [...document.querySelectorAll('[data-sub-tab-target]')].map((item) => ({
      rowEnd: item.dataset.rowEnd ?? null,
      hairline: getComputedStyle(item, '::after').display,
    })),
  }));

  expect(marks.wrapped).toBeNull();
  expect(marks.items.map((m) => m.rowEnd)).toEqual([null, null, null, null, null]);
  // Every item but the last keeps a hairline, since no item here ends a row.
  expect(marks.items.slice(0, -1).map((m) => m.hairline)).toEqual(['block', 'block', 'block', 'block']);
});

test('a wrapped bar draws a rule between its rows and drops the hairline at a row end', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: tabsWrapMax, height: 720 });
  await page.goto('/');

  // The header puts the tabs on a row of their own, so one rule divides them.
  const header = page.locator('.site-header');
  await expect(header).toHaveAttribute('data-wrapped', 'true');
  await expect(header.locator(':scope > .row-rule')).toHaveCount(1);
  // The tab bar holds that row alone, so it draws none, and the last tab on the
  // row above carries no hairline.
  await expect(page.locator('.tab-bar')).not.toHaveAttribute('data-wrapped', 'true');
  await expect(page.locator('.tab-bar a[data-row-end]')).toHaveCount(0);
  // A rule is furniture: it never swallows a click on the row it divides.
  await expect(header.locator(':scope > .row-rule')).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('.tab-bar a').first()).toHaveCSS('pointer-events', 'auto');

  // Wide again, the header holds one row and its rule goes away.
  await page.setViewportSize({ width: wideMin, height: 720 });
  await expect(header).not.toHaveAttribute('data-wrapped', 'true');
  await expect(header.locator(':scope > .row-rule')).toHaveCount(0);
});

test('the sub-tabs draw a rule per wrapped row and end each row without a hairline', async ({ page }) => {
  await blockEmbed(page);
  // Narrow enough that five sub-tabs cannot share one line.
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');
  await tab(page, 'projects').click();

  const subs = page.locator('.sub-tabs');
  await expect(subs).toHaveAttribute('data-wrapped', 'true');
  const rows = await page.evaluate(() => {
    const bar = document.querySelector('.sub-tabs');
    const tops = new Set(
      [...bar.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().top)),
    );
    return { lines: tops.size, rules: bar.querySelectorAll(':scope > .row-rule').length };
  });
  expect(rows.lines).toBeGreaterThan(1);
  expect(rows.rules).toBe(rows.lines - 1);
  // Every row but the last ends without a hairline, and every item still sits
  // in the list the keyboard walks.
  await expect(page.locator('.sub-tabs a[data-row-end]')).toHaveCount(rows.lines - 1);
  await expect(page.locator('.sub-tabs a[role="tab"]')).toHaveCount(5);
});

test('a modified arrow leaves the tab list to the browser', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#certs');
  await tab(page, 'certifications').focus();

  // Ctrl with an arrow is a browser or system shortcut, so the list must not
  // move focus and must not swallow the key.
  await page.keyboard.press('Control+ArrowRight');
  await expect(tab(page, 'certifications')).toBeFocused();

  // A plain arrow still moves.
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'projects')).toBeFocused();
});

test('a focus stop stays while it holds the focus', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#game');
  const region = page.locator('#panel-projects .projects-scroll');
  await expect(region).toHaveAttribute('tabindex', '0');
  await region.focus();
  await expect(region).toBeFocused();

  // The next view fits, so it needs no stop. Taking the stop away from the
  // element that holds focus would drop the keyboard user on the body, so it
  // waits until focus has moved on.
  await page.evaluate(() => { location.hash = '#portfolio'; });
  await expect(region).toBeFocused();
  await expect(region).toHaveAttribute('tabindex', '0');
});

test('a view takes a focus stop only while it can scroll', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: wideMin, height: 720 });
  await page.goto('/');

  // About Me is taller than the panel at this height, so it keeps a stop.
  await expect(panel(page, 'about')).toHaveAttribute('tabindex', '0');
  // Given room, the same view fits and gives the stop back.
  await page.setViewportSize({ width: wideMin, height: 2000 });
  await expect(panel(page, 'about')).not.toHaveAttribute('tabindex', '0');

  // A hidden view never takes one, and the projects scroll body takes one only
  // while the project inside it is taller than the body.
  await expect(panel(page, 'certifications')).not.toHaveAttribute('tabindex', '0');
  await expect(page.locator('.projects-scroll')).not.toHaveAttribute('tabindex', '0');
  await page.setViewportSize({ width: wideMin, height: 420 });
  await tab(page, 'projects').click();
  await expect(page.locator('.projects-scroll')).toHaveAttribute('tabindex', '0');
});

test('a row rule is as wide as the tab bar, whatever bar draws it', async ({ page }) => {
  await blockEmbed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await tab(page, 'projects').click();
  await expect(panel(page, 'projects')).toBeVisible();
  await expect(page.locator('#panel-projects .sub-tabs')).toHaveAttribute('data-wrapped', 'true');

  const widths = await page.evaluate(() => {
    const width = (el) => Math.round(el.getBoundingClientRect().width * 10) / 10;
    const bar = document.querySelector('.tab-bar');
    const header = document.querySelector('.site-header');
    const subs = document.querySelector('.sub-tabs');
    return {
      bar: width(bar),
      headerRule: width(header.querySelector(':scope > .row-rule')),
      subRule: width(subs.querySelector(':scope > .row-rule')),
    };
  });
  // The header pads its own box and the sub-tab bar pads its children, so one
  // shared inset is what makes the two rules come out the same length.
  expect(widths.headerRule).toBe(widths.bar);
  expect(widths.subRule).toBe(widths.bar);
});
