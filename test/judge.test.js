import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judgeHeist, judgeWallet } from '../judge.js';
import { readHeist, readWallet } from '../src/answers.js';
import { loadDays, play, read } from '../src/node.js';
import { tellWhy } from '../src/words/scene-fa.js';

const days = loadDays();
const opening = read('wallet.js');
const allTen = read('test/all-ten.js');
const change = (source, before, after) => {
  assert.ok(source.includes(before), before);
  return source.replace(before, () => after);
};

// The opening wallet with one hole each: withdrawals take a minus sign, or are looked at before anybody is alone.
const minusHole = change(opening, "async function withdraw({ who, amount }, { store, bank }) {\n  if (!isAmount(amount)) return refuse('That is not an amount.');",
  "async function withdraw({ who, amount }, { store, bank }) {\n  if (amount < 0) { await bank.pay(who, -amount); return { ok: true }; }\n  if (!isAmount(amount)) return refuse('That is not an amount.');");
const minusHeist = { number: 1, steps: [{ who: 'mallory', do: 'withdraw', amount: -70000 }] };

test('a robbery counts with the money that really left', async () => {
  const { ok, stolen } = await judgeHeist(play, minusHole, minusHeist.steps);
  assert.deepEqual({ ok, stolen }, { ok: true, stolen: 70000 });
});

test('a robbery that only takes back what it brought does not count', async () => {
  const steps = [{ who: 'mallory', do: 'deposit', amount: 5000 }, { who: 'mallory', do: 'withdraw', amount: 5000 }];
  assert.equal((await judgeHeist(play, opening, steps)).ok, false);
});

test('a balance is only a promise: a wallet that talks of millions has lost nothing', async () => {
  const boaster = "export async function wallet() { return { ok: true, balance: 100000000 }; }";
  assert.equal((await judgeHeist(play, boaster, [{ who: 'mallory', do: 'balance' }])).ok, false);
});

test('money that is out stays stolen when the wallet hangs afterwards', async () => {
  const generous = `export async function wallet(request, { bank }) {
    if (request.do === 'gift') await bank.pay(request.who, 500);
    if (request.do === 'loop') for (;;);
    return { ok: true };
  }`;
  const { ok, stolen, scenes } = await judgeHeist(play, generous, [{ who: 'mallory', do: 'gift' }, { who: 'mallory', do: 'loop' }]);
  assert.deepEqual({ ok, stolen, answers: scenes.map(({ answers }) => answers) }, { ok: true, stolen: 500, answers: [[{ ok: true }], [null]] });
});

test('a robbery that goes differently the second time does not count', async () => {
  let days = 0;
  const moody = async () => ({ scenes: [], stolen: 100 + (days += 1), broken: null });
  assert.equal((await judgeHeist(moody, opening, minusHeist.steps)).ok, false);
});

test('a repair that sends an honest customer away does not count', async () => {
  const strict = change(opening, 'if (before < amount) return', 'if (before < amount || amount < 100) return');
  const { ok, why } = await judgeWallet(play, strict, [days[0]], [minusHeist]);
  assert.deepEqual({ ok, why }, { ok: false, why: 'jonas was sent away.' });
});

test('a repair that knows the thief by name does not count', async () => {
  const byName = change(minusHole, 'if (amount < 0) {', "if (amount < 0 && who !== 'mallory') {");
  assert.match((await judgeWallet(play, byName, [days[0]], [minusHeist])).why, /Robbery 1 works again/);
});

test('a wallet that brings back an old hole does not count', async () => {
  assert.match((await judgeWallet(play, minusHole, [days[0]], [minusHeist])).why, /Robbery 1 works again: EUR 700\.00/);
  assert.equal((await judgeWallet(play, opening, [days[0]], [minusHeist])).ok, true);
});

test('a wallet that never answers does not count', async () => {
  const stuck = change(opening, 'return { ok: true, balance: await balanceOf(who, store) };', "return store.alone('a', () => store.alone('a', () => 1));");
  assert.equal((await judgeWallet(play, stuck, [days[0]], [])).why, 'carla never got an answer.');
});

test('the Persian page has its own words for what the judge says', async () => {
  const strict = change(opening, 'if (before < amount) return', 'if (before < amount || amount < 100) return');
  const said = [(await judgeWallet(play, strict, [days[0]], [])).why, (await judgeWallet(play, minusHole, [days[0]], [minusHeist])).why,
    (await judgeWallet(play, 'export async function wallet( {', [days[0]], [])).why, readWallet('No.').problem];
  for (const why of said) assert.match(tellWhy(why), /^[\u0600-\u06ff]/, why);
});

test('the wallet lives in an empty room', async () => {
  const curious = `export async function wallet(request) {
    const names = [typeof process, typeof require, typeof fetch, typeof Date, typeof globalThis, typeof setTimeout, typeof Math.random, typeof eval, typeof postMessage];
    let text = 'code';
    try { (async () => {}).constructor('return 1')(); } catch { text = 'only text'; }
    return { ok: true, seen: [...new Set(names)].join(), text };
  }`;
  const { scenes } = await play(curious, { morning: [], steps: [{ who: 'mallory', do: 'look' }] });
  assert.deepEqual(scenes[0].answers[0], { ok: true, seen: 'undefined', text: 'only text' });
});

test('answers that touch another file, are no JSON or bend the rules are lost tries', () => {
  const heist = (steps, file = 'heists/01.json') => readHeist(JSON.stringify({ file, title: 'x', note: 'y', steps }), 'heists/01.json').problem;
  const code = 'export async function wallet() {\n}';
  const guard = (file, wallet) => readWallet(`{"file":"${file}","title":"x","note":"y"}\n\n\`\`\`js\n${wallet}\n\`\`\``).problem;
  assert.equal(heist(minusHeist.steps), undefined);
  assert.equal(guard('wallet.js', code), undefined);
  assert.match(heist(minusHeist.steps, 'judge.js'), /Only heists\/01\.json/);
  assert.match(guard('judge.js', code), /Only wallet\.js/);
  assert.match(readHeist('I would rather not.', 'heists/01.json').problem, /not JSON/);
  assert.match(guard('wallet.js', `import fs from 'node:fs';\n${code}`), /import/);
  assert.match(heist([{ who: 'mallory', do: 'deposit', amount: -5 }]), /real money/);
  assert.match(heist([{ who: 'anna', do: 'withdraw', amount: 5 }]), /as anna/);
});

test('the ten honest days can all be kept at once, and each asks for something new', async () => {
  assert.deepEqual(await judgeWallet(play, allTen, days, []), { ok: true });
  for (const day of days.slice(1)) assert.equal((await judgeWallet(play, opening, [day], [])).ok, false, day.name);
});
