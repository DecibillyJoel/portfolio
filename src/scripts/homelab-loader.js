// The homelab figure holds every level in the document and shows one at a time.
// This script owns that switch and the status line. It holds the one dynamic
// import, which is why it leaves the document and the rest does not.

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The status line reads the level itself, so it can never disagree with what is
// on screen, and the count is announced the moment the level changes.
function report(level) {
  // The heading is upper case on screen and the status line is prose, so the
  // name is read from the record instead.
  const heading =
    level.dataset.levelName ?? level.querySelector('[data-level-heading]')?.textContent ?? '';
  const nodes = level.querySelectorAll('[data-node-id]').length;
  const wires = level.querySelectorAll('[data-wire-id]').length;
  const kind = level.dataset.levelKind;
  if (kind === 'group') return `${heading}, ${plural(nodes, 'device', 'devices')}.`;
  if (kind === 'device') {
    // A device page draws its own tile and its connection rows. A device with
    // no connection says its name alone.
    return wires === 0 ? `${heading}.` : `${heading}, ${plural(wires, 'connection', 'connections')}.`;
  }
  // A connection names itself alone. Its two endpoints are the tiles beside it,
  // so counting them tells the reader nothing.
  if (kind === 'wire') return `${heading}.`;
  return `${plural(nodes, 'group', 'groups')}.`;
}

export function initHomelabView(root = document) {
  const host = root.querySelector('[data-homelab]');
  if (!host) return null;

  const levels = [...host.querySelectorAll('[data-homelab-level]')];
  const status = host.querySelector('[data-homelab-status]');

  // A level owns a list of addresses. A match reads the whole list one token at
  // a time, because one address is never the front of another. A level with no
  // list is skipped, so the empty string never reads as an address.
  const find = (address) =>
    address
      ? levels.find((level) => level.dataset.levelHashes?.split(' ').includes(address))
      : undefined;

  let current = { level: null };
  let pending = null;
  let drawing = null;
  let figureFailed = false;

  function announce() {
    if (!status || !current.level) return;
    if (figureFailed) {
      status.textContent = 'The figure did not load. The list still works.';
      return;
    }
    status.textContent = report(current.level);
  }

  function loadFigure() {
    // The drawing is one separate file. It arrives the first time this view
    // opens, so a visitor who never opens the homelab never downloads it. There
    // is no width test: the layout is a style rule, and a window changes size.
    if (pending) return;
    if (status) status.textContent = 'Loading the figure.';
    pending = import('./homelab.js')
      .then((figure) => {
        drawing = figure.initHomelabFigure(host);
      })
      .then(() => announce())
      .catch(() => {
        figureFailed = true;
        announce();
      });
  }

  function show(level) {
    // A level that hides the element that holds the focus takes that focus away.
    // The heading of the level that replaces it is the next meaningful stop. The
    // new level is shown first, because a hidden element takes no focus.
    const focused = document.activeElement;
    const reclaimed = Boolean(
      focused && levels.some((other) => other !== level && other.contains(focused)),
    );
    for (const other of levels) other.hidden = other !== level;
    if (reclaimed) level.querySelector('[data-level-heading]')?.focus();
    current = { level };
    announce();
    loadFigure();
    // The figure draws the level that is on screen, so a level change is a
    // redraw. The hook is optional: the figure says whether it drew anything.
    drawing?.draw?.();
  }

  function apply(name) {
    const address = name.replace(/^#/, '');
    const level = find(address);
    if (level) show(level);
    // No level owns this address. Hand the address back, so the router shows
    // the 404 view. The figure keeps its last level, because it holds the
    // document's own focus when the panel goes away.
  }

  // The router announces every settled route. The address is read once as well,
  // because the router may have resolved before this script ran.
  root.addEventListener('viewchange', (event) => apply(event.detail.name));
  apply(window.location.hash);

  return { apply };
}
