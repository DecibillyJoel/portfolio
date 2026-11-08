// The homelab figure lays out a level in three bands: a tile per node across the
// top, a box per connection under it, and the corridors that carry the lines
// belong to Task 2. This module is pure arithmetic with no DOM and no imports,
// so the drawing is testable without a browser. Every edge it returns is meant to
// be applied as a whole pixel of left, top, width or height.

export const LAYOUT = Object.freeze({
  pageInset: 16,
  gap: 16,
  floorWidth: 132,
  step: 46,
  bus: 4,
  channel: 7,
  clear: 12,
  minWidth: 96,
  minHalf: 140,
  gutter: 16,
  top: 12,
  tileHeight: 56,
  lineHeight: 16,
  padTop: 9,
  laneGap: 14,
  runGap: 16,
  corridorGap: 14,
  tapLift: 12,
  stub: 5,
  side: 6,
  edge: 4,
  arrowIn: 8,
  arrowOut: 10,
  charWidth: 8.4,
  charName: 9.6,
});

// Greedy wrap. A token is never broken, and a lone middot glues to the word
// before it, so a line never starts with the separator. An empty string still
// gives one empty line, so an element always has a line to show.
function wrap(text, chars) {
  const lines = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word === '\u00b7' && current) {
      current = `${current} ${word}`;
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= chars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

const sum = (values) => values.reduce((total, value) => total + value, 0);

// How many exit channels a column keeps on each side: one per box that drops
// there, and a place for half of the boxes when the column is wide enough to
// split in two. The box count is odd, so the left half rounds up.
function chanCounts(id, boxCount, departLeft, departRight) {
  return [
    Math.max(departLeft.get(id) || 0, Math.ceil((boxCount.get(id) || 0) / 2)),
    Math.max(departRight.get(id) || 0, Math.floor((boxCount.get(id) || 0) / 2)),
  ];
}

// The weight decides the base width, the leftover is shared in proportion, and a
// column is then never narrower than its own channels and one label need. The
// room for that comes off the columns that have slack.
function columnWidths(nodes, need, width) {
  const free = width - 2 * LAYOUT.pageInset - LAYOUT.gap * (nodes.length - 1);
  const base = nodes.map(
    (node) => LAYOUT.floorWidth + (node.weight - 1) * LAYOUT.step,
  );
  const total = sum(base);
  const weightTotal = sum(nodes.map((node) => node.weight));
  let out = total <= free
    ? base.map(
      (one, i) => one + ((free - total) * nodes[i].weight) / weightTotal,
    )
    : base.map((one) => (one * free) / total);

  const min = nodes.map((node) => need.get(node.id) || 0);
  out = out.map((one, i) => Math.max(Math.round(one), Math.round(min[i])));
  const over = sum(out) - free;
  if (over > 0) {
    const slack = sum(out.map((one, i) => Math.max(0, one - min[i])));
    if (slack > 0) {
      const k = Math.min(1, over / slack);
      out = out.map((one, i) => one - k * Math.max(0, one - min[i]));
    }
  }
  return out;
}

// Every column keeps its own entry bus, one channel per line, and clear space
// before the boxes. A column wide enough splits into two halves around a gutter,
// and the two halves each hold one name.
function columns(nodes, boxCount, departLeft, departRight, arrivalLeft, arrivalRight, width) {
  const need = new Map();
  for (const node of nodes) {
    const [depL, depR] = chanCounts(node.id, boxCount, departLeft, departRight);
    const a = depL + (arrivalLeft.get(node.id) || 0);
    const b = depR + (arrivalRight.get(node.id) || 0);
    need.set(node.id, LAYOUT.bus + LAYOUT.channel * a + LAYOUT.clear
      + LAYOUT.bus + LAYOUT.channel * b + LAYOUT.clear + LAYOUT.minWidth);
  }

  const sizes = columnWidths(nodes, need, width);
  const cols = new Map();
  let x = LAYOUT.pageInset;
  nodes.forEach((node, i) => {
    const id = node.id;
    const s = Math.round(sizes[i]);
    const x0 = Math.round(x);
    const [depL, depR] = chanCounts(id, boxCount, departLeft, departRight);
    const a = depL + (arrivalLeft.get(id) || 0);
    const b = depR + (arrivalRight.get(id) || 0);
    const ls = LAYOUT.bus + LAYOUT.channel * a + LAYOUT.clear;
    const rs = LAYOUT.bus + LAYOUT.channel * b + LAYOUT.clear;
    const il = x0 + ls;
    const ir = x0 + s - rs;
    const mid = Math.round(x0 + s / 2);
    const split = (mid - LAYOUT.gutter / 2 - il) >= LAYOUT.minHalf
      && (ir - (mid + LAYOUT.gutter / 2)) >= LAYOUT.minHalf;
    cols.set(id, {
      x: x0,
      width: s,
      depLeft: depL,
      depRight: depR,
      ls,
      rs,
      il,
      ir,
      mid,
      split,
      hl0: il,
      hl1: mid - LAYOUT.gutter / 2,
      hr0: mid + LAYOUT.gutter / 2,
      hr1: ir,
      busLeft: x0 + LAYOUT.bus,
      busMid: mid,
      channelsLeft: Array.from({ length: a }, (_, n) => x0 + LAYOUT.bus + LAYOUT.channel * (n + 1)),
      channelsRight: Array.from({ length: b }, (_, n) => x0 + s - LAYOUT.bus - LAYOUT.channel * (n + 1)),
    });
    x = x0 + s + LAYOUT.gap;
  });
  return cols;
}

export function layoutLevel(level, frame) {
  const width = frame.width;
  const tileFloor = frame.tileFloor === undefined
    ? LAYOUT.top + LAYOUT.tileHeight
    : frame.tileFloor;
  const nodes = level.nodes;
  const order = nodes.map((node) => node.id);
  const index = new Map(order.map((id, i) => [id, i]));

  // The box belongs to the end of the wire that is a column on this level. A
  // wire that leaves and comes back has two, so the leaving end wins.
  const jobs = [];
  for (const record of level.wires) {
    const owner = index.has(record.from)
      ? record.from
      : (index.has(record.to) ? record.to : null);
    if (owner === null) continue;
    const peer = record.from === owner ? record.to : record.from;
    const onPeer = index.has(peer);
    // Task 2 adds the group lean. Until then a peer elsewhere is guessed from
    // the owner's column, which is all an off-level wire needs to leave a side.
    const left = onPeer
      ? index.get(peer) < index.get(owner)
      : index.get(owner) < (order.length - 1) / 2;
    jobs.push({
      id: record.id,
      name: record.name,
      kind: record.kind,
      owner,
      peer,
      peerName: record.from === owner ? record.toName : record.fromName,
      onPeer,
      left,
    });
  }

  const boxCount = new Map();
  const departLeft = new Map();
  const departRight = new Map();
  const bump = (map, id) => map.set(id, (map.get(id) || 0) + 1);
  for (const job of jobs) {
    bump(boxCount, job.owner);
    bump(job.left ? departLeft : departRight, job.owner);
  }
  // Task 1 has no arrival data: a line into a peer is Task 2. The columns carry
  // the departures only.
  const cols = columns(nodes, boxCount, departLeft, departRight, new Map(), new Map(), width);

  // In a split column the boxes alternate between the two halves, so two share a
  // lane and the right half hangs half a lane lower. In a plain column they
  // stack, and each line leaves by the side it travels toward.
  const perOwner = new Map();
  const perDirection = new Map();
  for (const job of jobs) {
    const c = cols.get(job.owner);
    const i = perOwner.get(job.owner) || 0;
    perOwner.set(job.owner, i + 1);
    let lo;
    let hi;
    if (c.split) {
      job.half = i % 2 === 0 ? 'l' : 'r';
      job.lane = Math.floor(i / 2);
      job.dy = job.half === 'r' ? 0.5 : 0;
      job.chan = (job.half === 'l' ? c.channelsLeft : c.channelsRight)[Math.floor(i / 2)];
      lo = job.half === 'l' ? c.hl0 : c.hr0;
      hi = job.half === 'l' ? c.hl1 : c.hr1;
    } else {
      const key = `${job.owner}\0${job.left ? 'left' : 'right'}`;
      perDirection.set(key, (perDirection.get(key) || 0) + 1);
      job.half = 'full';
      job.lane = i;
      job.dy = 0;
      job.chan = (job.left ? c.channelsLeft : c.channelsRight)[perDirection.get(key) - 1];
      lo = c.il;
      hi = c.ir;
    }
    job.bus = job.half === 'r' ? c.busMid : c.busLeft;
    job.x0 = lo;
    job.x1 = hi;
    job.width = hi - lo;
  }

  // A box label reads the kind alone when its peer is a column on this level,
  // and the kind with the peer's name when the peer is somewhere else.
  for (const job of jobs) {
    const chars = Math.max(8, Math.floor((job.width - 16) / LAYOUT.charWidth));
    const tail = job.onPeer ? job.kind : `${job.kind} \u00b7 ${job.peerName}`;
    const tailLines = tail.length <= chars
      ? [tail]
      : [...wrap(job.kind, chars), ...wrap(job.peerName, chars)];
    job.lines = [...wrap(job.name, chars), ...tailLines];
  }

  // A level with no connection keeps the room of one box band, so the answer
  // never changes shape and Task 2 can grow the corridors into it.
  const lines = jobs.length ? Math.max(...jobs.map((job) => job.lines.length)) : 1;
  const boxHeight = LAYOUT.padTop + LAYOUT.lineHeight * lines + LAYOUT.padTop - 3;
  const pitch = boxHeight + LAYOUT.laneGap;
  const y0 = tileFloor + 10 + boxHeight / 2;
  for (const job of jobs) job.y = y0 + pitch * job.lane + pitch * job.dy;
  // A box is drawn on whole pixels, so its top is set here and every line that
  // leaves it takes that same edge.
  for (const job of jobs) {
    job.top = Math.round(job.y - boxHeight / 2);
    job.y = job.top + boxHeight / 2;
  }
  const band = jobs.length
    ? Math.max(...jobs.map((job) => job.top + boxHeight))
    : Math.round(y0 - boxHeight / 2) + boxHeight;
  const height = band + LAYOUT.runGap + 36;

  const tiles = nodes.map((node) => {
    const c = cols.get(node.id);
    const chars = Math.max(6, Math.floor((c.width - 16) / LAYOUT.charName));
    return {
      id: node.id,
      x: c.x,
      y: LAYOUT.top,
      width: c.width,
      height: tileFloor - LAYOUT.top,
      lines: wrap(node.name, chars),
    };
  });

  const boxes = jobs.map((job) => ({
    id: job.id,
    x: job.x0,
    y: job.y,
    width: job.width,
    height: boxHeight,
    lines: job.lines,
  }));

  return { height, tileFloor, tiles, boxes, parts: [], arrows: [] };
}
