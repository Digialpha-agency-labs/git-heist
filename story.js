// Writes the novel: a git repository in which every commit is a chapter that can be played.
//
//   node story.js [--game games/first] [--out story]
//
// The same game always gives the same repository, down to the last hash: names, dates and files come from the game alone.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { capital, chaptersOf } from './src/chapters.js';
import { heistFile } from './src/game.js';
import { loadGame } from './src/kept.js';
import { ROOT } from './src/node.js';
import { wrap } from './src/tell.js';

const ARENA = ['.gitignore', 'LICENSE', 'RULES.md', 'package.json', 'judge.js', 'replay.js', 'play.js', 'stand-in.js', 'story.js', 'build.js',
  'days', 'src', 'test'];
const CASE_FILES = ['README.md', 'index.html', 'robbery.html', 'fa', 'docs'];

const { values: options } = parseArgs({ options: { game: { type: 'string', default: 'games/first' }, out: { type: 'string', default: 'story' } } });
const game = loadGame(options.game);
if (game.waiting) {
  console.error(`This game is not over, it waits for ${game.waiting.name}.`);
  process.exit(2);
}
if (existsSync(options.out) && !existsSync(join(options.out, 'chapter.json'))) {
  console.error(`${options.out} is there already and is no story.`);
  process.exit(2);
}
rmSync(options.out, { recursive: true, force: true });
mkdirSync(options.out, { recursive: true });
git(['init', '-q', '-b', 'main']);
copy(ARENA);

const chapters = chaptersOf(game);
for (const chapter of chapters) {
  rmSync(join(options.out, 'attempts'), { recursive: true, force: true });
  write('wallet.js', chapter.wallet);
  if (chapter.kind === 'robbery') {
    const { title, note, steps } = chapter.heist;
    write(heistFile(chapter.night), `${JSON.stringify({ number: chapter.night, title, note, steps }, null, 2)}\n`);
  }
  const { kind, night, subject, open, heists, attempt, failed } = chapter;
  const about = { kind, night, subject, open, heists };
  if (kind === 'robbery' || kind === 'closed') about.stolen = chapter.heist.stolen;
  if (kind === 'quiet') about.attempts = failed.map(({ title, steps, why }) => ({ title, steps, why }));
  if (kind === 'refused') {
    about.why = attempt.why;
    if (attempt.wallet) write(about.refused = `attempts/${attempt.name}.js`, attempt.wallet);
  }
  write('chapter.json', `${JSON.stringify(about, null, 2)}\n`);
  commit(chapter);
}

// The page and every prompt, answer and verdict come last. They would give the story away.
rmSync(join(options.out, 'attempts'), { recursive: true, force: true });
copy([...CASE_FILES, options.game].filter((path) => existsSync(new URL(path, ROOT))));
commit({
  tag: 'case-files',
  author: 'The Judge',
  time: chapters.at(-1).time + 3600,
  subject: 'The case files: every prompt, every answer, and a page with pictures.',
  body: wrap(`Nothing in ${options.game} was changed after it was played. Open index.html to watch the robberies.`),
});
console.log(git(['log', '--reverse', '--format=%h  %<(10)%an %s']));

function commit({ tag, author, time, subject, body }) {
  const email = `${author.toLowerCase().replace(' ', '.')}@git-heist.example`;
  const who = { NAME: author, EMAIL: email, DATE: `${Math.round(time)} +0100` };
  const env = Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((role) => Object.entries(who).map(([key, value]) => [`GIT_${role}_${key}`, value])));
  git(['add', '-A']);
  git(['commit', '-q', '--allow-empty', '--cleanup=verbatim', '-F', '-'], env, `${capital(subject)}\n\n${body}\n`);
  git(['tag', tag]);
}

// The settings of whoever runs this must not change the hashes.
function git(args, env = {}, input = '') {
  return execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.fileMode=false', '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...args], {
    cwd: options.out, input, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: '/nonexistent', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...env },
  });
}

function write(path, text) {
  mkdirSync(dirname(join(options.out, path)), { recursive: true });
  writeFileSync(join(options.out, path), text);
}

function copy(paths) {
  for (const path of paths) cpSync(fileURLToPath(new URL(path, ROOT)), join(options.out, path), { recursive: true });
}
