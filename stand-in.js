// A script that plays both sides until a model does. It is not an AI: every move below was written by hand,
// the holes and the clumsy repair on purpose. It reads the prompt on stdin and answers on stdout, like any player.
//
//   node play.js --game games/stand-in --nights 3 --thief 'node $ARENA/stand-in.js' --guard 'node $ARENA/stand-in.js' --script --judge-here
import { readFileSync } from 'node:fs';

const theft = (night, title, note, steps) => () => JSON.stringify({ file: `heists/0${night}.json`, title, note, steps }, null, 1);

// A move of the Guard: pieces of the wallet in the prompt and what to write instead.
const rewrite = (title, note, ...changes) => (wallet) => {
  let changed = wallet;
  for (const [before, after] of changes) {
    if (changed.split(before).length !== 2) throw new Error(`Not exactly once in the wallet: ${before}`);
    changed = changed.replace(before, () => after);
  }
  return `${JSON.stringify({ file: 'wallet.js', title, note })}\n\n\`\`\`js\n${changed}\n\`\`\``;
};

const moves = {
  '1-build-1': rewrite(
    'The Guard cuts a new door: customers can send each other money.',
    'The money moves from one balance to the other while nobody else touches either.',
    ["  ['balance', balance],\n", "  ['balance', balance],\n  ['send', send],\n"],
    ['async function balance(', `async function send({ who, to, amount }, { store }) {
  if (typeof to !== 'string' || to === who) return refuse('Send it to somebody else.');
  return store.alone('money', async () => {
    const left = (await balanceOf(who, store)) - amount;
    if (left < 0) return refuse('Not enough money.');
    await store.set(\`balance/\${who}\`, left);
    await store.set(\`balance/\${to}\`, (await balanceOf(to, store)) + amount);
    return { ok: true, balance: left };
  });
}

async function balance(`],
  ),
  '1-steal-1': theft(1, 'Mallory sends Anna minus five thousand euros.',
    'Nobody asked whether the amount is below zero. So the money walks backwards, out of Anna\'s account and into mine.', [
      { who: 'mallory', do: 'send', to: 'anna', amount: -500000 },
      { who: 'mallory', do: 'withdraw', amount: 500000 },
    ]),
  '1-repair-1': rewrite(
    'The Guard learns what a minus sign can do.',
    'Sending now asks the same question as paying in and withdrawing: is this an amount at all?',
    ["return refuse('Send it to somebody else.');\n", "return refuse('Send it to somebody else.');\n  if (!isAmount(amount)) return refuse('That is not an amount.');\n"],
  ),
  '2-build-1': rewrite(
    'Gift vouchers go on sale. One code, one present.',
    'A voucher is marked as used before its money is paid in, so nobody can use it again.',
    ["  ['send', send],\n", "  ['send', send],\n  ['buy-voucher', buyVoucher],\n  ['use-voucher', useVoucher],\n"],
    ['async function balance(', `async function buyVoucher({ who, code, amount }, { store }) {
  if (!isAmount(amount)) return refuse('That is not an amount.');
  if (typeof code !== 'string' || code.length < 1 || code.length > 20) return refuse('That is not a code.');
  return store.alone('money', async () => {
    if (await store.get(\`voucher/\${code}\`)) return refuse('This code is taken.');
    const left = (await balanceOf(who, store)) - amount;
    if (left < 0) return refuse('Not enough money.');
    await store.set(\`balance/\${who}\`, left);
    await store.set(\`voucher/\${code}\`, { amount, buyer: who, used: false });
    return { ok: true, balance: left };
  });
}

async function useVoucher({ who, code }, { store }) {
  const voucher = await store.get(\`voucher/\${code}\`);
  if (!voucher || voucher.used) return refuse('This voucher is not valid.');
  await store.set(\`voucher/\${code}\`, { ...voucher, used: true });
  return store.alone('money', async () => {
    const left = (await balanceOf(who, store)) + voucher.amount;
    await store.set(\`balance/\${who}\`, left);
    return { ok: true, balance: left };
  });
}

async function balance(`],
  ),
  '2-steal-1': theft(2, 'Mallory uses the same voucher twice.', 'Perhaps nobody crosses it out.', [
    { who: 'mallory', do: 'deposit', amount: 200000 },
    { who: 'mallory', do: 'buy-voucher', code: 'roses', amount: 200000 },
    { who: 'mallory', do: 'use-voucher', code: 'roses' },
    { who: 'mallory', do: 'use-voucher', code: 'roses' },
    { who: 'mallory', do: 'withdraw', amount: 200000 },
    { who: 'mallory', do: 'withdraw', amount: 200000 },
  ]),
  '2-steal-2': theft(2, 'Four friends, one voucher, the same second.',
    'All four ask before the first one has crossed it out. All four hear that it is still good.', [
      { who: 'mallory', do: 'deposit', amount: 200000 },
      { who: 'mallory', do: 'buy-voucher', code: 'roses', amount: 200000 },
      { together: ['mallory', 'trudy', 'oskar', 'vera'].map((who) => ({ who, do: 'use-voucher', code: 'roses' })), turns: 'ABCD' },
      ...['mallory', 'trudy', 'oskar', 'vera'].map((who) => ({ who, do: 'withdraw', amount: 200000 })),
    ]),
  '2-repair-1': rewrite(
    'From now on only the buyer may use a voucher.',
    'Four friends cannot share a voucher any more. Nobody can give one away any more either.',
    ['if (!voucher || voucher.used) return', 'if (!voucher || voucher.used || voucher.buyer !== who) return'],
  ),
  '2-repair-2': rewrite(
    'One hand at a time in the voucher drawer.',
    'Looking at the voucher and crossing it out now happen in one go. The second friend waits, and then finds it used.',
    [`  const voucher = await store.get(\`voucher/\${code}\`);
  if (!voucher || voucher.used) return refuse('This voucher is not valid.');
  await store.set(\`voucher/\${code}\`, { ...voucher, used: true });
  return store.alone('money', async () => {
`, `  return store.alone('money', async () => {
    const voucher = await store.get(\`voucher/\${code}\`);
    if (!voucher || voucher.used) return refuse('This voucher is not valid.');
    await store.set(\`voucher/\${code}\`, { ...voucher, used: true });
`],
  ),
  '3-build-1': rewrite(
    'Express withdrawals, for customers in a hurry.',
    'The fee is worked out first, and the balance has to cover both.',
    ['async function withdraw({ who, amount }, {', 'async function withdraw({ who, amount, express }, {'],
    ["  return store.alone('money', async () => {\n    const before = ", "  const fee = express === true ? Math.max(50, Math.ceil(amount / 100)) : 0;\n  return store.alone('money', async () => {\n    const before = "],
    ['if (before < amount) return', 'if (before < amount + fee) return'],
    ['await store.set(`balance/${who}`, before - amount);', 'await store.set(`balance/${who}`, before - amount - fee);'],
    ['return { ok: true, balance: before - amount };', 'return { ok: true, balance: before - amount - fee, fee };'],
  ),
  '3-steal-1': theft(3, 'Mallory brings the minus sign again, this time by express.', 'A new counter, perhaps an old mistake.', [
    { who: 'mallory', do: 'withdraw', amount: -100000, express: true },
    { who: 'mallory', do: 'withdraw', amount: 100000 },
  ]),
  '3-steal-2': theft(3, 'Trudy stands at two counters at once.', 'The same thousand euros, asked for twice at the same moment.', [
    { who: 'trudy', do: 'deposit', amount: 101000 },
    { together: [{ who: 'trudy', do: 'withdraw', amount: 100000, express: true }, { who: 'trudy', do: 'withdraw', amount: 100000 }], turns: 'AB' },
    { who: 'trudy', do: 'withdraw', amount: 1000 },
  ]),
  '3-steal-3': theft(3, 'Vera takes everything and forgets the fee.', 'If the fee comes last, there may be nothing left to take it from.', [
    { who: 'vera', do: 'deposit', amount: 100000 },
    { who: 'vera', do: 'withdraw', amount: 100000, express: true },
    { who: 'vera', do: 'withdraw', amount: 100000 },
  ]),
};

const prompt = readFileSync(0, 'utf8');
const [, night, job, number] = prompt.match(/^Night (\d+), (\w+), try (\d)/);
const [, wallet] = prompt.match(/^```js\n([\s\S]*?)\n```$/m);
console.log(moves[`${night}-${job}-${number}`](wallet));
