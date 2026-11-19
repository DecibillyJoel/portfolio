// The homelab figure. This module is the lazy chunk, so the loader fetches it
// the first time the visitor opens the view.
//
// It holds no geometry of its own. The records already sit in the document as
// lists of links, so this reads them back, asks ./homelab-layout.js for the
// drawing, and writes that answer out as custom properties on the elements that
// are already there. No width test lives here: a style rule alone decides
// whether the boxes are used, so a resize is a redraw and never a request.
import { LAYOUT, layoutLevel } from './homelab-layout.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const px = (value) => `${value}px`;

// The name of a tile or a row is the visible text of its own link.
const nameOf = (item) =>
  item.querySelector(':scope > a .tile-name')?.textContent.trim() ?? item.dataset.nodeId;

// A group order arrives as text, and the module compares the two numbers. An
// unknown group is null, which is what the module's lean rule expects.
const groupOrder = (value) => (value === undefined || value === '' ? null : Number(value));

// One node record, in the shape layoutLevel reads. The parts count is the
// number of tiles nested inside this one.
const nodeOf = (item) => ({
  id: item.dataset.nodeId,
  name: nameOf(item),
  weight: Number(item.dataset.nodeWeight) || 1,
  parts: item.querySelectorAll('[data-node-children] li[data-node-id]').length,
});

// The visible level's records, read from the markup. The tiles are the direct
// children of the level's list, because a part is not a column of the level.
function readLevel(level, list, names) {
  const nodes = [...list.children].filter((item) => item.dataset.nodeId).map(nodeOf);
  const wires = [...level.querySelectorAll('[data-wire-id]')].map((item) => ({
    id: item.dataset.wireId,
    name: nameOf(item),
    kind: item.dataset.wireKind,
    from: item.dataset.wireFrom,
    to: item.dataset.wireTo,
    // A row carries no peer name, so the peer's tile gives it.
    fromName: names.get(item.dataset.wireFrom) ?? item.dataset.wireFrom,
    toName: names.get(item.dataset.wireTo) ?? item.dataset.wireTo,
    fromGroup: groupOrder(item.dataset.wireFromGroup),
    toGroup: groupOrder(item.dataset.wireToGroup),
  }));
  return { kind: level.dataset.levelKind, nodes, wires };
}

// The tile floor: the bottom edge of the deepest tile on the level, measured
// from the top of the list. A tile that holds parts is taller, so this is read
// once, in natural flow, before the level is positioned.
function measureFloor(level, list) {
  const items = level.querySelectorAll('li[data-node-id]');
  if (items.length === 0) return undefined;
  const top = list.getBoundingClientRect().top;
  let bottom = 0;
  for (const item of items) bottom = Math.max(bottom, item.getBoundingClientRect().bottom - top);
  return Math.round(bottom);
}

// The module's answer, written on the elements that are already in the page.
function writeLayout(level, list, layout) {
  list.style.setProperty('--figure-height', px(layout.height));
  // The wire list is a sibling of the tile list, so it cannot read the height
  // from the list. The level holds both, so the level carries it as well.
  level.style.setProperty('--figure-height', px(layout.height));

  const topLevel = new Map(
    [...list.children].filter((item) => item.dataset.nodeId)
      .map((item) => [item.dataset.nodeId, item]),
  );
  for (const tile of layout.tiles) {
    const item = topLevel.get(tile.id);
    if (!item) continue;
    item.style.setProperty('--tile-x', px(tile.x));
    item.style.setProperty('--tile-y', px(tile.y));
    item.style.setProperty('--tile-w', px(tile.width));
    item.style.setProperty('--tile-h', px(tile.height));
  }

  // A part is not a column of the level. It sits inside the tile that holds it,
  // so its place is the origin of that tile and the CSS gives it the room. The
  // module returns no geometry for a part, and the adapter adds none.
  for (const part of list.querySelectorAll('[data-node-children] li[data-node-id]')) {
    part.style.setProperty('--tile-x', '0px');
    part.style.setProperty('--tile-y', '0px');
  }

  const rows = new Map(
    [...level.querySelectorAll('[data-wire-id]')]
      .map((item) => [item.dataset.wireId, item]),
  );
  for (const box of layout.boxes) {
    const item = rows.get(box.id);
    if (!item) continue;
    item.style.setProperty('--box-x', px(box.x));
    item.style.setProperty('--box-y', px(box.y));
    item.style.setProperty('--box-w', px(box.width));
    item.style.setProperty('--box-h', px(box.height));
  }
}

// The path of one arrowhead. The head spreads arrowHalf each side of its tip,
// so the class names and the shapes match the drawing prototype.
function arrowPath(arrow, left, top) {
  const x = left + arrow.tip.x;
  const y = top + arrow.tip.y;
  const half = LAYOUT.arrowHalf;
  const { length, dir } = arrow;
  if (dir === 'right') {
    return `M ${x - length} ${y - half} L ${x} ${y} L ${x - length} ${y + half} Z`;
  }
  if (dir === 'left') {
    return `M ${x + length} ${y - half} L ${x} ${y} L ${x + length} ${y + half} Z`;
  }
  return `M ${x - half} ${y + length} L ${x} ${y} L ${x + half} ${y + length} Z`;
}

// The drawing layer. Every segment takes its class from the module's part
// field, so the two rules in src/styles/global.css reach it, and the two
// arrowheads carry their fill inline (ruling R8).
function drawWires(svg, host, list, layout) {
  if (!svg) return;
  const frame = host.getBoundingClientRect();
  const area = list.getBoundingClientRect();
  const left = area.left - frame.left;
  const top = area.top - frame.top;
  const doc = svg.ownerDocument;
  const paths = [];

  for (const part of layout.parts) {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', part.part);
    path.setAttribute('d', `M ${left + part.x1} ${top + part.y1} L ${left + part.x2} ${top + part.y2}`);
    paths.push(path);
  }

  for (const arrow of layout.arrows) {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', arrow.part);
    path.setAttribute('d', arrowPath(arrow, left, top));
    // The two arrowheads are filled, not stroked. The rules in global.css set
    // fill:none for these classes, so the inline style is what wins.
    path.setAttribute('style', arrow.part === 'arrow-in'
      ? 'fill: var(--homelab-entry); stroke: none'
      : 'fill: var(--homelab-exit); stroke: none');
    paths.push(path);
  }

  svg.replaceChildren(...paths);
}

export function initHomelabFigure(root = document) {
  const host = root.querySelector('[data-homelab-figure]');
  if (!host) return null;

  const svg = host.querySelector('[data-homelab-wires]');

  // A row carries no peer name, and a tile's name is the same on every level, so
  // the whole figure gives one map from a device id to its name.
  const names = new Map();
  for (const item of root.querySelectorAll('li[data-node-id]')) {
    const id = item.dataset.nodeId;
    if (id && !names.has(id)) names.set(id, nameOf(item));
  }

  function draw() {
    const level = host.querySelector('[data-homelab-level]:not([hidden])');
    const list = level?.querySelector('[data-homelab-nodes]');
    if (!level || !list) {
      svg?.replaceChildren();
      return [];
    }

    // The floor is read in natural flow, so the marker comes off first. A
    // narrow window already shows the list this way.
    host.removeAttribute('data-figure');
    const width = host.getBoundingClientRect().width;
    const floor = measureFloor(level, list);
    const records = readLevel(level, list, names);
    // The measured floor is the third input the module needs. Without tiles the
    // module keeps its own default.
    const layout = layoutLevel(records, floor === undefined ? { width } : { width, tileFloor: floor });

    host.setAttribute('data-figure', 'positioned');
    writeLayout(level, list, layout);
    drawWires(svg, host, list, layout);
    return layout.tiles;
  }

  // A window changes size. The figure is already loaded by then, so a resize is
  // a redraw and never a second request.
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null;
  watch?.observe(host);

  draw();
  return { draw, disconnect: () => watch?.disconnect() };
}
