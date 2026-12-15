// Pure tree builder for the homelab view. Build-time only: no astro:content
// import and no DOM access, so node --test can run it. Astro logs a bad
// reference and still exits 0, so this module validates the records itself.

// A device and a connection derive their address segment from their name. A
// group carries its own segment in its record. This module is build-time, so
// the import belongs here and nowhere a client script could reach.
import { segmentOf } from './breadcrumbs.js';

export class HomelabDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HomelabDataError';
  }
}

// The root level shows the groups, so its heading names them.
const ROOT_HEADING = 'Groups';

// A connection is a cable, a slot, a port or a wireless link. The record says
// which, and the page says the same word back.
const WIRE_KIND = 'cable';
const WIRE_KINDS = new Set([WIRE_KIND, 'slot', 'port', 'wireless']);

// A reference() field arrives as a plain id, or as { collection, id } once it
// is resolved. Both shapes must work here.
const refId = (value) => (value && typeof value === 'object' ? value.id : value);

const byOrder = (a, b) => (a.order !== b.order ? a.order - b.order : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// The address of the homelab root, and the label of that step. The root level
// and the homelab project row both read this one address.
const HOMELAB = 'homelab';

// A device and a connection use the fields the root step needs, so one shape
// serves every level.
const ROOT_TRAIL = 'Projects|projects|Homelab|';

const groupTrail = (group) => ROOT_TRAIL + `${HOMELAB}|${group.name}|`;

// A child of a group names its group step, then itself as the current step. An
// empty href marks the current step.
const childTrail = (group, segment, name) => groupTrail(group) + `${HOMELAB}/${segment}|${name}|`;

function index(entries, label) {
  const map = {};
  for (const entry of entries ?? []) {
    if (map[entry.id]) throw new HomelabDataError(`duplicate ${label} id "${entry.id}"`);
    map[entry.id] = entry;
  }
  return map;
}

// The three collections share one id space. A hash names a kind and an id, so
// one id must not be able to name two records.
function checkSharedIds(entries) {
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      throw new HomelabDataError(`id "${entry.id}" is used by more than one homelab record`);
    }
    seen.add(entry.id);
  }
}

function deviceNode(entry) {
  const data = entry.data;
  return {
    id: entry.id,
    name: data.name,
    kind: data.kind,
    role: data.role,
    model: data.model ?? null,
    link: data.link ?? null,
    image: data.image ?? null,
    specs: data.specs ?? [],
    weight: data.weight ?? 1,
    order: data.order ?? 0,
    body: entry.body ?? '',
    group: refId(data.group),
  };
}

function wireNode(entry, devicesById) {
  const data = entry.data;
  const kind = data.kind ?? WIRE_KIND;
  if (!WIRE_KINDS.has(kind)) {
    throw new HomelabDataError(
      `wire "${entry.id}" has kind "${kind}", which is not one of ${[...WIRE_KINDS].join(', ')}`,
    );
  }
  const from = { device: refId(data.from.device), port: data.from.port };
  const to = { device: refId(data.to.device), port: data.to.port };
  const fromNode = devicesById[from.device];
  if (!fromNode) throw new HomelabDataError(`wire "${entry.id}" names no device "${from.device}"`);
  const toNode = devicesById[to.device];
  if (!toNode) throw new HomelabDataError(`wire "${entry.id}" names no device "${to.device}"`);
  return {
    id: entry.id,
    name: data.name,
    kind,
    carries: data.carries,
    order: data.order ?? 0,
    body: entry.body ?? '',
    from,
    to,
    fromNode,
    toNode,
  };
}

const sortNodes = (nodes) => {
  nodes.sort(byOrder);
};

export function buildHomelabTree({ groups = [], devices = [], wires = [] } = {}) {
  const groupEntries = index(groups, 'group');
  const deviceEntries = index(devices, 'device');
  const wireEntries = index(wires, 'wire');
  checkSharedIds([...groups, ...devices, ...wires]);

  const groupsById = {};
  for (const entry of Object.values(groupEntries)) {
    groupsById[entry.id] = {
      id: entry.id,
      name: entry.data.name,
      summary: entry.data.summary,
      order: entry.data.order ?? 0,
      body: entry.body ?? '',
      nodes: [],
    };
  }

  const devicesById = {};
  for (const entry of Object.values(deviceEntries)) devicesById[entry.id] = deviceNode(entry);

  for (const node of Object.values(devicesById)) {
    if (!groupsById[node.group]) throw new HomelabDataError(`device "${node.id}" names no group "${node.group}"`);
  }

  for (const node of Object.values(devicesById)) groupsById[node.group].nodes.push(node);

  const wiresById = {};
  for (const entry of Object.values(wireEntries)) wiresById[entry.id] = wireNode(entry, devicesById);

  // The group owns its segment, so read the record's own literal. A device and
  // a connection derive their segment from their name. Both address segments
  // and both collision checks read these values.
  const segmentOfGroup = (id) => groupEntries[id].data.segment;
  const wireSegments = new Map();
  for (const wire of Object.values(wiresById)) wireSegments.set(wire.id, segmentOf(wire.name));

  const orderedGroups = Object.values(groupsById).sort(byOrder);
  for (const group of orderedGroups) sortNodes(group.nodes);

  // A short address such as `#homelab/SystemComponents/Thing` must read one
  // way. So no two records inside one group may share a segment. The scope is
  // one group at a time. A connection is one record, so it is checked inside
  // each of its two groups, and it is checked against the devices too. The
  // groups claim their own segments in one shared scope, because a group
  // segment is the first segment of every address below it.
  const segmentsByGroup = {};
  const claim = (group, segment, label) => {
    const seats = (segmentsByGroup[group] ??= new Map());
    const holder = seats.get(segment);
    if (holder) {
      throw new HomelabDataError(
        `group "${group}" holds two records with the segment "${segment}": ${holder} and ${label}`,
      );
    }
    seats.set(segment, label);
  };
  // The homelab root holds the groups, so one segment under it reads one way.
  for (const group of orderedGroups) claim(HOMELAB, segmentOfGroup(group.id), `group "${group.id}"`);
  for (const node of Object.values(devicesById)) claim(node.group, segmentOf(node.name), `device "${node.id}"`);
  for (const wire of Object.values(wiresById)) {
    const label = `wire "${wire.id}"`;
    claim(wire.fromNode.group, wireSegments.get(wire.id), label);
    if (wire.toNode.group !== wire.fromNode.group) claim(wire.toNode.group, wireSegments.get(wire.id), label);
  }

  // A connection joins two groups, so it answers to one address per endpoint
  // group, in `from` then `to` order. Two ends in one group give one address.
  const wireAddresses = (wire) => {
    const ids = [wire.fromNode.group, wire.toNode.group].filter((id, i, all) => all.indexOf(id) === i);
    return ids.map((id) => {
      const groupSegment = segmentOfGroup(id);
      return {
        group: groupsById[id],
        groupSegment,
        hash: `${HOMELAB}/${groupSegment}/${wireSegments.get(wire.id)}`,
      };
    });
  };

  const wiresByDevice = {};
  for (const wire of Object.values(wiresById)) {
    (wiresByDevice[wire.from.device] ??= []).push(wire);
    if (wire.to.device !== wire.from.device) (wiresByDevice[wire.to.device] ??= []).push(wire);
  }
  for (const list of Object.values(wiresByDevice)) list.sort(byOrder);

  const levels = [
    {
      kind: 'root',
      id: null,
      heading: ROOT_HEADING,
      node: null,
      nodes: orderedGroups,
      wires: [],
      hashes: [HOMELAB],
      trailFor: { [HOMELAB]: ROOT_TRAIL },
      segment: HOMELAB,
    },
  ];

  for (const group of orderedGroups) {
    const wires = Object.values(wiresById)
      .filter((wire) => wire.fromNode.group === group.id || wire.toNode.group === group.id)
      .sort(byOrder);
    const segment = segmentOfGroup(group.id);
    const hash = `${HOMELAB}/${segment}`;
    levels.push({
      kind: 'group',
      id: group.id,
      heading: group.name,
      node: group,
      nodes: group.nodes,
      wires,
      hashes: [hash],
      trailFor: { [hash]: groupTrail(group) },
      segment,
    });
  }

  const walkDevice = (node) => {
    const group = groupsById[node.group];
    const groupSegment = segmentOfGroup(group.id);
    const segment = segmentOf(node.name);
    const hash = `${HOMELAB}/${groupSegment}/${segment}`;
    levels.push({
      kind: 'device',
      id: node.id,
      heading: node.name,
      node,
      nodes: [node],
      wires: wiresByDevice[node.id] ?? [],
      hashes: [hash],
      trailFor: { [hash]: childTrail(group, groupSegment, node.name) },
      segment,
    });
  };
  for (const group of orderedGroups) for (const node of group.nodes) walkDevice(node);

  for (const wire of Object.values(wiresById).sort(byOrder)) {
    const addresses = wireAddresses(wire);
    levels.push({
      kind: 'wire',
      id: wire.id,
      heading: wire.name,
      node: wire,
      nodes: [wire.fromNode, wire.toNode].filter((node, i, all) => all.indexOf(node) === i),
      wires: [wire],
      hashes: addresses.map((one) => one.hash),
      trailFor: Object.fromEntries(
        addresses.map((one) => [one.hash, childTrail(one.group, one.groupSegment, wire.name)]),
      ),
      segment: wireSegments.get(wire.id),
    });
  }

  return { levels, devicesById, wiresById };
}
