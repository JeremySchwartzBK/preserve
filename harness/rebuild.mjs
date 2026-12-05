// Rebuilds the copy for one site from its saved capture. Usage: node rebuild.mjs <siteDir>
import { startServer } from './server.mjs';
import { buildVariant, serverVariants } from './build.mjs';
import { optimizeFirstScreen } from './atf.mjs';
const [siteDir] = process.argv.slice(2);
const srv = await startServer(siteDir, 0, serverVariants());
const port = srv.port;
buildVariant(siteDir, 'frozen-opt', srv);
await optimizeFirstScreen(`http://127.0.0.1:${port}`, siteDir, 'frozen-opt', { 'desktop.html': ['desktop'], 'mobile.html': ['mobile'] });
srv.server.close(); console.log('rebuilt', siteDir); process.exit(0);
