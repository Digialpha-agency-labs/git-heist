// Lets two players play and keeps every prompt, answer and verdict.
//
//   node play.js --game games/first --nights 10 --thief '<command>' --guard '<command>' --judge '<command>'
//
// A player is any command that reads the prompt on stdin and writes its answer to stdout. It runs in an empty folder.
// Stop whenever you like, the same command goes on where it stopped. Games already begun only need --game.
//
// wallet.js is written by a player, so nobody has read it. This program never runs it: --judge is a command that runs
//   node play.js --game games/first --verdict
// in a closed box and prints its last line. Only with --judge-here (you wrote both players yourself) it is judged on the spot.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { judgeWaiting } from './src/game.js';
import { keep, loadGame } from './src/kept.js';
import { play, read } from './src/node.js';
import { promptFor } from './src/prompts.js';

const PATIENCE_MS = 30 * 60_000;
const { values: options } = parseArgs({
  options: {
    game: { type: 'string' }, nights: { type: 'string', default: '10' }, date: { type: 'string' },
    thief: { type: 'string' }, guard: { type: 'string' }, judge: { type: 'string' },
    'thief-name': { type: 'string' }, 'guard-name': { type: 'string' }, script: { type: 'boolean', default: false },
    verdict: { type: 'boolean' }, 'judge-here': { type: 'boolean' }, moves: { type: 'string', default: '1000' },
  },
});
if (!options.game) stop('Please give --game. See the first lines of play.js.');

if (options.verdict) {
  console.log(`VERDICT ${JSON.stringify(await judgeWaiting(play, loadGame(options.game)))}`);
  process.exit(0);
}

if (!existsSync(join(options.game, 'game.json'))) {
  const players = ['thief', 'guard'].map((role) => {
    if (!options[role]) stop(`Please give --${role} for a new game.`);
    return [role, { name: options[`${role}-name`] ?? options[role], command: options[role] }];
  });
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const about = { nights: Number(options.nights), date, script: options.script, ...Object.fromEntries(players) };
  keep(options.game, 'game.json', `${JSON.stringify(about, null, 2)}\n`);
}

for (let asked = 0; asked < Number(options.moves);) {
  const game = loadGame(options.game);
  if (!game.waiting) { console.log('The game is over. Next: node story.js'); break; }
  const { name, job, read: answer } = game.waiting;
  if (answer || job === 'back') {
    const verdict = options['judge-here'] ? await judgeWaiting(play, game) : askTheJudge();
    keep(options.game, `${name}/verdict.json`, `${JSON.stringify(verdict, null, 1)}\n`);
    console.log(`${name}: ${verdict.ok ? 'counts' : 'does not count'}${verdict.stolen ? `, ${verdict.stolen} cents` : ''}. ${verdict.why ?? ''}`);
  } else {
    const prompt = promptFor(read('RULES.md').trim(), game);
    keep(options.game, `${name}/prompt.txt`, `${prompt}\n`);
    keep(options.game, `${name}/answer.txt`, askPlayer(game.about[job === 'steal' ? 'thief' : 'guard'].command, prompt));
    if (loadGame(options.game).waiting?.name !== name) console.log(`${name}: cannot be read, a lost try`);
    asked += 1;
  }
}

function askPlayer(command, prompt) {
  const emptyFolder = mkdtempSync(join(tmpdir(), 'heist-'));
  const { status, stdout, stderr } = spawnSync(command, {
    shell: true, cwd: emptyFolder, input: prompt, encoding: 'utf8', timeout: PATIENCE_MS, maxBuffer: 2 ** 26,
    env: { ...process.env, ARENA: process.cwd() },
  });
  rmSync(emptyFolder, { recursive: true, force: true });
  if (status !== 0 || !stdout.trim()) stop(`The player did not answer (exit ${status}). Nothing was kept, start again to go on.\n${stderr.slice(0, 500)}`);
  return stdout;
}

function askTheJudge() {
  if (!options.judge) stop('A wallet nobody has read is waiting. Please give --judge, see the first lines of play.js.');
  const { stdout, stderr } = spawnSync(options.judge, { shell: true, encoding: 'utf8', timeout: PATIENCE_MS, maxBuffer: 2 ** 26 });
  const last = stdout.split('\n').filter((each) => each.startsWith('VERDICT ')).at(-1);
  if (!last) stop(`The judge said nothing. Start again to go on.\n${(stdout + stderr).slice(-500)}`);
  return JSON.parse(last.slice('VERDICT '.length));
}

function stop(why) {
  console.error(why);
  process.exit(2);
}
