// The homelab figure holds every level in the document and shows one at a time.
// This script owns that switch and the status line. It holds the one dynamic
// import, which is why it leaves the document and the rest does not.

const KINDS = new Set(['group', 'device', 'wire']);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// A homelab address names a level. Anything else is not a homelab address, and
// the router has already decided what to do with it.
function parseHash(hash) {
  const name = hash.replace(/^#/, '');
  if (name === 'homelab') return { kind: 'root', id: null };
  const [head, kind, id] = name.split('/');
  if (head !== 'homelab' || !KINDS.has(kind) || !id) return null;
  return { kind, id };
}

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
    // The parts of a device are tiles inside its own tile. The count reads the
    // part links under the marker, so it does not count the device's own tile.
    // A device with neither part nor connection says its name alone.
    const parts = level.querySelectorAll('[data-homelab-parts] a').length;
    const said = [];
    if (parts > 0) said.push(plural(parts, 'part', 'parts'));
    if (wires > 0) said.push(plural(wires, 'connection', 'connections'));
    return said.length === 0 ? `${heading}.` : `${heading}, ${said.join(', ')}.`;
  }
  if (kind === 'wire') return `${heading}, ${plural(nodes, 'endpoint', 'endpoints')}.`;
  return `${plural(nodes, 'group', 'groups')}.`;
}

export function initHomelabView(root = document) {
  const host = root.querySelector('[data-homelab]');
  if (!host) return null;

  const levels = [...host.querySelectorAll('[data-homelab-level]')];
  const status = host.querySelector('[data-homelab-status]');
  const rootLevel = levels.find((level) => level.dataset.levelKind === 'root');

  const find = (wanted) =>
    wanted.kind === 'root'
      ? rootLevel
      : levels.find(
          (level) => level.dataset.levelKind === wanted.kind && level.dataset.levelId === wanted.id,
        );

  let current = { level: null, message: null };
  let pending = null;
  let drawing = null;
  let figureFailed = false;

  function announce() {
    if (!status || !current.level) return;
    if (figureFailed) {
      status.textContent = 'The figure did not load. The list still works.';
      return;
    }
    status.textContent = current.message ?? report(current.level);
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

  function show(level, message) {
    // A level that hides the element that holds the focus takes that focus away.
    // The heading of the level that replaces it is the next meaningful stop. The
    // new level is shown first, because a hidden element takes no focus.
    const focused = document.activeElement;
    const reclaimed = Boolean(
      focused && levels.some((other) => other !== level && other.contains(focused)),
    );
    for (const other of levels) other.hidden = other !== level;
    if (reclaimed) level.querySelector('[data-level-heading]')?.focus();
    current = { level, message: message ?? null };
    announce();
    loadFigure();
    // The figure draws the level that is on screen, so a level change is a
    // redraw. The hook is optional: the figure says whether it drew anything.
    drawing?.draw?.();
  }

  function apply(hash) {
    const wanted = parseHash(hash);
    if (!wanted) return;
    const level = find(wanted);
    if (level) {
      show(level);
      return;
    }
    show(rootLevel, `No ${wanted.kind} called "${wanted.id}". Showing all groups.`);
  }

  // The router announces every settled route. The address is read once as well,
  // because the router may have resolved before this script ran.
  root.addEventListener('viewchange', (event) => apply(event.detail.name));
  apply(window.location.hash);

  return { apply };
}
