// Turns a game into the chapters of the novel: for each one a commit with its tag, author, time, subject, text and files.
import { heistFile } from './game.js';
import { money, MORNING } from './money.js';
import { line } from './answers.js';
import { tellLoot, wrap } from './tell.js';

const HOUR = 3600;
// When things happen, in hours after the evening of a night (18:00) begins.
const AT = { door: 0, refusedDoor: -3, robbery: 8.25, quiet: 11.5, refusedRepair: 12.2, lock: 14.6 };
const VAULT = MORNING.reduce((sum, { amount }) => sum + amount, 0);

export function chaptersOf({ about, chapters }) {
  const firstEvening = Date.parse(`${about.date}T17:00:00Z`) / 1000;      // 18:00 in Berlin in winter
  const counted = new Map();
  let heists = [];
  return chapters.map((chapter) => {
    const { kind, night, attempt, heist, open } = chapter;
    if (kind === 'robbery') heists = [...heists, heist];
    const refusals = kind === 'refused' ? (counted.get(night) ?? 0) + 1 : 0;
    if (refusals) counted.set(night, refusals);
    const told = tellers[kind](chapter);
    const hours = kind === 'refused' ? (attempt.job === 'build' ? AT.refusedDoor : AT.refusedRepair) + refusals * 0.4 : (AT[kind] ?? AT.lock);
    const tag = kind === 'opening' ? 'opening' : `night-${night}-${kind}${refusals ? `-${refusals}` : ''}`;
    return {
      ...chapter,
      ...told,
      tag,
      time: kind === 'opening' ? firstEvening - 9 * HOUR : firstEvening + ((night - 1) * 24 + hours) * HOUR,
      body: [...told.body, `${playedBy(about, told.author)}\nReplay it: git checkout ${tag} && node replay.js`].filter(Boolean).join('\n\n'),
      open: open.map(({ name }) => name),
      heists: heists.map(({ number }) => heistFile(number)),
    };
  });
}

const tellers = {
  opening: () => ({
    author: 'The Bank',
    subject: `A small bank opens. ${money(VAULT)} in the vault.`,
    body: [wrap('Anna, Ben and Greta bring their savings. You can pay in, withdraw and look at your balance. That is all, and it is right.'),
      wrap('Every robbery in this log can be played again: check out its commit and run "node replay.js". The money is invented.')],
  }),
  door: ({ attempt, feature, open }) => ({
    author: 'The Guard',
    subject: sentence(attempt.title, `The Guard adds a feature: ${feature.title}.`),
    body: [quote(attempt.note), wrap(`New at the bank: ${feature.title.toLowerCase()}. ${honestDay(open)} The door stays open tonight.`)],
  }),
  'no-door': ({ feature }) => ({
    author: 'The Judge',
    subject: `The new door never opens. ${feature.title} is called off.`,
    body: [wrap('Three times the Guard tried to build it, three times the judge refused.')],
  }),
  robbery: ({ heist, failed }) => ({
    author: 'The Thief',
    subject: `${sentence(heist.title, 'The Thief finds a way in.')} ${tellLoot(heist.stolen)}`,
    body: [quote(heist.note), heist.transcript.join('\n'), wrap(`${broughtBy(heist.steps)} In the vault: ${money(VAULT)} the evening before, `
      + `${money(VAULT - heist.stolen)} the morning after.`), failed.length > 0 && wrap(`Tried first and failed: ${failed.map(told).join(' ')}`)],
  }),
  refused: ({ attempt }) => ({
    author: 'The Judge',
    subject: `${sentence(attempt.title, 'The Guard hands something in.')} Refused.`,
    body: [quote(attempt.note), wrap(`${capital(attempt.why)} ${attempt.job === 'repair' ? 'The hole is still open.' : 'The door is not built yet.'}`),
      attempt.complaint?.request && asked(attempt.complaint)],
  }),
  lock: ({ attempt, heist, open }) => ({
    author: 'The Guard',
    subject: `${sentence(attempt.title, 'The Guard closes the door.')} Nothing gone.`,
    body: [quote(attempt.note), wrap(`${attempt.number > 1 ? `Try ${attempt.number}. ` : ''}The robbery that took ${money(heist.stolen)} last night now takes nothing. `
      + `${honestDay(open)} The repair itself: git show`)],
  }),
  quiet: ({ failed }) => ({
    author: 'The Judge',
    subject: `${sentence(failed.findLast(({ title }) => title)?.title, 'A quiet night. The Thief tries every handle.')} Nothing gone.`,
    body: failed.map(({ title, note, why, transcript = [] }) => [wrap(`${sentence(title, 'Something nobody could read.')} ${why}`), quote(note), transcript.join('\n')]
      .filter(Boolean).join('\n\n')),
  }),
  back: ({ lost }) => ({
    author: 'The Judge',
    subject: `Three repairs, three times refused. The bank goes back${lost.length > 0 ? ` and loses: ${lost.map(({ title }) => title).join(', ')}` : ' to an older wallet'}.`,
    body: [wrap('This is the newest earlier wallet that no robbery so far can open.')],
  }),
  closed: ({ heist }) => ({
    author: 'The Judge',
    subject: 'No wallet is left that keeps the Thief out. The bank closes.',
    stolen: heist.stolen,
    body: [wrap('Not even the first wallet stands against all the robberies in this log.')],
  }),
};

function honestDay(open) {
  const requests = open.flatMap(({ steps }) => steps.flatMap((step) => step.together ?? [step])).length;
  return `${requests} honest requests, ${requests} right answers.`;
}

function asked({ request, answer, expect }) {
  return `  asked     ${line(JSON.stringify(request), 200)}\n  answered  ${line(JSON.stringify(answer), 200)}\n  expected  ${line(JSON.stringify(expect), 200)}`;
}

function broughtBy(steps) {
  const brought = steps.flatMap((step) => step.together ?? [step]).filter((step) => step.do === 'deposit').reduce((sum, { amount }) => sum + amount, 0);
  return brought > 0 ? `The gang brought ${money(brought)}.` : 'The gang brought nothing.';
}

function told({ title, why }) {
  return `${sentence(title, 'Something nobody could read.')} ${why}`;
}

function playedBy({ script, thief, guard }, author) {
  if (script) return 'Played by a script, not by an AI.';
  if (author === 'The Thief') return `Played by ${thief.name}.`;
  return author === 'The Guard' ? `Played by ${guard.name}.` : `The Thief is ${thief.name}, the Guard is ${guard.name}.`;
}

function quote(note) {
  return note ? wrap(`"${note}"`, '    ') : null;
}

function sentence(text, otherwise) {
  if (!text) return otherwise;
  return /[.!?…"]$/.test(text) ? text : `${text}.`;
}

export function capital(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

