import { initTabs } from './tabs.js';
import { initProjects } from './projects.js';
import { initRowRules } from './rows.js';
import { initScrollFocus } from './scroll.js';

const NOT_FOUND_PANEL = 'not-found';

export function initRouter(root = document) {
  const tabs = initTabs(root);
  const projects = initProjects(root);
  if (!tabs) return;

  // The bars that wrap draw their own row rules, and every scrollable region
  // takes a focus stop only while it can actually scroll.
  initRowRules(root);
  initScrollFocus(root);

  // The view the page marks as its landing view is where a bare address lands,
  // so the default hash is not written twice. The landing view is not a tab, so
  // the marker sits on the link in the brand row.
  const defaultHash =
    root.querySelector('[data-default][data-hash]')?.dataset.hash ??
    root.querySelector('[data-tab-target][data-hash]')?.dataset.hash;

  // In-page targets, such as the skip link, are not routes, so the visible tab
  // stays as it is. The target element itself carries the marker, which keeps
  // this list from drifting away from the markup.
  const ignoredHashes = new Set(
    [...root.querySelectorAll('[data-route-ignore]')].map((element) => element.id),
  );

  // Every homelab address is declared on the level that owns it, as a list of
  // tokens in data-level-hashes. The router reads that set at start, so it
  // holds no second list that can drift. An address in the set opens the
  // homelab view whichever level it names, and the homelab script settles the
  // level from the same hash. Any other address is unknown, so it is a 404.
  const homelabAddresses = new Set(
    [...root.querySelectorAll('[data-level-hashes]')].flatMap((element) =>
      element.dataset.levelHashes.split(' '),
    ),
  );

  const tabRoutes = new Map();
  const projectRoutes = new Map();

  // A tab and a view that sits outside the tab list, such as the About Me link
  // in the brand row, both open a panel by name.
  for (const link of root.querySelectorAll('[data-tab-target][data-hash], [data-view][data-hash]')) {
    tabRoutes.set(link.dataset.hash, link.dataset.tabTarget ?? link.dataset.view);
  }
  for (const link of root.querySelectorAll('[data-sub-tab-target][data-hash]')) {
    projectRoutes.set(link.dataset.hash, link.dataset.subTabTarget);
  }

  const projectTab = root.querySelector('[data-sub-tab-target]')?.closest('[data-panel]')?.dataset.panel;

  // The tab that carries the chooser. It is a control rather than a link, so
  // every press on it is handled here.
  const projectsTab = projectTab
    ? root.querySelector(`[data-tab-target="${projectTab}"]`)
    : null;

  // A press opens the view on the project it holds, and the chooser then stays
  // in sight. The address follows the project, so Back returns to the view the
  // visitor came from. The flag carries that wish across the navigation the
  // press starts, because the route that answers it folds the chooser away.
  // A press while the view is already open only folds the chooser, and leaves
  // the address alone.
  let openChooser = false;

  projectsTab?.addEventListener('click', (event) => {
    event.preventDefault();
    // The view is already on screen, so the press only folds the chooser away.
    if (projectsTab.getAttribute('aria-selected') === 'true') {
      projects?.toggleBar();
      return;
    }
    const id = projects?.current() ?? projects?.defaultId;
    const project = id ? root.querySelector(`[data-sub-tab-target="${id}"][data-hash]`) : null;
    if (!project) return;
    openChooser = true;
    window.location.hash = project.dataset.hash;
  });

  const defaultTitle = document.title;

  function apply(name) {
    document.title = defaultTitle;
    if (projectRoutes.has(name)) {
      if (projectTab) tabs.show(projectTab);
      projects.show(projectRoutes.get(name));
      // A project fills the view, so the chooser folds away, unless a press on
      // the Projects tab asked for it. That is the one difference between two
      // arrivals at the same address, and it is deliberate: the chooser takes
      // 57 px the drawing needs, so a link carries the folded picture and only
      // a press brings the chooser back.
      projects.showBar(openChooser);
      openChooser = false;
      return;
    }
    tabs.show(tabRoutes.get(name) ?? tabRoutes.get(defaultHash));
  }

  // An unknown hash is a real address the user asked for. Keep it in the
  // address bar, hide every tab, and show the 404 view instead.
  function showNotFound() {
    tabs.show(NOT_FOUND_PANEL);
    document.title = `404 - ${defaultTitle}`;
  }

  // Every settled route is announced once, so a panel that holds several levels
  // inside one hash can place itself without reading the address bar. The name
  // is the raw hash, so the listener sees the level and not just the project.
  function viewChanged(name) {
    root.dispatchEvent(new CustomEvent('viewchange', { detail: { name } }));
  }

  function route() {
    let name = window.location.hash.replace(/^#/, '');
    if (ignoredHashes.has(name)) return;
    // The Projects view carries no address of its own, so its own name lands on
    // the project the view holds rather than on a dead address.
    if (projectTab && name === projectTab) {
      name = projects?.defaultId ?? projectTab;
      window.history.replaceState(null, '', `#${name}`);
    }
    // A homelab address opens the homelab project whichever level it names.
    const target = homelabAddresses.has(name) ? 'homelab' : name;
    if (tabRoutes.has(target) || projectRoutes.has(target)) {
      apply(target);
      viewChanged(name);
      return;
    }
    if (name) {
      showNotFound();
      // The 404 view is one view, so it takes one fixed name rather than the
      // unknown address. The row then reads one trail for every dead address.
      viewChanged('404');
      return;
    }
    window.history.replaceState(null, '', `#${defaultHash}`);
    apply(defaultHash);
    viewChanged(defaultHash);
  }

  // Links activate with Enter natively. Space is not native for links, so
  // mirror the tablist keyboard behavior. A button takes both keys already.
  for (const link of root.querySelectorAll('a[data-hash]')) {
    link.addEventListener('keydown', (event) => {
      if (event.key === ' ') {
        event.preventDefault();
        window.location.hash = link.dataset.hash;
      }
    });
  }

  window.addEventListener('hashchange', route);
  route();

  return { route };
}
