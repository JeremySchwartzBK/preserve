import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { remarkFacts } from './src/facts.mjs';

export default defineConfig({
  // www is the address people land on (preserve.studio redirects to it), so canonical links and the sitemap use it.
  site: 'https://www.preserve.studio',
  integrations: [sitemap({ filter: (page) => !/\/404\/?$/.test(page) })],
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  markdown: { remarkPlugins: [remarkFacts] },
});
