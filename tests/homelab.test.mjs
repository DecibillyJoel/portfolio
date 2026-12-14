import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { buildHomelabTree, HomelabDataError } from '../src/data/homelab.js';

// The real records, so a wrong address or a shared segment shows here. Astro
// logs a bad content reference and still exits 0, so this test is the guard.
const CONTENT = fileURLToPath(new URL('../src/content', import.meta.url));

function records(collection) {
  return readdirSync(join(CONTENT, collection))
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const text = readFileSync(join(CONTENT, collection, name), 'utf8');
      const data = parseYaml(text.slice(4, text.indexOf('\n---', 4)));
      return { id: name.slice(0, -3), data, body: '' };
    });
}

function realTree() {
  return buildHomelabTree({
    groups: records('homelab-groups'),
    devices: records('homelab-devices'),
    wires: records('homelab-wires'),
  });
}

const g = (id, order = 10) => ({ id, data: { name: id, segment: id, summary: 's', order }, body: '' });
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
    devices: [d('a'), d('b')],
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

test('every level carries the address and the trail of its record', () => {
  const t = realTree();

  const root = t.levels[0];
  assert.equal(root.kind, 'root');
  assert.deepEqual(root.hashes, ['homelab']);
  assert.equal(root.trailFor.homelab, 'Projects|projects|Homelab|');

  const group = t.levels.find((l) => l.id === 'system-components');
  assert.equal(group.kind, 'group');
  assert.equal(group.segment, 'SystemComponents');
  assert.deepEqual(group.hashes, ['homelab/SystemComponents']);
  assert.equal(group.trailFor['homelab/SystemComponents'], 'Projects|projects|Homelab|homelab|System components|');

  const device = t.levels.find((l) => l.id === 'um890-pro');
  assert.equal(device.kind, 'device');
  assert.equal(device.segment, 'UM890Pro');
  assert.deepEqual(device.hashes, ['homelab/SystemComponents/UM890Pro']);
  assert.equal(
    device.trailFor['homelab/SystemComponents/UM890Pro'],
    'Projects|projects|Homelab|homelab|System components|homelab/SystemComponents|UM890 Pro|',
  );

  const wire = t.levels.find((l) => l.id === 'monitor-to-graphics-card');
  assert.equal(wire.kind, 'wire');
  assert.equal(wire.segment, 'USB-CToDisplayPortCable');
  assert.deepEqual(wire.hashes, [
    'homelab/HumanInterfaceDevices/USB-CToDisplayPortCable',
    'homelab/SystemComponents/USB-CToDisplayPortCable',
  ]);
  // One connection, two addresses, so the group step differs and the level
  // still reads as one page.
  assert.equal(
    wire.trailFor['homelab/HumanInterfaceDevices/USB-CToDisplayPortCable'],
    'Projects|projects|Homelab|homelab|Human interface devices|homelab/HumanInterfaceDevices|USB-C to DisplayPort cable|',
  );
  assert.equal(
    wire.trailFor['homelab/SystemComponents/USB-CToDisplayPortCable'],
    'Projects|projects|Homelab|homelab|System components|homelab/SystemComponents|USB-C to DisplayPort cable|',
  );
  assert.notEqual(wire.trailFor[wire.hashes[0]], wire.trailFor[wire.hashes[1]]);
});

test('every level declares one trail for each of its addresses', () => {
  const t = realTree();
  for (const level of t.levels) {
    assert.ok(Array.isArray(level.hashes) && level.hashes.length > 0, `${level.kind} needs addresses`);
    // The router resolves an address by its segments, so every level's segment
    // must match the pattern. A bad segment fails at click time otherwise.
    assert.match(
      level.segment,
      /^[A-Za-z0-9][A-Za-z0-9-]*$/,
      `${level.kind} ${level.id} segment ${level.segment}`,
    );
    assert.deepEqual(
      Object.keys(level.trailFor).sort(),
      [...level.hashes].sort(),
      `${level.kind} ${level.id} declares one trail per address`,
    );
  }
  // A connection that joins two groups answers to two addresses, and one that
  // joins one group answers to one.
  const twoGroup = t.levels.find((l) => l.id === 'monitor-to-graphics-card');
  assert.equal(twoGroup.hashes.length, 2);
  const oneGroup = t.levels.find(
    (l) => l.kind === 'wire' && t.wiresById[l.id].fromNode.group === t.wiresById[l.id].toNode.group,
  );
  assert.equal(oneGroup.hashes.length, 1);
});

test('a connection and a device that share a segment in one group raise', () => {
  // Both records read as one address under their group, so the address would
  // have two meanings.
  throws(
    () =>
      buildHomelabTree({
        groups: [g('g1')],
        devices: [d('same'), d('b')],
        wires: [w('Same', 'same', 'b')],
      }),
    /segment/,
  );
});

test('two devices that share a segment in one group raise', () => {
  // The ids differ in case, so the derived segment is one for both.
  throws(() => buildHomelabTree({ groups: [g('g1')], devices: [d('Dup'), d('dup')], wires: [] }), /segment/);
});

test('two connections that share a segment in one group raise', () => {
  throws(
    () => buildHomelabTree({ groups: [g('g1')], devices: [d('a'), d('b')], wires: [w('Dup', 'a', 'b'), w('dup', 'a', 'b')] }),
    /segment/,
  );
});

test('a group addresses itself by its own record segment', () => {
  // The record owns the literal, so a segment that drifts from the name still
  // decides the address.
  const group = g('g1');
  group.data.name = 'Human interface devices';
  group.data.segment = 'HumanInterfaceDevices';
  const t = buildHomelabTree({ groups: [group], devices: [], wires: [] });
  const level = t.levels.find((l) => l.kind === 'group');
  assert.equal(level.segment, 'HumanInterfaceDevices');
  assert.deepEqual(level.hashes, ['homelab/HumanInterfaceDevices']);
  assert.equal(
    level.trailFor['homelab/HumanInterfaceDevices'],
    'Projects|projects|Homelab|homelab|Human interface devices|',
  );
});

test('two groups that share a segment raise', () => {
  // A group segment is the first segment of an address, so two groups with one
  // segment give one address two meanings. A connection between them would
  // declare two addresses that collapse to one trail key.
  const one = g('g1');
  const two = g('g2', 20);
  two.data.segment = 'g1';
  throws(() => buildHomelabTree({ groups: [one, two], devices: [], wires: [] }), /segment/);
});

test('one segment in two groups is not a collision', () => {
  const t = buildHomelabTree({
    groups: [g('g1'), g('g2', 20)],
    devices: [d('Dup', { group: 'g1' }), d('dup', { group: 'g2' })],
    wires: [w('Cable', 'Dup', 'dup')],
  });
  assert.deepEqual(
    t.levels.filter((l) => l.kind === 'device').map((l) => l.hashes),
    [['homelab/g1/Dup'], ['homelab/g2/Dup']],
  );
  // A connection between the two groups answers to one address per group.
  assert.deepEqual(t.levels.find((l) => l.kind === 'wire').hashes, [
    'homelab/g1/Cable',
    'homelab/g2/Cable',
  ]);
});

test('a connection inside one group answers to one address', () => {
  const t = buildHomelabTree({
    groups: [g('g1')],
    devices: [d('a'), d('b')],
    wires: [w('Cable', 'a', 'b')],
  });
  const wire = t.levels.find((l) => l.kind === 'wire');
  assert.deepEqual(wire.hashes, ['homelab/g1/Cable']);
  assert.equal(wire.trailFor['homelab/g1/Cable'], 'Projects|projects|Homelab|homelab|g1|homelab/g1|Cable|');
});
