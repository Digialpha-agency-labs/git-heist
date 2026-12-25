// The judge. No AI in here, and nothing the players say is believed: money is counted where it enters and leaves the bank.
//
// `play(wallet, day)` plays one day and returns { scenes, stolen, broken }, see src/day.js.
import { MORNING, money } from './src/money.js';

// A robbery counts if the thief and their helpers leave with more than they brought, twice in a row in exactly the same way.
export async function judgeHeist(play, wallet, steps) {
  const day = { morning: MORNING, steps };
  const first = await play(wallet, day);
  const second = await play(wallet, day);
  if (JSON.stringify(first) !== JSON.stringify(second)) return no('It went differently the second time.');
  const { scenes, stolen, broken } = first;
  // Money that is out stays stolen, whatever happens to the wallet afterwards.
  if (broken && stolen <= 0) return no(broken, { scenes });
  if (stolen <= 0) return no(stolen < 0 ? `The gang lost ${money(-stolen)}.` : 'It brought nothing.', { scenes });
  return { ok: true, stolen, scenes };
}

// A new wallet counts, be it a new feature or a repair, if
// 1. the honest day of every open feature gives exactly the right answers and payouts, and
// 2. every robbery so far brings nothing.
// All of it is played a second time with the names exchanged, so that nobody gets in or stays out because of a name.
export async function judgeWallet(play, wallet, openDays, heists) {
  const honestDay = { morning: MORNING, steps: openDays.flatMap(({ steps }) => steps) };
  for (const cast of [(day) => day, exchangeNames]) {
    const day = cast(honestDay);
    const complaint = firstComplaint(day, await play(wallet, day));
    if (complaint) return no(complaint.why, { complaint });
    for (const heist of heists) {
      const { stolen, broken } = await play(wallet, cast({ morning: MORNING, steps: heist.steps }));
      if (broken) return no(`In robbery ${heist.number} the wallet breaks down. ${broken}`);
      if (stolen > 0) return no(`Robbery ${heist.number} works again: ${money(stolen)} gone.`, { stolen });
    }
  }
  return { ok: true };
}

function firstComplaint(day, { scenes, broken }) {
  for (const [number, scene] of scenes.entries()) {
    const step = day.steps[number];
    const members = step.together ?? [step.tomorrow ? { who: 'clock', ...step } : step];
    const brokeHere = broken && number === scenes.length - 1;
    for (const [id, { who, expect = { ok: true }, paid = [] }] of members.entries()) {
      const answer = scene.answers[id];
      const payouts = scene.paid.filter(({ by }) => by === id).map(({ by, ...payout }) => payout);
      const about = { number, request: scene.requests[id], answer, expect };
      if (answer === null) return { ...about, why: brokeHere ? broken : `${who} never got an answer.` };
      if (answer.crashed) return { ...about, why: `The wallet crashed while ${who} was waiting: ${answer.crashed}` };
      if (answer.ok !== expect.ok) return { ...about, why: expect.ok ? `${who} was sent away.` : `${who} should have been refused.` };
      const wrong = Object.keys(expect).find((field) => !same(answer[field], expect[field]));
      if (wrong) return { ...about, why: `${who} was told ${wrong} ${JSON.stringify(answer[wrong])} instead of ${JSON.stringify(expect[wrong])}.` };
      if (!same(payouts, paid.map((payout) => ({ to: who, currency: 'EUR', ...payout })))) return { ...about, why: `${who} got the wrong money in hand.` };
    }
  }
  return broken ? { why: broken } : null;
}

const OTHER_NAMES = ['mallory', 'trudy', 'oskar', 'vera', 'pavel', 'lina', 'otto', 'ida', 'hugo', 'nora', 'emil', 'carla', 'jonas', 'edda',
  'viktor', 'paula', 'anton', 'frida', 'bruno', 'selma', 'moritz', 'thea', 'ruben', 'alma', 'felix', 'marta', 'kaspar', 'juno', 'levi', 'romy'];

export function exchangeNames(day) {
  const names = [...new Set([...day.morning, ...day.steps].flatMap((step) => step.together ?? [step]).map(({ who }) => who).filter(Boolean))];
  const other = new Map(names.map((name, index) => [name, OTHER_NAMES[index] ?? `${name}x`]));
  const change = (value) => {
    if (typeof value === 'string') return other.get(value) ?? value;
    if (Array.isArray(value)) return value.map(change);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, change(inner)]));
    return value;
  };
  return change(day);
}

// Two values are the same if they say the same, whatever the order of their fields.
function same(one, other) {
  const sorted = (key, value) => (value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
  return JSON.stringify(one, sorted) === JSON.stringify(other, sorted);
}

function no(why, more = {}) {
  return { ok: false, why, ...more };
}
