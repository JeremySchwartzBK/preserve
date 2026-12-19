import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Help articles: the file name is the article's fixed address (/help/<file name>), so links from the app and emails
// keep working when a title changes. If an article moves, add the old address to public/_redirects.
const help = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/help' }),
  schema: z.object({
    title: z.string(),
    section: z.enum(['Getting started', 'Review and refinement', 'Fonts', 'Tour and Team', 'Sharing and embedding', 'Pricing and payment']),
    summary: z.string(),
    order: z.number().default(50),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { help, blog };
