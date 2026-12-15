import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, layoutLevel } from '../src/scripts/homelab-layout.js';

const node = (id, name, weight, parts = 0) => ({ id, name, weight, parts });
const wire = (id, name, kind, from, to, fromName, toName, fromGroup, toGroup) => ({
  id, name, kind, from, to, fromName, toName, fromGroup, toGroup,
});
const level = (nodes, wires) => ({ kind: 'group', nodes, wires });

const PAIR = [node('monitor', 'Monitor', 3), node('keyboard', 'Keyboard', 1)];
const ONE = [
  wire('displayport', 'DisplayPort cable', 'Cable', 'monitor', 'keyboard',
    'Monitor', 'Keyboard', 10, 10),
];

test('a level with no connection places its tiles and nothing else', () => {
  const out = layoutLevel(level(PAIR, []), { width: 1208 });

  assert.equal(out.tiles.length, 2);
  assert.equal(out.boxes.length, 0);
  assert.equal(out.parts.length, 0);
  assert.equal(out.arrows.length, 0);
  assert.ok(out.height > LAYOUT.tileHeight, 'the figure keeps room for a box band');
});

test('every tile sits on the top band and inside the frame', () => {
  const out = layoutLevel(level(PAIR, ONE), { width: 1208 });

  for (const tile of out.tiles) {
    assert.equal(tile.y, LAYOUT.top);
    assert.ok(Number.isInteger(tile.x), 'a whole pixel x');
    assert.ok(Number.isInteger(tile.width), 'a whole pixel width');
    assert.ok(tile.x >= LAYOUT.pageInset);
    assert.ok(tile.x + tile.width <= 1208 - LAYOUT.pageInset);
  }
  assert.ok(out.tiles[0].x < out.tiles[1].x, 'the record order is the column order');
  assert.ok(out.tiles[0].width > out.tiles[1].width, 'a heavier device takes more');
});

test('every tile edge is a whole pixel at any width', () => {
  for (const width of [1196, 1226, 1231, 1420]) {
    const out = layoutLevel(level(PAIR, ONE), { width });

    for (const tile of out.tiles) {
      assert.ok(Number.isInteger(tile.x), `x at ${width}`);
      assert.ok(Number.isInteger(tile.width), `width at ${width}`);
      assert.ok(Number.isInteger(tile.x + tile.width), `right edge at ${width}`);
    }
  }
});

test('a box sits in the column of the device it leaves, under the tile floor', () => {
  const out = layoutLevel(level(PAIR, ONE), { width: 1208 });
  const [box] = out.boxes;
  const owner = out.tiles.find((tile) => tile.id === 'monitor');

  assert.equal(box.id, 'displayport');
  assert.ok(box.x >= owner.x && box.x + box.width <= owner.x + owner.width);
  assert.ok(box.y >= out.tileFloor);
  assert.deepEqual(box.lines, ['DisplayPort cable', 'Cable']);
});

test('the height covers the deepest box and follows the tile floor', () => {
  const shallow = layoutLevel(level(PAIR, ONE), { width: 1208, tileFloor: 68 });
  const deep = layoutLevel(level(PAIR, ONE), { width: 1208, tileFloor: 168 });

  assert.ok(shallow.height > shallow.boxes[0].y + shallow.boxes[0].height);
  assert.ok(deep.boxes[0].y > shallow.boxes[0].y, 'a deeper tile pushes the band down');
  assert.ok(deep.height > shallow.height);
});

test('the boxes of one device never share a lane', () => {
  const wires = [1, 2, 3, 4, 5].map((n) =>
    wire(`w${n}`, `Cable ${n}`, 'Cable', 'keyboard', 'monitor', 'Keyboard', 'Monitor', 10, 10));
  const out = layoutLevel(level(PAIR, wires), { width: 1208 });

  const lanes = out.boxes.map((box) => box.y);
  assert.equal(new Set(lanes).size, lanes.length, 'one lane per box');
  assert.ok(out.height > Math.max(...out.boxes.map((b) => b.y + b.height)));
});

test('a label wider than its box still gives one line and wraps the rest', () => {
  const wires = [
    wire('long', 'A very long connection name that cannot fit one line',
      'Cable', 'monitor', 'keyboard', 'Monitor', 'Keyboard', 10, 10),
  ];
  const out = layoutLevel(level(PAIR, wires), { width: 1208 });
  const [box] = out.boxes;

  assert.ok(box.lines.length >= 2);
  assert.ok(box.lines.every((line) => line.length > 0), 'no line is empty');
  assert.equal(box.height, LAYOUT.padTop + LAYOUT.lineHeight * box.lines.length + LAYOUT.padTop - 3);
});

test('a level with one node gives that column the whole frame', () => {
  const out = layoutLevel({ kind: 'device', nodes: [node('um890-pro', 'UM890 Pro', 3, 3)], wires: [] },
    { width: 1208 });

  assert.equal(out.tiles.length, 1);
  assert.equal(out.tiles[0].x, LAYOUT.pageInset);
  assert.equal(out.tiles[0].width, 1208 - 2 * LAYOUT.pageInset);
});

// One device page with two connections that both leave toward the same group.
// The boxes must spread over two columns even so.
const MOUSE_PAGE = [node('mouse', 'Mouse', 3)];
const MOUSE_PAGE_WIRES = [
  wire('cable', 'Mouse cable', 'Cable', 'mouse', 'um890-pro', 'Mouse',
    'UM890 Pro', 20, 10),
  wire('link', 'Receiver link', 'Cable', 'mouse', 'keyboard', 'Mouse',
    'Keyboard', 20, 10),
];

// One device page with four connections, so the two columns hold two rows.
const HUB_PAGE = [node('um890-pro', 'UM890 Pro', 3, 3)];
const HUB_PAGE_WIRES = [
  wire('w1', 'Cable 1', 'Cable', 'um890-pro', 'a', 'UM890 Pro', 'A', 30, 10),
  wire('w2', 'Cable 2', 'Cable', 'um890-pro', 'b', 'UM890 Pro', 'B', 30, 10),
  wire('w3', 'Cable 3', 'Cable', 'um890-pro', 'c', 'UM890 Pro', 'C', 30, 40),
  wire('w4', 'Cable 4', 'Cable', 'um890-pro', 'd', 'UM890 Pro', 'D', 30, 40),
];

test('a device page puts its boxes in two even columns round the figure centre', () => {
  const out = layoutLevel({ kind: 'device', nodes: MOUSE_PAGE, wires: MOUSE_PAGE_WIRES },
    { width: 1240 });
  const mid = 1240 / 2;
  const [left, right] = out.boxes;

  assert.equal(out.boxes.length, 2);
  assert.equal(left.x + left.width, mid - LAYOUT.gutter / 2, 'the left column ends at the gutter');
  assert.equal(right.x, mid + LAYOUT.gutter / 2, 'the right column starts at the gutter');
  assert.equal(left.width, right.width, 'the two columns hold one width');
  assert.equal(left.y, right.y, 'the two boxes share a row');
  assert.ok(left.x < mid && right.x > mid, 'one box on each side of the centre');
  for (const box of out.boxes) {
    assert.ok(Number.isInteger(box.x), 'a whole pixel left edge');
    assert.ok(Number.isInteger(box.x + box.width), 'a whole pixel right edge');
  }
});

test('a device page runs one port line down the centre and taps each inner edge', () => {
  const out = layoutLevel({ kind: 'device', nodes: MOUSE_PAGE, wires: MOUSE_PAGE_WIRES },
    { width: 1240 });
  const mid = 620;
  const [left, right] = out.boxes;
  const ports = out.parts.filter((part) => part.part === 'port');
  const taps = out.parts.filter((part) => part.part === 'tap');
  const into = (id) => out.arrows.find((arrow) => arrow.part === 'arrow-in' && arrow.wire === id);

  assert.equal(ports.length, 1, 'one green port line down the figure');
  assert.equal(ports[0].x1, mid, 'it runs down the figure centre');
  assert.equal(ports[0].y1, out.tileFloor, 'it starts at the tile floor');
  assert.equal(ports[0].y2, left.y + LAYOUT.tapLift, 'it ends at the deepest tap');

  const leftTap = taps.find((part) => part.wire === 'cable');
  const rightTap = taps.find((part) => part.wire === 'link');
  assert.equal(leftTap.x1, mid, 'the left tap leaves the centre line');
  assert.equal(leftTap.x2, 609, 'it stops one arrow short of the right edge');
  assert.equal(rightTap.x1, mid, 'the right tap leaves the centre line');
  assert.equal(rightTap.x2, 631, 'it stops one arrow short of the left edge');
  assert.equal(into('cable').tip.x, left.x + left.width, 'the arrow lands on the inner edge');
  assert.equal(into('cable').dir, 'left', 'the arrow points into the box');
  assert.equal(into('link').tip.x, right.x, 'the arrow lands on the inner edge');
  assert.equal(into('link').dir, 'right', 'the arrow points into the box');
});

test('a device page with four connections fills two rows of two boxes', () => {
  const out = layoutLevel({ kind: 'device', nodes: HUB_PAGE, wires: HUB_PAGE_WIRES },
    { width: 1240 });
  const mid = 620;
  const rows = [...new Set(out.boxes.map((box) => box.y))];

  assert.equal(out.boxes.length, 4);
  assert.equal(rows.length, 2, 'the boxes take two rows');
  for (const y of rows) {
    const row = out.boxes.filter((box) => box.y === y);
    assert.equal(row.length, 2, 'two boxes share each row');
    assert.ok(row[0].x < mid && row[1].x > mid, 'one box each side of the centre');
    assert.equal(row[0].width, row[1].width, 'the two columns hold one width');
  }
});

test('a device page with one connection keeps the centre drop and the down arrow', () => {
  const out = layoutLevel({ kind: 'device', nodes: MOUSE_PAGE, wires: [MOUSE_PAGE_WIRES[0]] },
    { width: 1240 });
  const [box] = out.boxes;
  const tap = out.parts.find((part) => part.part === 'tap');
  const port = out.parts.find((part) => part.part === 'port');
  const arrow = out.arrows.find((one) => one.part === 'arrow-in');

  assert.equal(out.tiles[0].width, 1240 - 2 * LAYOUT.pageInset, 'the tile still spans the figure');
  assert.equal(box.x + box.width / 2, 620, 'the lone box stays centred under the figure');
  assert.equal(tap, undefined, 'a lone box takes no side tap');
  assert.equal(arrow.dir, 'down', 'the entry points down');
  assert.equal(arrow.tip.x, box.x + box.width / 2, 'it lands on the box centre');
  assert.equal(port.x1, arrow.tip.x, 'the port line runs down the same column');
  assert.equal(port.y2, box.y, 'the port line reaches the box top');
});

const CROSSING = [
  node('um890-pro', 'UM890 Pro', 3, 3),
  node('keyboard', 'Keyboard', 1),
  node('mouse', 'Mouse', 1),
];
const CROSSING_WIRES = [
  wire('keyboard-to-pc', 'Keyboard cables', 'Cable', 'keyboard', 'um890-pro',
    'Keyboard', 'UM890 Pro', 30, 30),
  wire('mouse-to-keyboard', 'Wireless link to the receiver', 'Cable', 'mouse',
    'keyboard', 'Mouse', 'Keyboard', 10, 10),
  wire('mic-to-pc', 'Microphone cable', 'Cable', 'monitor-x', 'um890-pro',
    'Microphone', 'UM890 Pro', 10, 30),
];
const HUB = [
  node('um890-pro', 'UM890 Pro', 3, 3),
  node('keyboard', 'Keyboard', 1),
  node('mouse', 'Mouse', 1),
];
const HUB_WIRES = [
  wire('keyboard-to-pc', 'Keyboard cable', 'Cable', 'keyboard', 'um890-pro',
    'Keyboard', 'UM890 Pro', 30, 30),
  wire('mouse-to-pc', 'Mouse cable', 'Cable', 'mouse', 'um890-pro',
    'Mouse', 'UM890 Pro', 10, 30),
];
const axisKey = (part) => (part.x1 === part.x2 ? `v${part.x1}` : `h${part.y1}`);
const overlap = (a, b) => {
  if (a.x1 === a.x2 && b.x1 === b.x2 && a.x1 === b.x1) {
    return Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2)) -
      Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
  }
  if (a.y1 === a.y2 && b.y1 === b.y2 && a.y1 === b.y1) {
    return Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2)) -
      Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
  }
  return -Infinity;
};

// No two drawn segments of a level may share an axis. The one exemption is the
// two ports of one column, which are one bus line by design. The check reads the
// raw geometry, so a merge of two paths cannot hide a pair.
const noSharedAxis = (segments, label) => {
  assert.ok(Array.isArray(segments), `${label}: the raw segments are exposed`);
  const seen = [];
  for (const part of segments) {
    for (const other of seen.filter((one) => axisKey(one) === axisKey(part))) {
      if (part.part === 'port' && other.part === 'port') continue;
      assert.ok(overlap(part, other) <= 0.5,
        `${label}: ${part.wire} ${part.part} shares a line with ${other.wire} ${other.part}`);
    }
    seen.push(part);
  }
};

test('no two drawn segments share a line, except the bus of one column', () => {
  const out = layoutLevel(level(CROSSING, CROSSING_WIRES), { width: 1208 });

  noSharedAxis(out.segments, 'CROSSING'); // the raw geometry, before the merge
  noSharedAxis(out.parts, 'CROSSING'); // and the merged lines that are drawn
});

test('two runs that reach one hub take one corridor each', () => {
  const out = layoutLevel(level(HUB, HUB_WIRES), { width: 1208 });

  // The two runs overlap in x (27..661 and 34..940), so a shared corridor would
  // draw them at one y and overlap 627 px. The invariant reads the geometry.
  noSharedAxis(out.segments, 'the hub');
  noSharedAxis(out.parts, 'the hub');
  assert.equal(out.corridors, 2, 'the two runs overlap in x, so each needs a corridor');
});

test('an arrival takes its own channel, never the green port line', () => {
  const out = layoutLevel(level(CROSSING, CROSSING_WIRES), { width: 1208 });
  const arrivals = out.parts.filter((part) => part.part === 'wire' && part.wire === 'mouse-to-keyboard');
  const ports = new Set(out.parts.filter((part) => part.part === 'port').map((part) => part.x1));
  const riser = arrivals.find((part) => part.x1 === part.x2);

  assert.ok(riser, 'the run turns up into the peer');
  assert.ok(!ports.has(riser.x1), 'the riser keeps its own channel');
});

test('an entry ends in an arrow on its box, and an off-level exit in an arrow at the edge', () => {
  const out = layoutLevel(level(CROSSING, CROSSING_WIRES), { width: 1208 });
  const [box] = out.boxes;
  const inArrow = out.arrows.filter((arrow) => arrow.part === 'arrow-in');

  assert.ok(inArrow.length >= 1);
  // Every column here holds one box, so every entry comes straight down into the
  // top centre of its box.
  assert.equal(inArrow[0].dir, 'down');
  assert.equal(inArrow[0].tip.x, box.x + Math.round(box.width / 2));
  assert.equal(inArrow[0].tip.y, box.y);
  assert.equal(inArrow[0].length, LAYOUT.arrowIn);
  for (const arrow of out.arrows.filter((one) => one.part === 'arrow-out' && one.dir !== 'up')) {
    assert.equal(arrow.tip.x, arrow.dir === 'left' ? LAYOUT.edge : 1208 - LAYOUT.edge);
  }

  // arrowHalf is the half width of an arrowhead. The prototype states the value
  // ARROW_HALF = 4.0 pixels, so the head spans eight pixels across the arrow.
  // The span is written as the prototype's number, not as twice the constant.
  // Thus a change to the constant fails here as well as on the guard above.
  assert.equal(LAYOUT.arrowHalf, 4);
  for (const arrow of out.arrows) {
    const [lo, hi] = arrow.dir === 'up'
      ? [arrow.tip.x - LAYOUT.arrowHalf, arrow.tip.x + LAYOUT.arrowHalf]
      : [arrow.tip.y - LAYOUT.arrowHalf, arrow.tip.y + LAYOUT.arrowHalf];
    assert.equal(hi - lo, 8, 'the head spans the prototype wing');
    assert.ok(lo >= 0 && hi <= 1208, `${arrow.wire} ${arrow.part} wing stays in the frame`);
  }
});

test('a half-pixel column mid breaks to the even pixel, the way python round() does', () => {
  // The hub column at width 1280: 16 + 881 / 2 = 456.5. Python round() takes the
  // even pixel 456, so the split boundary is 456 - 19 = 437. Math.round() would
  // take 457 and put the boundary at 438.
  const out = layoutLevel(level(SPLIT, SPLIT_WIRES), { width: 1280 });
  const tile = out.tiles.find((one) => one.id === 'hub');
  const leftBox = out.boxes.find((box) => box.id === 'w-right');

  assert.equal(tile.x + tile.width / 2, 456.5, 'the column mid really is a half pixel');
  assert.equal(leftBox.x + leftBox.width, 437, 'the left half ends at the even pixel');
});

test('a wide gutter can push a narrow half under the split minimum', () => {
  // The gutter is 38, so each half needs 19 px of it. At width 520 the hub column
  // has too little left of each half, so it stops splitting and both of its
  // boxes take the whole inner width.
  const out = layoutLevel(level(SPLIT, SPLIT_WIRES), { width: 520 });
  for (const box of out.boxes) {
    assert.equal(box.x, 39, `${box.id} starts at the inner left edge`);
    assert.equal(box.x + box.width, 304, `${box.id} ends at the inner right edge`);
  }
});

test('two exit stubs in one column never fuse across the lane gap', () => {
  const wires = [
    wire('first', 'First cable', 'Cable', 'keyboard', 'monitor', 'Keyboard',
      'Monitor', 10, 10),
    wire('second', 'Second cable', 'Cable', 'keyboard', 'monitor', 'Keyboard',
      'Monitor', 10, 10),
  ];
  const out = layoutLevel(level(PAIR, wires), { width: 1208 });
  const stubs = out.parts.filter((part) => part.x1 === part.x2
    && part.part === 'wire' && Math.abs(part.y2 - part.y1) === LAYOUT.stub);

  assert.equal(stubs.length, 2, 'both stubs stay separate');
  assert.equal(stubs[0].x1, stubs[1].x1, 'the two stubs share one channel');
  assert.ok(Math.abs(stubs[0].y1 - stubs[1].y1) > LAYOUT.stub, 'a gap separates them');
});

test('every box edge is a whole pixel', () => {
  const out = layoutLevel(level(PAIR, ONE), { width: 1208 });

  for (const box of out.boxes) {
    assert.ok(Number.isInteger(box.y), 'top');
    assert.ok(Number.isInteger(box.y + box.height), 'bottom');
    assert.ok(Number.isInteger(box.x), 'left');
    assert.ok(Number.isInteger(box.x + box.width), 'right');
  }
});

test('a single word wider than its box keeps its line, and a lone box enters from above', () => {
  const wires = [
    wire('wide', 'Supercalifragilisticexpialidocious', 'Cable', 'monitor',
      'keyboard', 'Monitor', 'Keyboard', 10, 10),
  ];
  const out = layoutLevel(level(PAIR, wires), { width: 1208 });
  const [box] = out.boxes;
  const tap = out.parts.find((part) => part.part === 'tap' && part.wire === 'wide');
  const port = out.parts.find((part) => part.part === 'port' && part.wire === 'wide');
  const inArrow = out.arrows.find((arrow) => arrow.part === 'arrow-in' && arrow.wire === 'wide');

  assert.deepEqual(box.lines, ['Supercalifragilisticexpialidocious', 'Cable']);
  assert.equal(tap, undefined, 'a lone box takes no side tap');
  assert.equal(inArrow.dir, 'down', 'the arrow points down into the box');
  assert.equal(inArrow.tip.x, box.x + Math.round(box.width / 2), 'it lands on the top centre');
  assert.equal(inArrow.tip.y, box.y, 'it lands on the top edge');
  assert.equal(port.x1, inArrow.tip.x, 'the port line runs down the same column');
});

// One device with one connection to a peer on another level. The column is wide
// enough to split, so the box must not cross its own column to reach the wrong
// side of the figure.
const LONE = [node('mini-monitor', 'Mini monitor', 1)];
const LONE_WIRE_RIGHT = [
  wire('hdmi', 'Mini HDMI cable', 'Cable', 'mini-monitor', 'graphics-card',
    'Mini monitor', 'Graphics card', 10, 30),
];
const LONE_WIRE_LEFT = [
  wire('hdmi', 'Mini HDMI cable', 'Cable', 'mini-monitor', 'graphics-card',
    'Mini monitor', 'Graphics card', 30, 10),
];

// One column that holds two boxes, one leaving each way, so it can split. The
// heavy hub owns both connections.
const SPLIT = [node('hub', 'Hub', 3), node('side', 'Side', 1)];
const SPLIT_WIRES = [
  wire('w-left', 'Cable left', 'Cable', 'hub', 'far-a', 'Hub', 'Far A', 10, 30),
  wire('w-right', 'Cable right', 'Cable', 'hub', 'far-b', 'Hub', 'Far B', 30, 10),
];

// One column that stacks two boxes. Both leave toward a peer whose group sits
// after the owner's, so both travel right.
const STACK_RIGHT = [node('alpha', 'Alpha', 5), node('beta', 'Beta', 1)];
const STACK_WIRES = [
  wire('w-a', 'Cable A', 'Cable', 'alpha', 'far', 'Alpha', 'Far', 10, 20),
  wire('w-b', 'Cable B', 'Cable', 'alpha', 'far2', 'Alpha', 'Far 2', 10, 20),
  wire('w-back', 'Back cable', 'Cable', 'beta', 'alpha', 'Beta', 'Alpha', 10, 10),
];
// The same two boxes, both leaving toward a peer whose group sits before the
// owner's, so both travel left.
const STACK_WIRES_LEFT = [
  wire('w-a', 'Cable A', 'Cable', 'alpha', 'far', 'Alpha', 'Far', 30, 10),
  wire('w-b', 'Cable B', 'Cable', 'alpha', 'far2', 'Alpha', 'Far 2', 30, 10),
  wire('w-back', 'Back cable', 'Cable', 'beta', 'alpha', 'Beta', 'Alpha', 10, 10),
];
// One box leaves each way, so the column has no free side.
const STACK_WIRES_BOTH = [
  wire('w-a', 'Cable A', 'Cable', 'alpha', 'far', 'Alpha', 'Far', 30, 10),
  wire('w-b', 'Cable B', 'Cable', 'alpha', 'far2', 'Alpha', 'Far 2', 10, 20),
  wire('w-back', 'Back cable', 'Cable', 'beta', 'alpha', 'Beta', 'Alpha', 10, 10),
];

const portOf = (out, id) => out.parts.find((part) => part.part === 'port' && part.wire === id);
const tapOf = (out, id) => out.parts.find((part) => part.part === 'tap' && part.wire === id);
const inArrowOf = (out, id) => out.arrows.find((one) => one.part === 'arrow-in' && one.wire === id);

test('a stacked column whose boxes leave right runs its port line down its left', () => {
  const out = layoutLevel(level(STACK_RIGHT, STACK_WIRES), { width: 300 });
  const tile = out.tiles.find((one) => one.id === 'alpha');
  const box = out.boxes.find((one) => one.id === 'w-a');
  const port = portOf(out, 'w-a');
  const tap = tapOf(out, 'w-a');
  const arrow = inArrowOf(out, 'w-a');

  assert.equal(port.x1, tile.x + LAYOUT.bus, 'the port line takes the left margin');
  assert.equal(tap.x1, port.x1, 'the tap leaves the port line');
  assert.equal(tap.x2, box.x - LAYOUT.arrowIn, 'it stops one arrow short');
  assert.equal(arrow.tip.x, box.x, 'the arrow lands on the left edge');
  assert.equal(arrow.dir, 'right', 'the arrow points into the box');
});

test('a stacked column whose boxes leave left runs its port line down its right', () => {
  const out = layoutLevel(level(STACK_RIGHT, STACK_WIRES_LEFT), { width: 300 });
  const tile = out.tiles.find((one) => one.id === 'alpha');
  const box = out.boxes.find((one) => one.id === 'w-a');
  const port = portOf(out, 'w-a');
  const tap = tapOf(out, 'w-a');
  const arrow = inArrowOf(out, 'w-a');

  assert.equal(port.x1, tile.x + tile.width - LAYOUT.bus, 'the port line takes the right margin');
  assert.equal(tap.x1, port.x1, 'the tap leaves the port line');
  assert.equal(tap.x2, box.x + box.width + LAYOUT.arrowIn, 'it stops one arrow short');
  assert.equal(arrow.tip.x, box.x + box.width, 'the arrow lands on the right edge');
  assert.equal(arrow.dir, 'left', 'the arrow points into the box');
});

test('a stacked column with a box each way still puts its port line on a margin', () => {
  const out = layoutLevel(level(STACK_RIGHT, STACK_WIRES_BOTH), { width: 300 });
  const tile = out.tiles.find((one) => one.id === 'alpha');
  const port = portOf(out, 'w-a');
  const margins = [tile.x + LAYOUT.bus, tile.x + tile.width - LAYOUT.bus];

  // Neither side is free here, so the count decides. Either margin is valid, so
  // the test pins that it lands on one of them and that every arrow still points
  // into its own box.
  assert.ok(margins.includes(port.x1), 'the port line sits on one margin of its column');
  for (const id of ['w-a', 'w-b']) {
    const box = out.boxes.find((one) => one.id === id);
    const arrow = inArrowOf(out, id);
    const fromLeft = arrow.tip.x === box.x;
    const fromRight = arrow.tip.x === box.x + box.width;
    assert.ok(fromLeft || fromRight, `${id} takes its arrow on an edge`);
    assert.equal(arrow.dir, fromLeft ? 'right' : 'left', `${id} arrow points inward`);
    assert.equal(tapOf(out, id).x1, port.x1, `${id} taps its own port line`);
  }
});

// Every horizontal segment this connection draws.
const horizontals = (out, id) => out.parts.filter(
  (part) => part.wire === id && part.part === 'wire' && part.y1 === part.y2,
);

test('an exit never crosses its own box to reach the far side', () => {
  for (const [label, wires] of [['right', LONE_WIRE_RIGHT], ['left', LONE_WIRE_LEFT]]) {
    const out = layoutLevel(level(LONE, wires), { width: 1226 });
    const box = out.boxes[0];
    const left = box.x;
    const right = box.x + box.width;

    for (const part of horizontals(out, 'hdmi')) {
      const lo = Math.min(part.x1, part.x2);
      const hi = Math.max(part.x1, part.x2);
      // The travel inside the box is the overlap of the segment with the box
      // span. A segment that reaches the far side of its own box crosses it.
      const inside = Math.min(hi, right) - Math.max(lo, left);
      assert.ok(
        inside < box.width / 2,
        `${label}: a segment crosses ${Math.round(inside)} px of its own `
        + `${Math.round(box.width)} px box`,
      );
    }
  }
});

test('a box keeps its entry line and its port, whichever half it sits in', () => {
  const out = layoutLevel(level(SPLIT, SPLIT_WIRES), { width: 1280 });
  const halves = ['w-right', 'w-left'];

  for (const id of halves) {
    const label = id;
    const box = out.boxes.find((one) => one.id === id);
    const tap = out.parts.find((part) => part.part === 'tap' && part.wire === id);
    const port = out.parts.find((part) => part.part === 'port' && part.wire === id);
    const arrow = out.arrows.find((a) => a.part === 'arrow-in' && a.wire === id);

    assert.ok(tap, `${label}: the box lost its entry tap`);
    assert.equal(arrow.tip.x, box.x, `${label}: the arrow must land on the box`);
    assert.equal(tap.x2, box.x - LAYOUT.arrowIn, `${label}: the tap must stop at the arrow`);
    assert.equal(tap.x1, port.x1, `${label}: the tap must leave the port line`);
    // The port line must not run through the box it feeds.
    assert.ok(
      port.x1 <= box.x || port.x1 >= box.x + box.width,
      `${label}: the port line runs through its own box`,
    );
  }
});

test('a lone box is centred under its tile and enters from the top centre', () => {
  for (const [label, wires] of [['right', LONE_WIRE_RIGHT], ['left', LONE_WIRE_LEFT]]) {
    const out = layoutLevel(level(LONE, wires), { width: 1226 });
    const tile = out.tiles[0];
    const box = out.boxes[0];
    const arrow = out.arrows.find((one) => one.part === 'arrow-in');
    const tap = out.parts.find((one) => one.part === 'tap');

    // One box has no lane to share, so it must not be squeezed into a half.
    assert.equal(
      box.x + box.width / 2,
      tile.x + tile.width / 2,
      `${label}: the box is not centred under its tile`,
    );
    assert.equal(tap, undefined, `${label}: a lone box must not take a side tap`);
    assert.equal(arrow.dir, 'down', `${label}: the entry must point down`);
    assert.equal(
      arrow.tip.x,
      box.x + box.width / 2,
      `${label}: the entry must land on the box centre`,
    );
    assert.equal(arrow.tip.y, box.y, `${label}: the entry must land on the top edge`);
  }
});

// How many times a vertical drop passes through a run that sits in a shallower
// corridor. Every one of those is a visible wire crossing.
const crossings = (out) => {
  const runs = out.parts.filter((part) => part.part === 'wire');
  const verticals = runs.filter((one) => one.x1 === one.x2 && one.y1 !== one.y2);
  const horizontals = runs.filter((one) => one.y1 === one.y2 && one.x1 !== one.x2);
  let total = 0;
  for (const down of verticals) {
    const ylo = Math.min(down.y1, down.y2);
    const yhi = Math.max(down.y1, down.y2);
    for (const across of horizontals) {
      const xlo = Math.min(across.x1, across.x2);
      const xhi = Math.max(across.x1, across.x2);
      if (down.x1 > xlo + 0.5 && down.x1 < xhi - 0.5
        && across.y1 > ylo + 0.5 && across.y1 < yhi - 0.5) total += 1;
    }
  }
  return total;
};

test('the corridor order keeps the crossings down without adding a corridor', () => {
  // The packer tries several orders and keeps the one with the fewest corridors,
  // then the fewest crossings. A corridor costs height, so the count below must
  // not grow, and the crossings are pinned so a worse order cannot slip in.
  const crossing = layoutLevel(level(CROSSING, CROSSING_WIRES), { width: 1208 });
  assert.equal(crossing.corridors, 1, 'the fixtures share one corridor');
  assert.equal(crossings(crossing), 2, 'the crossings of the crossing fixture');

  const split = layoutLevel(level(SPLIT, SPLIT_WIRES), { width: 1280 });
  assert.equal(split.corridors, 1, 'the split fixture shares one corridor');
  assert.equal(crossings(split), 0, 'the split fixture draws no crossing');
});

test('a weight of zero or less never makes the share divide by zero', () => {
  const odd = [node('a', 'A', -1), node('b', 'B', 1)];
  const out = layoutLevel(level(odd, [wire('w', 'Cable', 'Cable', 'a', 'b', 'A', 'B', 10, 10)]), { width: 1200 });

  // Every number the page writes as a custom property has to be a real one. A
  // NaN width is dropped by CSS and the tile lands on top of its neighbour.
  for (const tile of out.tiles) {
    assert.ok(Number.isFinite(tile.width) && tile.width > 0, `${tile.id} has a real width`);
    assert.ok(Number.isFinite(tile.x), `${tile.id} has a real left`);
  }
  for (const part of out.parts) {
    for (const value of [part.x1, part.y1, part.x2, part.y2]) {
      assert.ok(Number.isFinite(value), 'every segment coordinate is a real number');
    }
  }
});
