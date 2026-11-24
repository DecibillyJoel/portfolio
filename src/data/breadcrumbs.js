import { views } from './routes.js';
import { projects } from './projects.js';

// The breadcrumb trail for every site view: one string per address, so a row
// that shows the path to a view reads this file once and repeats no label.
// Build-time only. No client script imports this file.

// A record name glues into one address segment: split the name on spaces,
// capitalise the first character of each word, and join the words with nothing.
export function segmentOf(name) {
  return name
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

// Each site view declares its own label as its trail.
const viewTrails = Object.fromEntries(views.map(({ hash, label }) => [hash, `${label}|`]));

// The 404 view has one fixed address, so the panel and the document agree.
const notFoundTrails = { '404': 'Dead Air|' };

// Every project route sits under the projects view.
const projectTrails = Object.fromEntries(
  projects.map(({ hash, label }) => [hash, `Projects|projects|${label}|`]),
);

// One key per address, one trail string per key.
export const trails = { ...viewTrails, ...notFoundTrails, ...projectTrails };

// The trail for one address, or null when no view owns the address.
export function trailFor(address) {
  return trails[address] ?? null;
}
