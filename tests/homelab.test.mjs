import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHomelabTree, HomelabDataError } from '../src/data/homelab.js';

const g = (id, order = 10) => ({ id, data: { name: id, summary: 's', order }, body: '' });
const d = (id, extra = {}) => ({
  id,
  data: { name: id, group: 'g1', kind: 'k', role: 'r', specs: [], weight: 1, order: 10, ...extra },
  body: '',
});
const w = (id, from, to, order = 10) => ({
  id,
  data: { name: id, from: { device: from, port: 'p' }, to: { device: to, port: 'q' }, carries: 'c', order },
  body: '',
});

const throws = (fn, pattern) =>
  assert.throws(fn, (e) => e instanceof HomelabDataError && pattern.test(e.message));

test('the root level holds the groups in order', () => {
  const t = buildHomelabTree({ groups: [g('g2', 20), g('g1', 10)], devices: [], wires: [] });
  assert.equal(t.levels[0].kind, 'root');
  assert.equal(t.levels[0].id, null);
  assert.deepEqual(
    t.levels[0].nodes.map((n) => n.id),
    ['g1', 'g2'],
  );
});

test('a sub-device nests under its parent and leaves its group level', () => {
  const t = buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b', { parent: 'a' })], wires: [] });
  const group = t.levels.find((l) => l.kind === 'group');
  assert.deepEqual(
    group.nodes.map((n) => n.id),
    ['a'],
  );
  assert.deepEqual(
    group.nodes[0].children.map((n) => n.id),
    ['b'],
  );
});

test('the child order comes from order, not from the file order', () => {
  const t = buildHomelabTree({
    groups: [g('g1')],
    devices: [d('a'), d('b', { parent: 'a', order: 20 }), d('c', { parent: 'a', order: 5 })],
    wires: [],
  });
  const a = t.devicesById.a;
  assert.deepEqual(
    a.children.map((n) => n.id),
    ['c', 'b'],
  );
});

test('a device level lists every wire that touches it, in order', () => {
  const t = buildHomelabTree({
    groups: [g('g1')],
    devices: [d('a'), d('b')],
    wires: [w('w1', 'a', 'b', 20), w('w2', 'b', 'a', 10)],
  });
  const level = t.levels.find((l) => l.kind === 'device' && l.id === 'a');
  assert.deepEqual(
    level.wires.map((n) => n.id),
    ['w2', 'w1'],
  );
});

test('the levels run root, groups, devices, wires', () => {
  const t = buildHomelabTree({
    groups: [g('g1'), g('g2', 20)],
    devices: [d('a'), d('b', { parent: 'a' })],
    wires: [w('w1', 'a', 'b')],
  });
  assert.deepEqual(
    t.levels.map((l) => `${l.kind}:${l.id}`),
    ['root:null', 'group:g1', 'group:g2', 'device:a', 'device:b', 'wire:w1'],
  );
  assert.deepEqual(t.levels[0].wires, []);
});

test('a wire level holds both endpoints as nodes', () => {
  const t = buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b')], wires: [w('w1', 'a', 'b')] });
  const level = t.levels.find((l) => l.kind === 'wire');
  assert.deepEqual(
    level.nodes.map((n) => n.id),
    ['a', 'b'],
  );
  assert.equal(level.node.fromNode.id, 'a');
  assert.equal(level.node.toNode.id, 'b');
});

test('a wire raises on an endpoint that names no device', () => {
  throws(
    () => buildHomelabTree({ groups: [g('g1')], devices: [d('a')], wires: [w('w1', 'a', 'nope')] }),
    /nope/,
  );
});

test('a device that names no group raises', () => {
  throws(() => buildHomelabTree({ groups: [g('g1')], devices: [d('a', { group: 'gone' })], wires: [] }), /gone/);
});

test('a duplicate device id raises', () => {
  throws(() => buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('a')], wires: [] }), /a/);
});

test('a parent cycle raises', () => {
  throws(
    () => buildHomelabTree({ groups: [g('g1')], devices: [d('a', { parent: 'b' }), d('b', { parent: 'a' })], wires: [] }),
    /cycle/,
  );
});

test('a device that names itself as its parent raises', () => {
  throws(() => buildHomelabTree({ groups: [g('g1')], devices: [d('a', { parent: 'a' })], wires: [] }), /cycle/);
});

test('a parent in another group raises', () => {
  throws(
    () =>
      buildHomelabTree({
        groups: [g('g1'), g('g2', 20)],
        devices: [d('a', { group: 'g1' }), d('b', { group: 'g2', parent: 'a' })],
        wires: [],
      }),
    /group/,
  );
});

test('an id shared by two records raises', () => {
  // The three collections are indexed apart, so only a shared check catches a
  // group and a device that claim the same id.
  throws(() => buildHomelabTree({ groups: [g('g1')], devices: [d('g1')], wires: [] }), /more than one/);
});

test('a connection with no kind is a cable', () => {
  const t = buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b')], wires: [w('w1', 'a', 'b')] });
  assert.equal(t.wiresById.w1.kind, 'cable');
});

test('a connection keeps the kind its record names', () => {
  const [wire] = [w('w1', 'a', 'b')];
  wire.data.kind = 'slot';
  const t = buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b')], wires: [wire] });
  assert.equal(t.wiresById.w1.kind, 'slot');
});

test('a connection kind that is neither a cable nor a slot raises', () => {
  const wire = w('w1', 'a', 'b');
  wire.data.kind = 'wireless';
  throws(
    () => buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b')], wires: [wire] }),
    /wireless/,
  );
});
