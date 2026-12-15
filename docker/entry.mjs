// The one command of the image: `docker compose run --rm tools check ds`, `... typecheck`, `docker run ... update`.
import { spawnSync } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PROJECT = process.env.ORBITO_PROJECT ?? '/project';
/** @param {string} path a file of the tool, relative to its folder */
const tool = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const [command = 'serve', ...rest] = process.argv.slice(2);

/** Runs Node with `args` in `cwd` and ends this process with its exit code. @param {string[]} args @param {string} [cwd] */
const run = (args, cwd = PROJECT) => {
  const r = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });

  process.exit(r.status ?? 1);
};

switch (command) {
  case 'serve':
    await import('./serve.mjs');
    break;
  case 'gate':
    await import('./gate.mjs');
    break;
  case 'update':
    // only the admin service mounts the whole project writable: in another one the update would stop half way
    try {
      accessSync(PROJECT, constants.W_OK);
    } catch {
      console.error(
        'the update writes the whole project, which only the admin service mounts writable: run docker compose run --rm admin update (DOCKER.md, "Update")',
      );
      process.exit(1);
    }
    run([tool('packages/cli/src/bin.ts'), command, ...rest]);
    break;
  case 'check':
  case 'export':
  case 'models':
    run([tool('packages/cli/src/bin.ts'), command, ...rest]);
    break;
  case 'typecheck':
    run([tool('node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json', ...rest]);
    break;
  case 'create':
    run([tool('packages/create/src/index.ts'), ...rest], process.cwd());
    break;
  default:
    console.error(`unknown command "${command}": use serve, check, export, models, update, typecheck or create`);
    process.exit(1);
}
