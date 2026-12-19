import { defineConfig } from 'astro/config';
import { remarkFacts } from './src/facts.mjs';

export default defineConfig({
  site: 'https://preserve.studio',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  markdown: { remarkPlugins: [remarkFacts] },
});
