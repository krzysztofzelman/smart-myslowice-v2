import './vite-root.mjs';
import { spawnSync } from 'node:child_process';

// Start Vitest from the resolved working directory so its workers also
// use the junction when the original path contains a '#'.
const result = spawnSync(process.execPath, [
  '--preserve-symlinks',
  '--preserve-symlinks-main',
  'node_modules/vitest/vitest.mjs',
  ...process.argv.slice(2),
], { stdio: 'inherit' });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
