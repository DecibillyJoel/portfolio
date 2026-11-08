// The homelab figure. This file is a separate download, so a visitor who never
// opens the homelab never pays for it.

export function initHomelabFigure(root = document) {
  root.querySelector('[data-homelab-figure]')?.setAttribute('data-figure', 'ready');
}
