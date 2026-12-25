// A game on the disk: games/<name>/game.json and one folder per move with prompt.txt, answer.txt and verdict.json.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { follow } from './game.js';
import { loadDays, read } from './node.js';

export function loadGame(folder) {
  const about = JSON.parse(readFileSync(join(folder, 'game.json'), 'utf8'));
  const moves = new Map();
  for (const name of readdirSync(folder).filter((each) => /^\d+-/.test(each))) {
    const text = (file) => (existsSync(join(folder, name, file)) ? readFileSync(join(folder, name, file), 'utf8') : undefined);
    const verdict = text('verdict.json');
    moves.set(name, { answer: text('answer.txt'), verdict: verdict && JSON.parse(verdict) });
  }
  return { about, ...follow(moves, about.nights, loadDays(), read('wallet.js')) };
}

// Written under another name first, so that a stopped run never leaves half a file.
export function keep(folder, name, text) {
  const path = join(folder, name);
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(`${path}.new`, text);
  renameSync(`${path}.new`, path);
}
