import { once } from 'node:events';
import { createServer } from 'vite';

// Visual Studio can terminate Kestrel without running StopAsync. The pipe
// still closes in that case, so neither local listener survives Shift+F5.
process.stdin.once('end', () => process.exit(0));
process.stdin.resume();

const { apiServer } = await import('./dev-api-server.mjs');
if (!apiServer.listening) await once(apiServer, 'listening');

const vite = await createServer();
await vite.listen();
vite.printUrls();
process.stdin.once('data', () => vite.openBrowser());
console.log('DASHBOARD_READY');
