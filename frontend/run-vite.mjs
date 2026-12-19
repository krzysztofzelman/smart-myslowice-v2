import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import './vite-root.mjs';

// Node resolves the main script before a preload can change cwd. Import the
// entry through the junction so --preserve-symlinks also covers Vite itself.
process.argv.splice(1, 1);
process.argv[1] = resolve(process.argv[1]);
await import(pathToFileURL(process.argv[1]));
