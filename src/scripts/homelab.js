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

// One node record, in the shape layoutLevel reads.
const nodeOf = (item) => ({
  id: item.dataset.nodeId,
  name: nameOf(item),
  weight: Number(item.dataset.nodeWeight) || 1,
});

// The visible level's records, read from the markup. The tiles are the direct
// children of the level's list.
function readLevel(level, list, names) {
  // The layout writes the column order onto the list so the reading order follows
  // the picture. The record order stays the input, so the geometry never depends
  // on the order a previous pass happened to write.
  const nodes = [...list.children]
    .filter((item) => item.dataset.nodeId)
    .sort((a, b) => Number(a.dataset.nodeOrder) - Number(b.dataset.nodeOrder))
    .map(nodeOf);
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
  // The module needs the level kind. A device level fills the width, so it gets
  // two columns of boxes. The kind is on the section, not in the rows.
  return { kind: level.dataset.levelKind, nodes, wires };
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
  // The module picks the column order, so the list follows the picture. Moving
  // each tile to the end in layout order leaves the list in the order the reader
  // sees, and the tab order then runs left to right as the eye does.
  for (const tile of layout.tiles) {
    const item = topLevel.get(tile.id);
    if (item) list.append(item);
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
  if (dir === 'down') {
    return `M ${x - half} ${y - length} L ${x} ${y} L ${x + half} ${y - length} Z`;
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

    // The marker comes off so the host width is measured in natural flow
    // before the module answer is written into the page.
    host.removeAttribute('data-figure');
    const width = host.getBoundingClientRect().width;
    // A hidden panel measures zero. Laying out at that width would write a
    // figure for a space nobody can see.
    if (width === 0) return [];
    const records = readLevel(level, list, names);
    // The module owns the tile floor. Its default is one tile row, so the
    // boxes sit below the tile band and the pins hold.
    const layout = layoutLevel(records, { width });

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
