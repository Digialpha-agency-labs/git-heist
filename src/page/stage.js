// The stage: one chapter, its scene line by line, the money that moves, and the code that changed.
import { MORNING } from '../money.js';
import { tellAnswer, tellPerson, tellRequest, tellWhy } from './scene.js';
import { play } from './bank.js';
import { calm, element, pause } from './dom.js';
import { createVault } from './vault.js';
import { words } from './words.js';

// chapter = { head: [nodes], acts: [{ title, note, steps, honest }], wallet, playLabel, stampFor(result), after(result) }
export function createStage(root) {
  let current = 0;           // a new chapter or a new play stops whatever still runs

  function show(chapter) {
    current += 1;
    const vault = createVault();
    const scene = element('div', { class: 'scene' });
    const stamp = element('p', { class: 'stamp', role: 'status' });
    const after = element('div', { class: 'after' });
    const button = element('button', { type: 'button', class: 'play' }, chapter.playLabel);
    if (chapter.acts.length === 0) {           // nothing that could be played was handed in
      const { text, kind } = chapter.stampFor();
      stamp.textContent = text;
      stamp.className = `stamp ${kind}`;
      root.replaceChildren(...chapter.head, element('div', { class: 'controls' }, stamp), ...chapter.after());
      return { start() {} };
    }
    let act = chapter.acts.at(-1);              // of three attempts the last one gave the night its title
    let shown = [];

    const prepare = () => {
      vault.reset();
      stamp.className = 'stamp';
      stamp.textContent = '';
      after.replaceChildren();
      shown = act.steps.map((step) => sceneOf(step));
      scene.replaceChildren(...(act.title ? [element('p', { class: 'act' }, element('b', {}, act.title), ' ', act.note)] : []), ...shown.map(({ root: each }) => each));
    };

    const start = async () => {
      current += 1;
      const mine = current;
      button.disabled = true;
      button.textContent = words.playing;
      prepare();
      const result = await play(chapter.wallet, { morning: MORNING, steps: act.steps });
      const beat = calm() ? 0 : result.scenes.length > 8 ? 330 : 750;
      for (const [index, each] of result.scenes.entries()) {
        shown[index].start();
        await pause(beat * 0.5);
        if (mine !== current) return;
        shown[index].finish(each);
        vault.update(each.vault, Math.max(0, act.honest ? 0 : paidOut(result.scenes, index)));
        const flies = !act.honest && each.paid.length > 0;
        await pause(flies ? beat * 1.6 : beat * 0.6);
        if (mine !== current) return;
      }
      const { text, kind } = chapter.stampFor(result, act);
      stamp.textContent = text;
      stamp.className = `stamp ${kind}`;
      after.replaceChildren(...chapter.after(result));
      button.disabled = false;
      button.textContent = words.again;
    };

    button.addEventListener('click', start);
    const choice = chapter.acts.length > 1 && element('div', { class: 'acts' }, chapter.acts.map((each, index) => element('button', {
      type: 'button', 'aria-pressed': String(each === act),
      onclick: (event) => {
        act = each;
        for (const other of event.currentTarget.parentElement.children) other.setAttribute('aria-pressed', String(other === event.currentTarget));
        start();
      },
    }, words.attempt(index + 1))));
    prepare();
    root.replaceChildren(...chapter.head, vault.root, element('div', { class: 'controls' }, button, choice, stamp), scene, after);
    return { start };
  }

  return { show };
}

// Everything the gang carried out so far. What it paid in before is told beside the stamp.
function paidOut(scenes, last) {
  const everybody = scenes.slice(0, last + 1).flatMap(({ paid }) => paid);
  return everybody.reduce((sum, { amount, currency }) => sum + (currency === 'USD' ? Math.floor(amount * 0.8) : amount), 0);
}

function sceneOf(step) {
  const requests = step.tomorrow ? [{ who: 'clock', do: 'new-day' }] : (step.together ?? [step]).map(({ expect, paid, ...request }) => request);
  const lines = requests.map((request) => {
    const answer = element('span', { class: 'answer' });
    return { answer, root: element('li', {}, element('b', {}, tellPerson(request.who)), element('span', { class: 'does' }, tellRequest(request)), answer) };
  });
  const together = requests.length > 1;
  const lanes = element('div', { class: 'lanes' });
  const root = element('div', { class: together ? 'step together' : 'step' }, together && element('p', { class: 'moment' }, words.together),
    element('ol', {}, lines.map((each) => each.root)), together && lanes);
  return {
    root,
    start: () => root.classList.add('now'),
    finish({ answers, paid, calls }) {
      root.classList.replace('now', 'done');
      lines.forEach(({ answer, root: item }, id) => {
        const mine = paid.filter(({ by }) => by === id);
        answer.textContent = tellAnswer(answers[id], mine);
        item.className = mine.length > 0 ? 'cash' : answers[id]?.ok ? 'fine' : 'no';
      });
      if (together) lanes.replaceChildren(...lanesOf(requests, calls));
    },
  };
}

// Who used the storage when, one column per turn. Here you see why two requests get in each other's way.
function lanesOf(requests, calls) {
  const kinds = { get: 'read', set: 'write', pay: 'write' };
  const rows = requests.map(({ who }, id) => {
    let alone = false;
    const cells = calls.map(({ by, kind }) => {
      if (by === id && kind === 'lock') alone = true;
      const cell = element('i', { class: [alone && 'alone', by === id && kinds[kind]].filter(Boolean).join(' ') });
      if (by === id && kind === 'unlock') alone = false;
      return cell;
    });
    return element('div', { class: 'lane' }, element('span', {}, tellPerson(who)), element('div', { style: `--turns:${calls.length}` }, cells));
  });
  const legend = element('p', { class: 'legend' }, Object.entries(words.lanes).map(([kind, text]) => element('span', {}, element('i', { class: kind }), text)));
  return [...rows, legend];
}

// Money that is out is gone, also when the wallet breaks down afterwards.
export function stampOf({ stolen, broken }, honest) {
  if (!honest && stolen > 0) return { text: words.stamp.gone(words.money(stolen)), kind: 'gone' };
  if (broken) return { text: `${words.stamp.broken} ${tellWhy(broken)}`, kind: 'gone' };
  return { text: honest ? words.stamp.served : words.stamp.nothing, kind: 'calm' };
}

export function codeOf(title, diff) {
  return element('div', { class: 'code' }, element('h3', {}, title),
    element('pre', { dir: 'ltr', tabindex: '0' }, diff.map(({ mark, text }) => element('span', { class: { '+': 'plus', '-': 'minus', '…': 'gap' }[mark] ?? '' }, `${mark} ${text}\n`))));
}
