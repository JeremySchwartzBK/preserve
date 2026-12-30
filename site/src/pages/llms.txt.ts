// /llms.txt: a plain list of the main pages, for AI tools that read it (llmstxt.org).
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { fill } from '../facts.mjs';
export const GET: APIRoute = async ({ site }) => {
  const u = (p: string) => new URL(p, site).href;
  const help = (await getCollection('help')).sort((a, b) => a.data.order - b.data.order);
  const blog = (await getCollection('blog', (p) => !p.data.draft));
  const lines = [
    '# Preserve',
    '',
    '> Preserve makes a permanent, fully interactive replica of a website exactly as it was at launch, so web designers can show their work to future clients after the client changes the live site. Squarespace sites today.',
    '',
    '## Main pages',
    `- [Home](${u('/')})`,
    `- [Pricing](${u('/pricing/')})`,
    `- [FAQ](${u('/faq/')})`,
    `- [Free portfolio audit](${u('/audit/')})`,
    `- [About](${u('/about/')})`,
    '',
    '## Help',
    ...help.map((a) => `- [${fill(a.data.title)}](${u(`/help/${a.id}/`)}): ${fill(a.data.summary)}`),
    ...(blog.length ? ['', '## Blog', ...blog.map((p) => `- [${p.data.title}](${u(`/blog/${p.id}/`)}): ${p.data.summary}`)] : []),
  ];
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
