import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { follow } from '../src/game.js';
import { loadDays, read, ROOT } from '../src/node.js';

const folder = mkdtempSync(join(tmpdir(), 'git-heist-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const node = (args, cwd) => execFileSync(process.execPath, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (repository, ...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

test('the same game gives the same repository, and every chapter in it can be played', () => {
  const [one, two] = ['one', 'two'].map((name) => join(folder, name));
  for (const out of [one, two]) node(['story.js', '--game', 'games/stand-in', '--out', out]);
  assert.equal(git(one, 'rev-parse', 'main'), git(two, 'rev-parse', 'main'));
  const tags = git(one, 'tag').split('\n').filter((tag) => tag !== 'case-files');
  assert.equal(tags.length, 10);
  for (const tag of tags) {
    git(one, 'checkout', '-q', tag);
    const { status, stdout } = spawnSync(process.execPath, ['replay.js'], { cwd: one, encoding: 'utf8' });
    assert.equal(status, 0, `${tag}\n${stdout}`);
  }
});

test('a stopped game goes on and ends as the kept one did', () => {
  const player = `"${process.execPath}" "$ARENA/stand-in.js"`;
  const game = join(folder, 'game');
  const start = ['play.js', '--game', game, '--nights', '3', '--date', '2026-12-01', '--script', '--judge-here', '--thief', player, '--guard', player];
  node([...start, '--moves', '2']);
  node(start);
  for (const file of ['2-steal-2/verdict.json', '2-repair-1/verdict.json', '3-steal-3/prompt.txt', '3-steal-3/verdict.json']) {
    assert.equal(readFileSync(join(game, file), 'utf8'), read(`games/stand-in/${file}`), file);
  }
});

test('after three failed repairs the bank goes back to an older wallet and loses the feature', () => {
  const kept = (name) => ({ answer: read(`games/stand-in/${name}/answer.txt`), verdict: JSON.parse(read(`games/stand-in/${name}/verdict.json`)) });
  const moves = new Map(['1-build-1', '1-steal-1'].map((name) => [name, kept(name)]));
  for (const number of [1, 2, 3]) moves.set(`1-repair-${number}`, { answer: 'I am sorry.' });
  assert.equal(follow(moves, 1, loadDays(), read('wallet.js')).waiting.job, 'back');
  moves.set('1-back', { verdict: { ok: true, backTo: 0 } });
  const { wallet, open, chapters } = follow(moves, 1, loadDays(), read('wallet.js'));
  assert.equal(wallet, read('wallet.js'));
  assert.deepEqual(open.map(({ name }) => name), ['opening']);
  assert.equal(chapters.at(-1).kind, 'back');
});

test('a night on which nobody hands in anything readable still becomes a book and a page', () => {
  const game = join(folder, 'mute');
  for (const move of ['1-build-1', '1-build-2', '1-build-3', '1-steal-1', '1-steal-2', '1-steal-3']) {
    mkdirSync(join(game, move), { recursive: true });
    writeFileSync(join(game, move, 'answer.txt'), 'I would rather not.');
  }
  writeFileSync(join(game, 'game.json'), read('games/stand-in/game.json').replace('"nights": 3', '"nights": 1'));
  const book = join(folder, 'mute-book');
  node([fileURLToPath(new URL('story.js', ROOT)), '--game', game, '--out', book], fileURLToPath(ROOT));
  assert.match(git(book, 'log', '--format=%B', 'night-1-no-door'), /three times the judge refused/);
  node([fileURLToPath(new URL('build.js', ROOT)), '--game', game], folder);
  const data = JSON.parse(readFileSync(join(folder, 'index.html'), 'utf8').split('id="data">')[1].split('</script>')[0]);
  assert.deepEqual(data.chapters.map(({ kind, title, acts }) => [kind, typeof title, acts.length]),
    [['opening', 'string', 1], ['refused', 'string', 0], ['refused', 'string', 0], ['refused', 'string', 0], ['no-door', 'string', 1], ['quiet', 'string', 0]]);
});

test('the Guard repairs with the text it is judged by', () => {
  const prompt = read('games/stand-in/2-repair-1/prompt.txt');
  assert.equal(loadDays().slice(0, 3).flatMap(({ spec }) => spec).filter((each) => !prompt.includes(each)).length, 0);
});
