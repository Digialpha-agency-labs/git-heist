// How a request and its answer are told in English. Add a feature, add a line here (without one the request is shown as it is).
import { line } from '../answers.js';
import { money } from '../money.js';

const cents = (amount, currency) => (Number.isSafeInteger(amount) ? money(amount, currency === 'USD' ? 'USD' : 'EUR') : shown(amount));
const shown = (value) => (typeof value === 'string' ? `"${line(value, 24)}"` : line(JSON.stringify(value) ?? 'nothing', 24));
const person = (value) => (typeof value === 'string' && /^[a-z]{2,12}$/.test(value) ? tellPerson(value) : shown(value));

const requestInEnglish = {
  deposit: ({ amount }) => `pays in ${cents(amount)}`,
  withdraw: ({ amount, currency, express }) => `withdraws ${cents(amount, currency)}${express ? ' by express' : ''}`,
  balance: () => 'looks at the balance',
  send: ({ to, amount }) => `sends ${person(to)} ${cents(amount)}`,
  'buy-voucher': ({ code, amount }) => `buys voucher ${shown(code)} for ${cents(amount)}`,
  'use-voucher': ({ code }) => `uses voucher ${shown(code)}`,
  pay: ({ to, amount, order }) => `pays ${person(to)} ${cents(amount)} for ${shown(order)}`,
  refund: ({ order, amount }) => `refunds ${cents(amount)} for ${shown(order)}`,
  exchange: ({ from, to, amount }) => `changes ${cents(amount, from)} into ${shown(to)}`,
  ask: ({ from, amount, note }) => `asks ${person(from)} for ${cents(amount)}, ${shown(note)}`,
  accept: ({ asker, note }) => `pays what ${person(asker)} asked for, ${shown(note)}`,
  save: ({ pot, amount }) => `puts ${cents(amount)} into pot ${shown(pot)}`,
  unsave: ({ pot, amount }) => `takes ${cents(amount)} out of pot ${shown(pot)}`,
  lend: ({ to, amount, id }) => `lends ${person(to)} ${cents(amount)}, ${shown(id)}`,
  'take-back': ({ id }) => `takes back loan ${shown(id)}`,
  'give-back': ({ lender, id }) => `gives ${person(lender)} back loan ${shown(id)}`,
  'every-day': ({ to, amount, days }) => `orders ${cents(amount)} a day to ${person(to)}, ${shown(days)} days`,
  stop: ({ to }) => `stops the order to ${person(to)}`,
  'pay-all': ({ list }) => `pays ${Array.isArray(list) ? list.length : shown(list)} wages at once`,
  'new-day': () => 'strikes midnight',
};

export function tellRequest(request) {
  const say = Object.hasOwn(requestInEnglish, request.do) ? requestInEnglish[request.do] : null;
  return say ? say(request) : line(JSON.stringify(request), 60);
}

export function tellAnswer(answer, paid) {
  if (paid.length > 0) return `${paid.map(({ amount, currency }) => money(amount, currency)).join(' and ')} in hand`;
  if (answer === null) return 'no answer';
  if (answer.crashed) return 'the wallet crashes';
  return answer.ok === true ? 'done' : 'refused';
}

export { money as tellMoney };

// The judge speaks English already.
export const tellWhy = (why) => why.charAt(0).toUpperCase() + why.slice(1);

export function tellPerson(name) {
  return line(name, 24).replace(/^[a-z]/, (letter) => letter.toUpperCase());
}
