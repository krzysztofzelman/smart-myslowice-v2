import { createHash } from 'node:crypto';
import { realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Vite treats '#' in absolute Windows paths as the start of a URL fragment.
// A stable junction keeps HMR and the dependency cache on the original files.
const root = process.cwd();
if (process.platform === 'win32' && root.includes('#')) {
  const id = createHash('sha256').update(root).digest('hex').slice(0, 16);
  const alias = join(tmpdir(), `smart-myslowice-${id}`);
  try {
    symlinkSync(root, alias, 'junction');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  if (realpathSync.native(alias) !== realpathSync.native(root)) {
    throw new Error(`Unexpected junction target: ${alias}`);
  }
  process.chdir(alias);
}
