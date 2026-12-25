// Your own robbery against the last wallet: a small form that writes a heist file, and the same judge as in the game.
import { judgeHeist } from '../../judge.js';
import { wrongSteps } from '../answers.js';
import { play } from './bank.js';
import { element } from './dom.js';
import { createStage, stampOf } from './stage.js';
import { tellPerson } from './scene.js';
import { words } from './words.js';

const w = words.own;
const GANG = ['mallory', 'trudy', 'oskar', 'vera'];
const FIELDS = { deposit: ['amount'], send: ['to', 'amount'], 'buy-voucher': ['code', 'amount'], 'use-voucher': ['code'], withdraw: ['amount', 'express'], balance: [] };
const START = [
  { who: 'mallory', do: 'deposit', amount: 100000 },
  { who: 'mallory', do: 'withdraw', amount: 100000 },
  { who: 'mallory', do: 'withdraw', amount: 100000, express: true, same: true },
];

// `doors` are the sentences that told the Guard what to build, so they also say how to ask for it.
export function createOwn(root, wallet, { lead, doors }) {
  const rows = element('div', { class: 'rows' });
  const file = element('textarea', { rows: 9, dir: 'ltr', spellcheck: 'false', 'aria-label': w.file });
  const verdict = element('p', { class: 'verdict', role: 'status' });
  const stageRoot = element('article', { class: 'stage', hidden: true });
  const stage = createStage(stageRoot);
  const write = () => { file.value = JSON.stringify({ steps: stepsOf([...rows.children].map((row) => row.read())) }, null, 1); };
  const add = (request) => { rows.append(rowOf(request, write)); write(); };

  const run = async () => {
    verdict.textContent = '';
    let steps;
    try { ({ steps } = JSON.parse(file.value)); } catch { verdict.textContent = w.badJson; return; }
    const problem = wrongSteps(steps);
    if (problem) { verdict.textContent = problem; return; }
    const { ok } = await judgeHeist(play, wallet, steps);
    stageRoot.hidden = false;
    await stage.show({
      head: [element('h2', {}, w.title2)], acts: [{ steps }], wallet, playLabel: words.again,
      stampFor: (result) => stampOf(result, false),
      after: () => [element('p', { class: 'verdict' }, ok ? w.won : w.lost), ok && element('button', { type: 'button', class: 'plain', onclick: () => save(file.value) }, w.save)].filter(Boolean),
    }).start();
  };

  root.replaceChildren(element('h2', {}, w.title), element('p', {}, lead), rows,
    element('div', { class: 'controls' }, element('button', { type: 'button', class: 'play', onclick: run }, w.run),
      element('button', { type: 'button', class: 'plain', onclick: () => add({ who: 'trudy', do: 'send', to: 'mallory', amount: 100000 }) }, w.add)),
    verdict, element('details', {}, element('summary', {}, w.file), file,
      element('p', {}, w.doors), element('ul', { class: 'doors', dir: 'ltr', lang: 'en' }, doors.map((each) => element('li', {}, each)))), stageRoot);
  START.forEach(add);
}

function rowOf(request, changed) {
  const select = (label, options, value) => element('select', { 'aria-label': label }, options.map(([key, text]) => element('option', { value: key, selected: key === value }, text)));
  const input = (label, value, attributes) => element('input', { 'aria-label': label, placeholder: label, value: value ?? '', ...attributes });
  const tick = (label, on) => { const box = element('input', { type: 'checkbox', checked: Boolean(on) }); return { box, root: element('label', {}, box, label) }; };
  const who = select(w.who, GANG.map((name) => [name, tellPerson(name)]), request.who);
  const action = select(w.what, Object.entries(w.actions), request.do);
  const express = tick(w.express, request.express);
  const fields = {
    to: select(w.to, ['mallory', 'trudy', 'oskar', 'vera', 'anna', 'ben', 'greta'].map((name) => [name, tellPerson(name)]), request.to ?? 'anna'),
    code: input(w.code, request.code ?? 'roses', { maxlength: 20, dir: 'ltr' }),
    amount: input(w.amount, request.amount === undefined ? '1000' : String(request.amount / 100), { inputmode: 'text', dir: 'ltr', class: 'amount' }),
    express: express.root,
  };
  const same = tick(w.same, request.same);
  const row = element('div', { class: 'row' }, who, action, Object.values(fields), same.root,
    element('button', { type: 'button', class: 'remove', 'aria-label': w.remove, onclick: () => { row.remove(); changed(); } }, '×'));
  const fit = () => { for (const [name, field] of Object.entries(fields)) field.hidden = !FIELDS[action.value].includes(name); };
  row.addEventListener('input', () => { fit(); changed(); });
  row.read = () => {
    const values = { to: fields.to.value, code: fields.code.value, amount: centsOf(fields.amount.value), express: express.box.checked || undefined };
    return { same: same.box.checked, request: { who: who.value, do: action.value, ...Object.fromEntries(FIELDS[action.value].map((name) => [name, values[name]])) } };
  };
  fit();
  return row;
}

function stepsOf(rows) {
  const groups = [];
  for (const { same, request } of rows) {
    if (same && groups.length > 0) groups.at(-1).push(request);
    else groups.push([request]);
  }
  return groups.map((group) => (group.length > 1 ? { together: group } : group[0]));
}

// "12.5" is 1250 cents. What is no number goes to the bank as it is: that may be the trick.
function centsOf(text) {
  const euros = Number(text);
  return text.trim() === '' || Number.isNaN(euros) || !Number.isFinite(euros) ? text : Number((euros * 100).toFixed(6));
}

function save(text) {
  const address = URL.createObjectURL(new Blob([`${text}\n`], { type: 'application/json' }));
  element('a', { href: address, download: 'my-heist.json' }).click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}
