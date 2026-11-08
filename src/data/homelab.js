// Pure tree builder for the homelab view. Build-time only: no astro:content
// import and no DOM access, so node --test can run it. Astro logs a bad
// reference and still exits 0, so this module validates the records itself.

export class HomelabDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HomelabDataError';
  }
}

// The root level shows the groups, so its heading names them.
const ROOT_HEADING = 'Groups';

// A connection is usually a cable, and a card in a dock slot is not one. The
// record says which, and the page says the same word back.
const WIRE_KIND = 'cable';
const WIRE_KINDS = new Set([WIRE_KIND, 'slot']);

// A reference() field arrives as a plain id, or as { collection, id } once it
// is resolved. Both shapes must work here.
const refId = (value) => (value && typeof value === 'object' ? value.id : value);

const byOrder = (a, b) => (a.order !== b.order ? a.order - b.order : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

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
    parent: refId(data.parent) ?? null,
    children: [],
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

// Walk the whole parent chain once. A cycle, a missing parent and a parent in
// another group all raise here rather than dropping the record.
function checkParentChain(node, devicesById) {
  const seen = new Set([node.id]);
  let current = node;
  while (current.parent) {
    const parent = devicesById[current.parent];
    if (!parent) throw new HomelabDataError(`device "${node.id}" names no parent "${current.parent}"`);
    if (seen.has(parent.id)) throw new HomelabDataError(`device "${node.id}" sits in a parent cycle`);
    seen.add(parent.id);
    if (parent.group !== node.group) {
      throw new HomelabDataError(
        `device "${node.id}" sits in group "${node.group}" but its parent sits in group "${parent.group}"`,
      );
    }
    current = parent;
  }
}

const sortNodes = (nodes) => {
  nodes.sort(byOrder);
  for (const node of nodes) sortNodes(node.children);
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
  for (const node of Object.values(devicesById)) checkParentChain(node, devicesById);

  for (const node of Object.values(devicesById)) {
    if (node.parent) devicesById[node.parent].children.push(node);
    else groupsById[node.group].nodes.push(node);
  }

  const orderedGroups = Object.values(groupsById).sort(byOrder);
  for (const group of orderedGroups) sortNodes(group.nodes);

  const wiresById = {};
  for (const entry of Object.values(wireEntries)) wiresById[entry.id] = wireNode(entry, devicesById);

  const wiresByDevice = {};
  for (const wire of Object.values(wiresById)) {
    (wiresByDevice[wire.from.device] ??= []).push(wire);
    if (wire.to.device !== wire.from.device) (wiresByDevice[wire.to.device] ??= []).push(wire);
  }
  for (const list of Object.values(wiresByDevice)) list.sort(byOrder);

  const levels = [
    { kind: 'root', id: null, heading: ROOT_HEADING, node: null, nodes: orderedGroups, wires: [] },
  ];

  for (const group of orderedGroups) {
    const wires = Object.values(wiresById)
      .filter((wire) => wire.fromNode.group === group.id || wire.toNode.group === group.id)
      .sort(byOrder);
    levels.push({ kind: 'group', id: group.id, heading: group.name, node: group, nodes: group.nodes, wires });
  }

  const walkDevice = (node) => {
    levels.push({
      kind: 'device',
      id: node.id,
      heading: node.name,
      node,
      nodes: node.children,
      wires: wiresByDevice[node.id] ?? [],
    });
    for (const child of node.children) walkDevice(child);
  };
  for (const group of orderedGroups) for (const node of group.nodes) walkDevice(node);

  for (const wire of Object.values(wiresById).sort(byOrder)) {
    levels.push({
      kind: 'wire',
      id: wire.id,
      heading: wire.name,
      node: wire,
      nodes: [wire.fromNode, wire.toNode].filter((node, i, all) => all.indexOf(node) === i),
      wires: [wire],
    });
  }

  return { levels, devicesById, wiresById };
}
