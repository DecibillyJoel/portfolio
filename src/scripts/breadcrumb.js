// The row is server-rendered, so this file reads its trail from the markup.
// The trail data module is build-time only and never reaches a client bundle.

function stepsOf(trail) {
  const fields = trail.split('|');
  const steps = [];
  for (let i = 0; i < fields.length - 1; i += 2) {
    steps.push({ label: fields[i], href: fields[i + 1] });
  }
  return steps;
}

function separator(doc) {
  const span = doc.createElement('span');
  span.setAttribute('aria-hidden', 'true');
  span.textContent = '\\';
  return span;
}

function stepNode(doc, step, last) {
  const li = doc.createElement('li');
  if (step.href) {
    const link = doc.createElement('a');
    link.setAttribute('href', `#${step.href}`);
    link.textContent = step.label;
    li.append(link);
  } else {
    const current = doc.createElement('span');
    current.setAttribute('aria-current', 'page');
    current.textContent = step.label;
    li.append(current);
  }
  if (!last) li.append(' ', separator(doc));
  return li;
}

function rootNode(doc) {
  const li = doc.createElement('li');
  li.className = 'root';
  li.append('~ ', separator(doc));
  return li;
}

function moreNode(doc) {
  const li = doc.createElement('li');
  li.className = 'crumb-more';
  li.setAttribute('aria-hidden', 'true');
  li.textContent = '\u2026';
  return li;
}

function readSteps(ol) {
  const steps = [];
  for (const li of ol.children) {
    if (li.classList.contains('root')) continue;
    const link = li.querySelector('a');
    const node = link || li.querySelector('[aria-current]');
    if (!node) continue;
    steps.push({ label: node.textContent.trim(), href: link ? link.getAttribute('href').slice(1) : '' });
  }
  return steps;
}

export function initBreadcrumb(root = document) {
  const nav = root.querySelector('[data-breadcrumb]');
  if (!nav) return;
  const ol = nav.querySelector('ol');
  if (!ol) return;
  const doc = nav.ownerDocument;
  let steps = readSteps(ol);
  let hidden = 0;

  const render = () => {
    const nodes = [rootNode(doc)];
    if (hidden > 0) nodes.push(moreNode(doc));
    for (let i = hidden; i < steps.length; i += 1) {
      nodes.push(stepNode(doc, steps[i], i === steps.length - 1));
    }
    ol.replaceChildren(...nodes);
  };

  // The row stays one line. While it overflows, hide the topmost step and stand
  // one ellipsis in its place. The last two steps always stay.
  //
  // Hiding cannot solve every overflow: a long title beside its parent may still
  // not fit at the narrowest width. When the hiding is spent, the current step
  // is the one that gives way, and the markup marks it so the stylesheet can cut
  // it. The mark is cleared first, because a shrunk title would otherwise hide
  // the overflow from the measurement below and stop the hiding too early.
  const fit = () => {
    hidden = 0;
    ol.removeAttribute('data-min');
    render();
    while (hidden < steps.length - 2 && nav.scrollWidth > nav.clientWidth) {
      hidden += 1;
      render();
    }
    if (nav.scrollWidth > nav.clientWidth) ol.setAttribute('data-min', '');
  };

  root.addEventListener('viewchange', (event) => {
    const name = event.detail && event.detail.name;
    const node =
      (name && root.querySelector(`[data-trail-for~="${name}"]`)) ||
      root.querySelector('[data-trail-for="about"]');
    if (!node) return;
    steps = stepsOf(node.dataset.trail);
    fit();
  });

  fit();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(fit).observe(nav);
  }
}
