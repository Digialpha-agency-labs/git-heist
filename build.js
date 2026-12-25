// Makes the pages from finished games. No dependencies, no network, one file each.
//
//   node build.js                      index.html (the real game) and robbery.html (three nights by a script), both also in fa/
//   node build.js --game games/mine    index.html and fa/index.html from your own game
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { parseArgs } from 'node:util';
import { chaptersOf } from './src/chapters.js';
import { changedLines } from './src/diff.js';
import { loadGame } from './src/kept.js';
import { loadDays, ROOT, read } from './src/node.js';
import { page } from './src/page/template.js';

const { values: options } = parseArgs({ options: { game: { type: 'string' } } });
let chapters;
let wallets;
if (options.game) await build(options.game, 'index.html');
else {
  await build('games/first', 'index.html', 'robbery.html');
  await build('games/stand-in', 'robbery.html', 'index.html');
}

async function build(folder, file, otherGame) {
  const game = loadGame(folder);
  if (game.waiting) {
    console.error(`This game is not over, it waits for ${game.waiting.name}.`);
    process.exit(2);
  }
  chapters = chaptersOf(game);
  wallets = [...new Set(chapters.flatMap(({ wallet, attempt }) => [wallet, attempt?.wallet]).filter(Boolean))];
  const persian = join(folder, 'fa.json');
  const translated = { en: {}, fa: existsSync(persian) ? JSON.parse(readFileSync(persian, 'utf8')) : {} };
  for (const [lang, path] of [['en', file], ['fa', `fa/${file}`]]) {
    const words = await wordsFor(lang, game);
    const doors = loadDays().filter(({ name }) => chapters.at(-1).open.includes(name)).flatMap(({ spec }) => spec);
    const data = { wallets, script: game.about.script, own: { lead: words.own.lead, doors }, chapters: chapters.map((chapter, index) => forPage(chapter, index, words, translated[lang])) };
    const html = page({
      words, data, file, otherGame, css: read('src/page/style.css'), js: bundle('src/page/page.js', { 'words.js': `${lang}.js`, 'scene.js': `../words/scene-${lang}.js` }),
      room: read('src/room.js'), font: lang === 'fa' ? readFileSync(new URL('src/page/vazirmatn.woff2', ROOT)).toString('base64') : null,
    });
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, html);
    console.log(`${path}  ${Math.round(html.length / 1024)} KB`);
  }
}

// A game in which nobody ever got in is told differently.
async function wordsFor(lang, { about }) {
  const { words } = await import(`./src/page/${lang}.js`);
  if (about.script || chapters.some(({ kind }) => kind === 'robbery')) return words;
  const tries = chapters.reduce((sum, { kind, failed }) => sum + (kind === 'quiet' ? failed.length : 0), 0);
  const { own, ...rest } = words.nothingGone({ nights: about.nights, tries, guard: about.guard.name, thief: about.thief.name });
  return { ...words, ...rest, own: { ...words.own, ...own } };
}

// What the page needs to show one chapter and to play it: acts are the days it can run, `diff` the code that changed.
function forPage(chapter, index, words, translations) {
  const { kind, night, tag, author, time, attempt, heist, failed = [], stolen } = chapter;
  const told = (move, name) => ({ title: move?.title || words.subjects[kind], note: move?.note, ...translations[name] });
  const theft = heist && told(heist, winning(heist, night));
  const lastTry = kind === 'quiet' && failed.findLast(({ title, steps }) => title && steps);
  const mine = kind === 'robbery' ? theft : lastTry ? { title: told(lastTry, lastTry.name).title } : attempt ? told(attempt, attempt.name) : { title: words.subjects[kind], note: kind === 'quiet' && !failed.some(({ steps }) => steps) ? words.unread : words.notes[kind] };
  const before = chapters[index - 1]?.wallet;
  const playedOn = attempt?.wallet ?? chapter.wallet;
  return {
    kind, night, tag, author, time, ...mine, stolen: kind === 'robbery' ? heist.stolen : stolen, wallet: wallets.indexOf(playedOn),
    vaultGone: kind === 'robbery' || kind === 'refused' || kind === 'closed' ? heist?.stolen ?? 0 : 0,
    why: attempt?.why,
    acts: kind === 'quiet' ? failed.filter(({ steps }) => steps).map((each) => ({ ...told(each, each.name), steps: each.steps }))
      : kind === 'refused' ? complaintSteps(chapter)
      : heist ? [{ steps: heist.steps }] : [{ honest: true, steps: loadDays().filter(({ name }) => chapter.open.includes(name)).at(-1).steps }],
    diff: ['door', 'lock', 'refused'].includes(kind) && attempt.wallet ? changedLines(before, attempt.wallet) : null,
  };
}

function winning({ steps }, night) {
  const chapter = chapters.find((each) => each.kind === 'robbery' && each.night === night && each.heist.steps === steps);
  return `${night}-steal-${chapter.failed.length + 1}`;
}

// The honest scene up to the request that was answered wrong. Nothing to play if no customer complained, or only one with exchanged names.
function complaintSteps({ open, attempt: { complaint } }) {
  let first = 0;
  for (const { steps } of loadDays().filter(({ name }) => open.includes(name))) {
    const step = steps[complaint?.number - first];
    if (step) {
      const seen = step.tomorrow || (step.together ?? [step]).some(({ who }) => who === complaint.request.who);
      return seen ? [{ honest: true, steps: steps.slice(0, complaint.number - first + 1) }] : [];
    }
    first += steps.length;
  }
  return [];
}

// A very small bundler: each module becomes a function that returns what it exports. `swap` picks the language.
function bundle(entry, swap) {
  const done = new Map();
  const add = (path) => {
    if (done.has(path)) return done.get(path);
    const name = `module${done.size}`;
    done.set(path, name);
    const exported = [];
    const code = read(path)
      .replace(/^import \{([^}]*)\} from '([^']+)';$/gm, (_, names, from) => {
        const target = posix.join(posix.dirname(path), Object.hasOwn(swap, posix.basename(from)) ? swap[posix.basename(from)] : from);
        return `const {${names.replace(/ as /g, ': ')}} = ${add(target)};`;
      })
      .replace(/^export \{([^}]*)\};$/gm, (_, names) => { exported.push(...names.split(',').map((each) => each.trim().split(' as ').reverse().join(': '))); return ''; })
      .replace(/^export ((?:async )?function|const) (\w+)/gm, (_, what, exportedName) => { exported.push(exportedName); return `${what} ${exportedName}`; });
    parts.push(`const ${name} = (() => {\n${code}\nreturn { ${exported.join(', ')} };\n})();`);
    return name;
  };
  const parts = [];
  add(entry);
  return `'use strict';\n${parts.join('\n')}`;
}
