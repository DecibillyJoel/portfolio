// The homelab figure. This module is the lazy chunk and it holds the only
// dependency on the page, so the loader fetches it the first time the visitor
// opens the view. The levels are already in the document as lists of links, so
// this adds a box to each tile and a path to each cable, and nothing else.
// No width test lives here: the boxes are always written, and a style rule alone
// decides whether they are used.
import { hierarchy, treemap } from 'd3-hierarchy';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GAP = 8;
const MIN_BOX = 72;
// A level whose tiles hold parts needs room for both. Every other level is one
// strip of boxes tall enough for a wrapped name and its kind.
const FLAT_HEIGHT = 112;
const NESTED_HEIGHT = 384;
// A device that holds parts keeps its own name in a band at the top of its box,
// and its parts take the rest. Without the band the parts would cover the name.
const HEADER = 40;
// A tile at weight one is still wide enough for a device name to sit on one or
// two lines, so a level with more to show gets a taller strip. Squarify keeps
// the shapes near square, so the area is what decides how a name breaks.
const MIN_TILE_AREA = 22500;

const positive = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
};

// The synthetic root is marked, so it carries no weight of its own and every real
// node counts as at least one. The total is then exactly the sum of the tiles,
// and the tiles together fill the box they are given. A device that holds parts
// is sized by them, so a box that holds a box is never the smaller of the two.
const ROOT_MARK = Symbol('homelab figure root');
const weightOf = (node) =>
  node[ROOT_MARK] || node.children.length > 0 ? 0 : positive(node.weight);

// A tile's share of a level: its parts carry the weight when it holds any.
const subtreeWeight = (node) =>
  node.children.length > 0
    ? node.children.reduce((sum, child) => sum + subtreeWeight(child), 0)
    : positive(node.weight);

// The boxes of one level and of every level below it. A level is laid out on
// its own, so the parts of a device are placed in the part of its box that the
// name does not use. Only the top level is measured against the minimum: a part
// sits in the room its device leaves, so the device's own size is what grows.
function layoutTree(nodes, box, min) {
  const boxes = layoutNodes(
    nodes.map((node) => ({ id: node.id, weight: subtreeWeight(node), children: [] })),
    { width: box.width, height: box.height, min },
  ).map((one) => ({ ...one, x: one.x + box.x, y: one.y + box.y }));

  for (const one of boxes) {
    const node = nodes.find((item) => item.id === one.id);
    if (!node || node.children.length === 0) continue;
    boxes.push(
      ...layoutTree(
        node.children,
        {
          x: one.x,
          y: one.y + HEADER,
          width: one.width,
          height: Math.max(one.height - HEADER, 0),
        },
        min,
      ),
    );
  }

  return boxes;
}

// The tile that holds a tile, by id. A part is measured from the box of the
// device that holds it, so the figure needs this map.
function parentIds(nodes, map = new Map(), parent = null) {
  for (const node of nodes) {
    map.set(node.id, parent);
    parentIds(node.children, map, node.id);
  }
  return map;
}

export function layoutNodes(nodes, { width, height, min = 0 }) {
  if (nodes.length === 0 || !(width > 0) || !(height > 0)) return [];

  const root = hierarchy({ [ROOT_MARK]: true, children: nodes }, (node) => node.children).sum(
    weightOf,
  );
  treemap().size([width, height]).paddingInner(GAP)(root);

  const boxes = [];
  root.eachBefore((node) => {
    if (node.depth === 0) return;
    const boxWidth = Math.min(Math.max(node.x1 - node.x0, min), width);
    const boxHeight = Math.min(Math.max(node.y1 - node.y0, min), height);
    boxes.push({
      id: node.data.id,
      // A box the minimum blew up past the figure keeps its top left corner
      // inside the figure, so no box ever escapes on a narrow level.
      x: Math.min(Math.max(node.x0, 0), Math.max(width - boxWidth, 0)),
      y: Math.min(Math.max(node.y0, 0), Math.max(height - boxHeight, 0)),
      width: boxWidth,
      height: boxHeight,
    });
  });
  return boxes;
}

// The tiles of one level, in document order. A tile that holds a nested list
// becomes a parent, so a device with parts sits inside its own box.
function readNodes(list) {
  return [...list.children]
    .filter((item) => item.dataset.nodeId)
    .map((item) => {
      const nested = item.querySelector('[data-node-children]');
      return {
        id: item.dataset.nodeId,
        weight: item.dataset.nodeWeight,
        children: nested ? readNodes(nested) : [],
      };
    });
}

export function initHomelabFigure(root = document) {
  const host = root.querySelector('[data-homelab-figure]');
  if (!host) return null;

  const doc = host.ownerDocument;
  const svg = host.querySelector('[data-homelab-wires]');

  function draw() {
    const level = host.querySelector('[data-homelab-level]:not([hidden])');
    const list = level?.querySelector('[data-homelab-nodes]');
    if (!level || !list) {
      svg?.replaceChildren();
      return [];
    }

    // The marker lets the style sheet give the list a fixed box before the
    // measurement below. A narrow window keeps the list, because the rule that
    // reads the marker lives inside the wide media query.
    host.setAttribute('data-figure', 'positioned');

    const nodes = readNodes(list);
    const nested = nodes.some((node) => node.children.length > 0);
    const total = nodes.reduce((sum, node) => sum + subtreeWeight(node), 0);
    // The list is a block, so its width is settled before its height is.
    const width = list.getBoundingClientRect().width;
    const flat = Math.ceil((MIN_TILE_AREA * total) / Math.max(width, 1));
    let height = nested ? NESTED_HEIGHT : Math.min(NESTED_HEIGHT, Math.max(FLAT_HEIGHT, flat));

    const frame = host.getBoundingClientRect();
    list.style.setProperty('--figure-height', `${height}px`);
    // The band that holds a device name is one number for the script and the
    // style sheet, so a name can never be measured under a part by accident.
    list.style.setProperty('--tile-header', `${HEADER}px`);
    const area = list.getBoundingClientRect();

    // The treemap can hand a tile a cell under the minimum. Growing that box
    // would push it over a neighbour, so a level with small cells gets a taller
    // figure instead. A level that still asks for more than the cap keeps the
    // clamp, which is the only case where two boxes can touch.
    const fits = (boxes) => boxes.every((box) => box.width >= MIN_BOX && box.height >= MIN_BOX);
    const frameBox = { x: 0, y: 0, width: area.width, height };
    let boxes = layoutTree(nodes, frameBox, 0);
    while (!fits(boxes) && height < NESTED_HEIGHT) {
      height = Math.min(height + FLAT_HEIGHT, NESTED_HEIGHT);
      list.style.setProperty('--figure-height', `${height}px`);
      boxes = layoutTree(nodes, { ...frameBox, height }, 0);
    }
    if (!fits(boxes)) boxes = layoutTree(nodes, { ...frameBox, height }, MIN_BOX);

    const parent = parentIds(nodes);
    const drawn = new Map();
    // Whole pixels keep the style string short and the tile edges crisp.
    const round = (value) => `${Math.round(value)}px`;
    for (const one of boxes) {
      const item = list.querySelector(`[data-node-id="${one.id}"]`);
      if (!item) continue;
      const above = drawn.get(parent.get(one.id)) ?? null;
      item.style.setProperty('--tile-x', round(one.x - (above?.x ?? 0)));
      item.style.setProperty('--tile-y', round(one.y - (above?.y ?? 0)));
      item.style.setProperty('--tile-w', round(one.width));
      item.style.setProperty('--tile-h', round(one.height));
      drawn.set(one.id, one);
    }

    const left = area.left - frame.left;
    const top = area.top - frame.top;
    const centre = (one) => ({
      x: left + one.x + one.width / 2,
      y: top + one.y + one.height / 2,
    });

    const cables = [...level.querySelectorAll('[data-wire-id]')]
      .map((item) => {
        const from = drawn.get(item.dataset.wireFrom);
        const to = drawn.get(item.dataset.wireTo);
        let path = null;

        // A cable is drawn when both of its ends are on this level. With one
        // end here the cable is a row in the list instead, because a line that
        // leaves a tile would run across the tile beside it.
        if (from && to) {
          const a = centre(from);
          const b = centre(to);
          path = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
        }

        if (!path) return null;
        const line = doc.createElementNS(SVG_NS, 'path');
        line.setAttribute('d', path);
        return line;
      })
      .filter(Boolean);

    svg?.replaceChildren(...cables);
    return boxes;
  }

  // A window changes size. The figure is already loaded by then, so a resize is
  // a redraw and never a second request.
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null;
  watch?.observe(host);

  draw();
  return { draw, disconnect: () => watch?.disconnect() };
}
