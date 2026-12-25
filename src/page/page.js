// Puts the page together: the log chooses a chapter, the stage plays it. #night-1-robbery opens one, #night-1-robbery/play starts it.
import { tellWhy } from './scene.js';
import { element } from './dom.js';
import { createOwn } from './own.js';
import { codeOf, createStage, stampOf } from './stage.js';
import { words } from './words.js';

const { chapters, wallets, own } = JSON.parse(document.getElementById('data').textContent);
const stageRoot = document.getElementById('stage');
const stage = createStage(stageRoot);

function open(hash) {
  const [tag, start] = hash.replace('#', '').split('/');
  const wanted = chapters.find((each) => each.tag === tag);
  const chapter = wanted ?? chapters.find(({ kind }) => kind === 'robbery') ?? chapters.findLast(({ kind }) => kind === 'quiet') ?? chapters[0];
  for (const link of document.querySelectorAll('.log a')) {
    if (link.hash === `#${chapter.tag}`) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  }
  const shown = stage.show({
    head: headOf(chapter),
    acts: chapter.acts,
    wallet: wallets[chapter.wallet],
    playLabel: words.play[chapter.kind] ?? words.play.opening,
    stampFor: (result, act) => stampFor(chapter, result, act),
    after: (result) => afterwards(chapter, result),
  });
  if (start === 'play') shown.start();
  return Boolean(wanted);
}

function headOf({ kind, tag, time, author, title, note }) {
  return [
    element('p', { class: 'meta' }, `${words.time(time)} · ${words.authors[author]} · `, element('code', { dir: 'ltr' }, tag)),
    element('h2', {}, title),
    note && element('blockquote', {}, note),
  ].filter(Boolean);
}

function stampFor({ kind, why }, result, act) {
  if (kind === 'refused') return { text: `${words.refused}. ${tellWhy(why)}`, kind: 'gone' };
  return result ? stampOf(result, act.honest) : { text: words.stamp.nothing, kind: 'calm' };
}

// After a robbery the morning comes: what the gang had brought, the lines of the repair, and the way to try them.
function afterwards(chapter, { scenes } = {}) {
  if (chapter.kind !== 'robbery') return chapter.diff ? [codeOf(words.codeTitle[chapter.kind], chapter.diff)] : [];
  const brought = scenes.flatMap(({ requests }) => requests).filter((request) => request.do === 'deposit').reduce((sum, { amount }) => sum + amount, 0);
  const lock = chapters.find(({ kind, night }) => kind === 'lock' && night === chapter.night);
  return [
    brought > 0 && element('p', {}, words.brought(words.money(brought))),
    lock && codeOf(words.repairTitle(lock.diff.filter(({ mark }) => mark === '+').length), lock.diff),
    lock && element('a', { class: 'next', href: `#${lock.tag}/play` }, words.repairPlay),
  ].filter(Boolean);
}

addEventListener('hashchange', () => {
  if (open(location.hash) && stageRoot.getBoundingClientRect().top < 0) stageRoot.scrollIntoView({ block: 'start' });
});
// On a phone the log is below the stage: a tap there has to bring the stage back into view.
document.querySelector('.log').addEventListener('click', (event) => {
  if (event.target.closest('a') && matchMedia('(max-width: 900px)').matches) setTimeout(() => stageRoot.scrollIntoView({ block: 'start' }));
});
open(location.hash);
createOwn(document.getElementById('own'), wallets[chapters.at(-1).wallet], own);
