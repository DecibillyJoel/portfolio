import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  // One source of truth for the absolute URLs in the head tags.
  site: 'https://joeofsometrades.com',
  build: { inlineStylesheets: 'always' },
  // Astro inlines a component script only while it stays under this limit.
  // Vite defaults to 4096 bytes, and the router bundle sits just above it.
  // Every style is inlined. The two client chunks the figure needs stay
  // separate, because a lazy import cannot be inlined.
  vite: { build: { assetsInlineLimit: 8192 } },
});
