import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutNodes } from '../src/scripts/homelab.js';

// The figure turns a list of weighted nodes into boxes inside one rectangle. The
// drawing itself needs a browser, so only the arithmetic is tested here.

const box = (id, weight, children = []) => ({ id, weight, children });

const area = (one) => one.width * one.height;

test('one node fills the box without dividing by zero', () => {
  const boxes = layoutNodes([box('a', 1)], { width: 100, height: 50, min: 4 });
  assert.deepEqual(boxes, [{ id: 'a', x: 0, y: 0, width: 100, height: 50 }]);
});

test('a child box sits inside its parent box', () => {
  const boxes = layoutNodes([box('outer', 1, [box('inner', 1)])], {
    width: 200,
    height: 200,
    min: 0,
  });
  const outer = boxes.find((one) => one.id === 'outer');
  const inner = boxes.find((one) => one.id === 'inner');

  assert.equal(boxes.length, 2, 'a child is laid out too');
  assert.ok(inner.x >= outer.x, 'the child starts inside the parent');
  assert.ok(inner.y >= outer.y, 'the child starts inside the parent');
  assert.ok(inner.x + inner.width <= outer.x + outer.width, 'the child ends inside the parent');
  assert.ok(inner.y + inner.height <= outer.y + outer.height, 'the child ends inside the parent');
});

test('a heavier node gets a larger box', () => {
  const boxes = layoutNodes([box('light', 1), box('heavy', 3)], {
    width: 400,
    height: 200,
    min: 0,
  });
  const light = boxes.find((one) => one.id === 'light');
  const heavy = boxes.find((one) => one.id === 'heavy');

  assert.ok(area(heavy) > area(light), `${area(heavy)} is larger than ${area(light)}`);
});

test('the minimum size keeps every box inside the figure', () => {
  const nodes = [box('big', 50)];
  for (let i = 0; i < 40; i += 1) nodes.push(box(`small-${i}`, 0.1));

  const boxes = layoutNodes(nodes, { width: 800, height: 400, min: 24 });

  assert.equal(boxes.length, 41);
  for (const one of boxes) {
    assert.ok(one.x >= 0 && one.y >= 0, `${one.id} starts inside the figure`);
    assert.ok(one.x + one.width <= 800, `${one.id} ends inside the figure`);
    assert.ok(one.y + one.height <= 400, `${one.id} ends inside the figure`);
    assert.ok(one.width >= 24 || one.height >= 24, `${one.id} is readable`);
  }
});

test('a minimum taller than the figure cannot push a box off it', () => {
  const boxes = layoutNodes([box('a', 1), box('b', 1)], { width: 300, height: 40, min: 104 });

  assert.equal(boxes.length, 2);
  for (const one of boxes) {
    assert.ok(one.y >= 0, `${one.id} keeps its top inside the figure`);
    assert.ok(one.y + one.height <= 40, `${one.id} ends inside the figure`);
    assert.ok(one.x >= 0 && one.x + one.width <= 300, `${one.id} fits across`);
  }
});

test('a node with no usable weight still gets a box', () => {
  const boxes = layoutNodes([box('a', 0), { id: 'b', children: [] }], {
    width: 100,
    height: 100,
    min: 0,
  });

  assert.equal(boxes.length, 2);
  for (const one of boxes) assert.ok(area(one) > 0, `${one.id} has an area`);
});

test('an empty figure lays out nothing', () => {
  assert.deepEqual(layoutNodes([], { width: 100, height: 100, min: 4 }), []);
  assert.deepEqual(layoutNodes([box('a', 1)], { width: 0, height: 100, min: 4 }), []);
});

// The figure lays out exact cells first and grows the strip until every cell is
// large enough, so the boxes it is asked to position never overlap. The old
// clamp could push a tile 2px over its neighbour.
test('exact cells never overlap, at any width the panel can take', () => {
  const nodes = [box('a', 3), box('b', 1), box('c', 2), box('d', 1), box('e', 4), box('f', 1)];

  for (const width of [1196, 1226, 1231, 1420]) {
    const boxes = layoutNodes(nodes, { width, height: 112, min: 0 });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const one = boxes[i];
        const other = boxes[j];
        const across = Math.min(one.x + one.width, other.x + other.width) - Math.max(one.x, other.x);
        const down = Math.min(one.y + one.height, other.y + other.height) - Math.max(one.y, other.y);
        assert.ok(across < 0.5 || down < 0.5, `${one.id} overlaps ${other.id} at ${width}px`);
      }
    }
  }
});
