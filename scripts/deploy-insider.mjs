#!/usr/bin/env node
// Deploys the Insider site:  npm run deploy:insider
//
// Builds every challenge in full from the working tree as it is right now
// (the same thing npm run serve shows on localhost, open PRs merged in or not),
// then deploys it as the sketchbook26-insider Worker, behind the magic-word gate
// (insider/worker.js, configured in insider/wrangler.jsonc).
// Needs a one-time `npx wrangler login` on this machine.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run(process.execPath, [join(root, 'scripts', 'build-public.mjs'), '--insider'], root);

const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim();
const label = `${git(['rev-parse', '--abbrev-ref', 'HEAD'])} @ ${git(['rev-parse', '--short', 'HEAD'])}` +
  (git(['status', '--porcelain']) ? ' + uncommitted changes' : '');
run('npx', ['-y', 'wrangler@4', 'deploy', '--message', label], join(root, 'insider'));
