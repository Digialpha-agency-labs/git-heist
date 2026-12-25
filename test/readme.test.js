import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { follow } from '../src/game.js';
import { loadDays, read, ROOT } from '../src/node.js';
import { promptFor } from '../src/prompts.js';

const folder = mkdtempSync(join(tmpdir(), 'git-heist-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const example = (language) => read('README.md').split(`\`\`\`${language}\n`)[1].split('```')[0];
const node = (args, cwd) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8' });

test('the example in the README prints what it says', () => {
  assert.equal(node(['--input-type=module', '-e', example('js')], fileURLToPath(ROOT)).trim(), 'true 500000');
});

test('a new file in days/ is a new night', () => {
  cpSync(new URL('days/00-opening.json', ROOT), join(folder, '00-opening.json'));
  writeFileSync(join(folder, '11-tip.json'), example('json'));
  const game = follow(new Map(), 1, loadDays(pathToFileURL(`${folder}/`)), read('wallet.js'));
  assert.match(promptFor(read('RULES.md'), game), /Add this feature to wallet\.js: Leave a tip\./);
});

test('the pages in this folder are built from the sources in this folder', () => {
  const copy = join(folder, 'copy');
  cpSync(ROOT, copy, { recursive: true, filter: (from) => !/[\\/](\.git|story|node_modules)$/.test(from) });
  node(['build.js'], copy);
  for (const page of ['index.html', 'fa/index.html', 'robbery.html', 'fa/robbery.html']) assert.ok(readFileSync(join(copy, page), 'utf8') === read(page), `${page} is old, run: node build.js`);
});
