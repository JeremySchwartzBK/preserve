// robots.txt. Before launch (PUBLIC_INDEX not set) it turns every crawler away, in step with the noindex tag.
// After launch it welcomes search engines and the AI crawlers that answer questions about us.
import type { APIRoute } from 'astro';
const welcome = ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];
export const GET: APIRoute = ({ site }) => {
  const open = import.meta.env.PUBLIC_INDEX === '1';
  const body = open
    ? [...welcome.map((ua) => `User-agent: ${ua}\nAllow: /\nDisallow: /report/\nDisallow: /api/`), 'User-agent: *\nAllow: /\nDisallow: /report/\nDisallow: /api/', `Sitemap: ${new URL('/sitemap-index.xml', site)}`].join('\n\n')
    : 'User-agent: *\nDisallow: /';
  return new Response(body + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
