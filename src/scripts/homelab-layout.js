// The homelab figure lays out a level in three bands: a tile per node across the
// top, a box per connection under it, and the thin corridors that carry the runs
// below them. This module is pure arithmetic with no DOM and no imports, so the
// drawing is testable without a browser. Every edge it returns is meant to be
// applied as a whole pixel of left, top, width or height.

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
  // The gutter between the two halves of a split column. It holds the right
  // half's bus and the entry tap that leaves it, plus the arrow that ends the
  // tap. Each side of the gutter gives `arrowIn` to the arrow and the rest to
  // the tap, so the left half's 11 px of tap is the target. That makes each side
  // `arrowIn + clear - 1` = 19 px, and the gutter twice that. It is even, so
  // `mid ± gutter / 2` stays on whole pixels.
  gutter: 38,
  top: 12,
  tileHeight: 56,
  lineHeight: 16,
  padTop: 9,
  laneGap: 14,
  // The drop from the tile floor to the top of the first box band. A lone box
  // enters straight down through this gap, so it has to be tall enough to read
  // as a line above the arrowhead rather than as a stub.
  entryDrop: 22,
  runGap: 16,
  corridorGap: 14,
  tapLift: 12,
  stub: 5,
  side: 6,
  edge: 4,
  arrowIn: 8,
  arrowOut: 10,
  arrowHalf: 4,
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
  out = out.map((one, i) => Math.max(roundPixel(one), roundPixel(min[i])));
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
    const s = roundPixel(sizes[i]);
    const x0 = roundPixel(x);
    const [depL, depR] = chanCounts(id, boxCount, departLeft, departRight);
    const a = depL + (arrivalLeft.get(id) || 0);
    const b = depR + (arrivalRight.get(id) || 0);
    const ls = LAYOUT.bus + LAYOUT.channel * a + LAYOUT.clear;
    const rs = LAYOUT.bus + LAYOUT.channel * b + LAYOUT.clear;
    // A column that holds one box has nothing to share a lane with, so it never
    // splits, and its box is centred under its tile. Both sides reserve the
    // larger of the two gaps, which puts the box centre on the tile centre
    // instead of a few pixels to one side.
    const lone = (boxCount.get(id) || 0) === 1;
    const pad = lone ? Math.max(ls, rs) : 0;
    const il = x0 + (lone ? pad : ls);
    const ir = x0 + s - (lone ? pad : rs);
    const mid = roundPixel(x0 + s / 2);
    const split = !lone
      && (mid - LAYOUT.gutter / 2 - il) >= LAYOUT.minHalf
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
      lone,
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

// Two x-ranges overlap when they share more than one point, so two runs that
// only touch at an end may share a corridor.
function spansOverlap(a, b) {
  return Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1e-6;
}

// A box top is a whole pixel. The right half of a split column hangs half a
// lane lower, so a top can land on an exact half. The reference geometry was
// measured with python's round(), which breaks that tie toward the even pixel,
// so this does the same. Math.round() would break it upward and move one
// measured level by one pixel.
function roundPixel(value) {
  const floor = Math.floor(value);
  const rest = value - floor;
  if (rest < 0.5) return floor;
  if (rest > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

// The drawn verticals merge by their x and their part, so the ports of one
// column and the arrivals on its channels are one drawn line each. A gap keeps
// them apart. The horizontals are returned as they are.
function mergeVerticals(parts) {
  const across = parts.filter((part) => part.x1 !== part.x2);
  const groups = new Map();
  for (const part of parts) {
    if (part.x1 !== part.x2) continue;
    const key = `${part.x1}\0${part.part}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  const along = [];
  for (const group of groups.values()) {
    group.sort((a, b) => Math.min(a.y1, a.y2) - Math.min(b.y1, b.y2));
    let current = { ...group[0] };
    for (const part of group.slice(1)) {
      const low = Math.min(part.y1, part.y2);
      if (low <= Math.max(current.y1, current.y2) + 0.5) {
        current.y2 = Math.max(current.y1, current.y2, Math.max(part.y1, part.y2));
      } else {
        along.push(current);
        current = { ...part };
      }
    }
    along.push(current);
  }
  return [...across, ...along];
}

// How many times one wire's line crosses another. Only the drawn wire lines
// count, and only a crossing in the interior of both is a crossing, so two lines
// that meet at an end are not one.
function countCrossings(segments) {
  const lines = segments.filter((part) => part.part === 'wire');
  const down = lines.filter((part) => part.x1 === part.x2 && part.y1 !== part.y2);
  const across = lines.filter((part) => part.y1 === part.y2 && part.x1 !== part.x2);
  let total = 0;
  for (const a of down) {
    const low = Math.min(a.y1, a.y2);
    const high = Math.max(a.y1, a.y2);
    for (const b of across) {
      const from = Math.min(b.x1, b.x2);
      const to = Math.max(b.x1, b.x2);
      if (a.x1 > from + 0.5 && a.x1 < to - 0.5 && b.y1 > low + 0.5 && b.y1 < high - 0.5) total += 1;
    }
  }
  return total;
}

// Which way a column's wires travel on average. A wire that leaves to the left
// pulls its column left, so runs that exit leftwards stand near the left of the
// level and cross fewer columns on their way out. An off-level peer sits by its
// group order, which does not move, so the score is stable enough to sort on.
function travelScore(nodes, wires) {
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const score = new Map(nodes.map((node) => [node.id, 0]));
  const seen = new Map(nodes.map((node) => [node.id, 0]));
  for (const record of wires) {
    const owner = index.has(record.from)
      ? record.from
      : (index.has(record.to) ? record.to : null);
    if (owner === null) continue;
    const peer = record.from === owner ? record.to : record.from;
    let side;
    if (index.has(peer)) {
      side = index.get(peer) < index.get(owner) ? -1 : 1;
    } else {
      const peerGroup = record.from === owner ? record.toGroup : record.fromGroup;
      const ownerGroup = record.from === owner ? record.fromGroup : record.toGroup;
      side = peerGroup != null && ownerGroup != null ? (peerGroup < ownerGroup ? -1 : 1) : 0;
    }
    score.set(owner, score.get(owner) + side);
    seen.set(owner, seen.get(owner) + 1);
  }
  return nodes.map((node) => ({
    node,
    value: seen.get(node.id) ? score.get(node.id) / seen.get(node.id) : 0,
  }));
}

// The orders worth trying. The authored order is the record order, which the
// owner chose, so it stays the default and only loses when another order really
// crosses less.
function candidateOrders(level) {
  const nodes = level.nodes;
  if (nodes.length < 2) return [nodes];
  const scored = travelScore(nodes, level.wires);
  const byTravel = [...scored].sort((a, b) => a.value - b.value).map((one) => one.node);
  return [nodes, byTravel, [...byTravel].reverse()];
}

// Try one order and keep it only when it beats the best so far. Fewer crossings
// wins, then the shorter figure, then the order already held.
function better(best, nodes, level, frame) {
  const out = layoutOrdered({ ...level, nodes }, frame);
  const cross = countCrossings(out.segments);
  if (best === null
    || cross < best.cross
    || (cross === best.cross && out.height < best.out.height)) {
    return { nodes, out, cross };
  }
  return best;
}

export function layoutLevel(level, frame) {
  let best = null;
  for (const nodes of candidateOrders(level)) best = better(best, nodes, level, frame);

  // A short local search. One swap of two neighbours is cheap, and the crossing
  // count is the number the reader sees, so take every swap that lowers it and
  // stop as soon as a whole round gains nothing.
  for (let round = 0; round < 3; round += 1) {
    let gained = false;
    for (let i = 0; i < best.nodes.length - 1; i += 1) {
      const swapped = [...best.nodes];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      const next = better(best, swapped, level, frame);
      if (next !== best) {
        best = next;
        gained = true;
      }
    }
    if (!gained) break;
  }
  return best.out;
}

function layoutOrdered(level, frame) {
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
    // The lean rule. A peer on the level sits left when its column is lower. A
    // peer in another group sits left when its group order on the root level is
    // lower, so the arrow points the way the tour goes next. An unknown group
    // order falls back to the side of the owner's own column.
    let left;
    if (onPeer) {
      left = index.get(peer) < index.get(owner);
    } else {
      const peerGroup = record.from === owner ? record.toGroup : record.fromGroup;
      const ownerGroup = record.from === owner ? record.fromGroup : record.toGroup;
      left = peerGroup != null && ownerGroup != null && peerGroup !== ownerGroup
        ? peerGroup < ownerGroup
        : index.get(owner) < (order.length - 1) / 2;
    }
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
  const arrivalLeft = new Map();
  const arrivalRight = new Map();
  const bump = (map, id) => map.set(id, (map.get(id) || 0) + 1);
  for (const job of jobs) {
    bump(boxCount, job.owner);
    bump(job.left ? departLeft : departRight, job.owner);
  }
  // A line that arrives at a peer on this level costs a channel of its own, on
  // the side it comes from, so an arrival never lands on the port line.
  for (const job of jobs) {
    if (job.onPeer) bump(job.left ? arrivalLeft : arrivalRight, job.peer);
  }
  const cols = columns(nodes, boxCount, departLeft, departRight, arrivalLeft, arrivalRight, width);

  // In a split column the boxes alternate between the two halves, so two share a
  // lane and the right half hangs half a lane lower. In a plain column they
  // stack, and each line leaves by the side it travels toward.
  const perOwner = new Map();
  const perDirection = new Map();
  // Each half of a split column counts its own lanes. A box takes the half it
  // travels toward, so the two halves fill from different directions and one
  // shared counter would collide two boxes on one lane.
  const perHalf = new Map();
  for (const job of jobs) {
    const c = cols.get(job.owner);
    const i = perOwner.get(job.owner) || 0;
    perOwner.set(job.owner, i + 1);
    let lo;
    let hi;
    if (c.split) {
      // The half follows the direction, never the position in the list. A box
      // that travelled left from the right half would cross its own column to
      // reach the near side.
      job.half = job.left ? 'l' : 'r';
      const key = `${job.owner}\0${job.half}`;
      perHalf.set(key, (perHalf.get(key) || 0) + 1);
      job.lane = perHalf.get(key) - 1;
      job.dy = job.half === 'r' ? 0.5 : 0;
      job.chan = (job.half === 'l' ? c.channelsLeft : c.channelsRight)[job.lane];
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
    job.x0 = lo;
    job.x1 = hi;
    job.width = hi - lo;
    // A lone box enters from the top centre, straight down from its tile. Any
    // other box enters at its left edge, from the side.
    job.centre = c.lone;
    job.bus = job.centre
      ? roundPixel((lo + hi) / 2)
      : (job.half === 'r' ? c.busMid : c.busLeft);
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
  // never changes shape. The corridor packing below starts under that band.
  const lines = jobs.length ? Math.max(...jobs.map((job) => job.lines.length)) : 1;
  const boxHeight = LAYOUT.padTop + LAYOUT.lineHeight * lines + LAYOUT.padTop - 3;
  const pitch = boxHeight + LAYOUT.laneGap;
  const y0 = tileFloor + LAYOUT.entryDrop + boxHeight / 2;
  // A box is drawn on whole pixels, so its top is set here and every line that
  // leaves it takes that same edge. The lane centre stays inside the module.
  for (const job of jobs) {
    job.top = roundPixel(y0 + pitch * job.lane + pitch * job.dy - boxHeight / 2);
  }
  const band = jobs.length
    ? Math.max(...jobs.map((job) => job.top + boxHeight))
    : roundPixel(y0 - boxHeight / 2) + boxHeight;
  const run0 = band + LAYOUT.runGap;

  // The far end of a run is a channel in the peer's column when the peer is on
  // this level, and the nearer page edge when it is not.
  const arrivals = new Map();
  for (const job of jobs) {
    if (job.onPeer) {
      const peer = cols.get(job.peer);
      const key = `${job.peer}\0${job.left}`;
      const seen = (arrivals.get(key) || 0) + 1;
      arrivals.set(key, seen);
      const base = job.left ? peer.depLeft : peer.depRight;
      job.target = (job.left ? peer.channelsLeft : peer.channelsRight)[base + seen - 1];
    } else {
      job.target = job.left ? LAYOUT.edge : width - LAYOUT.edge;
    }
    job.span = [Math.min(job.chan, job.target), Math.max(job.chan, job.target)];
  }

  // The corridor packing. Each run takes the smallest corridor whose spans do
  // not overlap its own, so two runs that do not overlap in x share one thin
  // band. The order of placement changes how many runs a vertical drop has to
  // pass through, so try the cheap orders and keep the best one: fewest
  // corridors first, because a corridor costs height, and then fewest crossings.
  const width_ = (job) => job.span[1] - job.span[0];
  const packIn = (order) => {
    const occupied = [];
    const corridorOf = new Map();
    for (const job of order) {
      let corridor = 0;
      while ((occupied[corridor] || []).some((span) => spansOverlap(job.span, span))) corridor += 1;
      (occupied[corridor] || (occupied[corridor] = [])).push(job.span);
      corridorOf.set(job.id, corridor);
    }
    return { count: occupied.length, occupied, corridorOf };
  };
  // A run crosses one below it when its own vertical drop, or its arrival riser,
  // passes through that run's span.
  const crossingsOf = ({ occupied, corridorOf }) => {
    const inside = (span, x) => x > span[0] + 0.5 && x < span[1] - 0.5;
    let total = 0;
    for (const job of jobs) {
      for (let c = 0; c < corridorOf.get(job.id); c += 1) {
        for (const span of occupied[c] || []) {
          if (inside(span, job.chan)) total += 1;
          if (job.onPeer && inside(span, job.target)) total += 1;
        }
      }
    }
    return total;
  };
  const orders = [
    [...jobs].sort((a, b) => width_(b) - width_(a)),
    [...jobs].sort((a, b) => width_(a) - width_(b)),
    [...jobs].sort((a, b) => a.chan - b.chan),
    [...jobs].sort((a, b) => b.chan - a.chan),
  ];
  let best = null;
  for (const order of orders) {
    const packed = packIn(order);
    const crossings = crossingsOf(packed);
    const better = best === null
      || packed.count < best.count
      || (packed.count === best.count && crossings < best.crossings);
    if (better) best = { count: packed.count, corridorOf: packed.corridorOf, crossings };
  }
  for (const job of jobs) job.runY = run0 + best.corridorOf.get(job.id) * LAYOUT.corridorGap;
  const corridors = best.count;
  const height = (corridors ? run0 + (corridors - 1) * LAYOUT.corridorGap : run0) + 36;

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
    y: job.top,
    width: job.width,
    height: boxHeight,
    lines: job.lines,
  }));

  // Every drawn segment of the level before the verticals merge: the entry tap,
  // the exit stub, jog, drop and run, the arrival riser when the peer is on the
  // level, and the one port line per box.
  const drawn = [];
  for (const job of jobs) {
    const top = job.top;
    const tapEnd = job.x0 - LAYOUT.arrowIn;
    // A lone box takes its entry from above, so it draws no side tap. The port
    // line itself carries the connection down to the box.
    if (!job.centre && tapEnd - job.bus > 0.5) {
      drawn.push({
        wire: job.id, part: 'tap', x1: job.bus, y1: top + LAYOUT.tapLift, x2: tapEnd, y2: top + LAYOUT.tapLift,
      });
    }
    const ex = job.left ? job.x0 + LAYOUT.side : job.x1 - LAYOUT.side;
    drawn.push({ wire: job.id, part: 'wire', x1: ex, y1: top + boxHeight, x2: ex, y2: top + boxHeight + LAYOUT.stub });
    drawn.push({ wire: job.id, part: 'wire', x1: ex, y1: top + boxHeight + LAYOUT.stub, x2: job.chan, y2: top + boxHeight + LAYOUT.stub });
    drawn.push({ wire: job.id, part: 'wire', x1: job.chan, y1: top + boxHeight + LAYOUT.stub, x2: job.chan, y2: job.runY });
    drawn.push({ wire: job.id, part: 'wire', x1: job.chan, y1: job.runY, x2: job.target, y2: job.runY });
    if (job.onPeer) {
      drawn.push({ wire: job.id, part: 'wire', x1: job.target, y1: tileFloor + LAYOUT.arrowOut, x2: job.target, y2: job.runY });
    }
  }
  for (const job of jobs) {
    drawn.push({
      wire: job.id,
      part: 'port',
      x1: job.bus,
      y1: tileFloor,
      x2: job.bus,
      y2: job.centre ? job.top : job.top + LAYOUT.tapLift,
    });
  }

  // A box that sits alone in its column takes its entry straight down into the
  // top centre. Every other box takes it at its left edge. An exit that leaves
  // the level points at the nearer page edge, and one that arrives on the level
  // points up into the peer's tile.
  const arrows = [];
  for (const job of jobs) {
    arrows.push(job.centre
      ? {
        wire: job.id, part: 'arrow-in', tip: { x: job.bus, y: job.top }, dir: 'down', length: LAYOUT.arrowIn,
      }
      : {
        wire: job.id, part: 'arrow-in', tip: { x: job.x0, y: job.top + LAYOUT.tapLift }, dir: 'right', length: LAYOUT.arrowIn,
      });
    arrows.push(job.onPeer
      ? { wire: job.id, part: 'arrow-out', tip: { x: job.target, y: tileFloor }, dir: 'up', length: LAYOUT.arrowOut }
      : { wire: job.id, part: 'arrow-out', tip: { x: job.target, y: job.runY }, dir: job.left ? 'left' : 'right', length: LAYOUT.arrowOut });
  }

  return {
    height, tileFloor, tiles, boxes, segments: drawn, parts: mergeVerticals(drawn), arrows, corridors,
  };
}
