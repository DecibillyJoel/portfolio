import { defineCollection, reference, z } from 'astro:content';
import { glob } from 'astro/loaders';

const group = z.object({
  name: z.string(),
  // The address segment is the record's own literal. A name change cannot
  // silently move a published address.
  segment: z.string(),
  summary: z.string(),
  order: z.number(),
});

const device = z.object({
  name: z.string(),
  group: reference('homelabGroups'),
  kind: z.string(),
  role: z.string(),
  model: z.string().optional(),
  // The markdown body reaches the page as plain text, so a product link needs
  // a field of its own.
  link: z.string().url().optional(),
  image: z.string().optional(), // image() arrives with the photos; a path keeps the schema stable
  specs: z.array(z.string()).default([]),
  weight: z.number().default(1),
  order: z.number(),
});

const wire = z.object({
  name: z.string(),
  // A connection is often a cable, but it is not always one. A card in a dock
  // slot is a connection with no wire in it.
  kind: z.enum(['cable', 'slot']).default('cable'),
  from: z.object({ device: reference('homelabDevices'), port: z.string() }),
  to: z.object({ device: reference('homelabDevices'), port: z.string() }),
  carries: z.string(),
  order: z.number(),
});

export const collections = {
  homelabGroups: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/homelab-groups' }),
    schema: group,
  }),
  homelabDevices: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/homelab-devices' }),
    schema: device,
  }),
  homelabWires: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/homelab-wires' }),
    schema: wire,
  }),
};
