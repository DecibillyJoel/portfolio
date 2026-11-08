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
