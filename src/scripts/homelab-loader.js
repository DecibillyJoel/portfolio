// The homelab figure holds every level in the document and shows one at a time.
// This script owns that switch and the status line. The drawing arrives on its
// own later, so this stays small enough to sit inline with the page.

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
  if (level.dataset.levelKind === 'group') return `${heading}, ${plural(nodes, 'device', 'devices')}.`;
  if (level.dataset.levelKind === 'device') {
    return `${heading}, ${plural(nodes, 'part', 'parts')}, ${plural(wires, 'wire', 'wires')}.`;
  }
  if (level.dataset.levelKind === 'wire') return `${heading}, ${plural(nodes, 'endpoint', 'endpoints')}.`;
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
    if (status) status.textContent = message ?? report(level);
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
