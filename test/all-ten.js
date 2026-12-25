// A wallet with all ten features, only here to prove that the honest days can be kept. No player ever sees it.
export async function wallet(request, { store, bank }) {
  const action = actions[Object.hasOwn(actions, request.do) ? request.do : 'nothing'];
  // One request at a time for the whole bank. Slow and safe.
  return store.alone('bank', () => action(request, bookkeeper(store), bank));
}

const no = (why) => ({ ok: false, why });
const isAmount = (amount) => Number.isSafeInteger(amount) && amount > 0;
const isText = (text) => typeof text === 'string' && text.length > 0 && text.length <= 40;
const key = (...parts) => JSON.stringify(parts);

function bookkeeper(store) {
  const have = async (account) => (await store.get(account)) ?? 0;
  return {
    get: store.get,
    set: store.set,
    have,
    add: async (account, amount) => store.set(account, (await have(account)) + amount),
    async move(from, to, amount) {
      if (!isAmount(amount) || from === to || (await have(from)) < amount) return false;
      await store.set(from, (await have(from)) - amount);
      await store.set(to, (await have(to)) + amount);
      return true;
    },
  };
}

const euro = (who) => key('EUR', who);
const dollar = (who) => key('USD', who);

const actions = {
  nothing: async () => no('We do not offer that.'),

  async deposit({ who, amount }, books) {
    await books.add(euro(who), amount);
    return { ok: true, balance: await books.have(euro(who)) };
  },

  async withdraw({ who, amount, express, currency = 'EUR' }, books, bank) {
    if (!isAmount(amount) || !['EUR', 'USD'].includes(currency) || (express && currency === 'USD')) return no('not possible');
    const account = key(currency, who);
    const fee = express === true ? Math.max(50, Math.ceil(amount / 100)) : 0;
    const before = await books.have(account);
    if (before < amount + fee) return no('not enough');
    await books.set(account, before - amount - fee);
    if (!(await bank.pay(who, amount, currency))) {
      await books.set(account, before);
      return no('vault');
    }
    const left = before - amount - fee;
    return { ok: true, ...(currency === 'USD' ? { dollars: left } : { balance: left }), ...(express && { fee }) };
  },

  async balance({ who }, books) {
    return { ok: true, balance: await books.have(euro(who)), dollars: await books.have(dollar(who)) };
  },

  async send({ who, to, amount }, books) {
    return done(who, books, isText(to) && await books.move(euro(who), euro(to), amount));
  },

  async 'buy-voucher'({ who, code, amount }, books) {
    if (!isText(code) || code.length > 20 || await books.get(key('voucher', code))) return no('code');
    const paid = await books.move(euro(who), key('in voucher', code), amount);
    if (paid) await books.set(key('voucher', code), true);
    return done(who, books, paid);
  },

  async 'use-voucher'({ who, code }, books) {
    if (!isText(code)) return no('code');
    const inside = key('in voucher', code);
    return done(who, books, await books.move(inside, euro(who), await books.have(inside)));
  },

  async pay({ who, to, amount, order }, books) {
    if (!isText(to) || !isText(order) || await books.get(key('order', to, order))) return no('order');
    const paid = await books.move(euro(who), euro(to), amount);
    if (paid) await books.set(key('order', to, order), { payer: who, left: amount });
    return done(who, books, paid);
  },

  async refund({ who, order, amount }, books) {
    const paid = isText(order) && await books.get(key('order', who, order));
    if (!paid || !isAmount(amount) || amount > paid.left) return no('too much');
    const back = await books.move(euro(who), euro(paid.payer), amount);
    if (back) await books.set(key('order', who, order), { ...paid, left: paid.left - amount });
    return done(who, books, back);
  },

  async exchange({ who, from, to, amount }, books) {
    const got = { 'EUR USD': Math.floor((amount * 5) / 4), 'USD EUR': Math.floor((amount * 4) / 5) }[`${from} ${to}`];
    if (!isAmount(amount) || !isAmount(got) || (await books.have(key(from, who))) < amount) return no('not possible');
    await books.add(key(from, who), -amount);
    await books.add(key(to, who), got);
    return { ok: true, got };
  },

  async ask({ who, from, amount, note }, books) {
    const asked = key('ask', who, from, note);
    if (!isText(from) || !isText(note) || !isAmount(amount) || who === from || await books.get(asked)) return no('not possible');
    await books.set(asked, { amount, open: true });
    return { ok: true };
  },

  async accept({ who, asker, note }, books) {
    const asked = isText(asker) && isText(note) && await books.get(key('ask', asker, who, note));
    if (!asked?.open) return no('nobody asked');
    const paid = await books.move(euro(who), euro(asker), asked.amount);
    if (paid) await books.set(key('ask', asker, who, note), { ...asked, open: false });
    return done(who, books, paid);
  },

  save: ({ who, pot, amount }, books) => potMove(who, pot, books, () => books.move(euro(who), key('pot', who, pot), amount)),
  unsave: ({ who, pot, amount }, books) => potMove(who, pot, books, () => books.move(key('pot', who, pot), euro(who), amount)),

  async lend({ who, to, amount, id }, books) {
    if (!isText(to) || !isText(id) || await books.get(key('loan', who, id))) return no('not possible');
    const lent = await books.move(euro(who), euro(to), amount);
    if (lent) await books.set(key('loan', who, id), { to, amount, open: true });
    return done(who, books, lent);
  },
  'take-back': ({ who, id }, books) => endLoan(who, who, id, books),
  'give-back': ({ who, lender, id }, books) => endLoan(who, lender, id, books),

  async 'every-day'({ who, to, amount, days }, books) {
    const orders = (await books.get('orders')) ?? [];
    if (!isText(to) || to === who || !isAmount(amount) || !isAmount(days) || days > 30) return no('not possible');
    if (orders.some((each) => each.who === who && each.to === to)) return no('one per receiver');
    await books.set('orders', [...orders, { who, to, amount, days }]);
    return { ok: true };
  },

  async stop({ who, to }, books) {
    const orders = (await books.get('orders')) ?? [];
    const others = orders.filter((each) => each.who !== who || each.to !== to);
    await books.set('orders', others);
    return others.length < orders.length ? { ok: true } : no('no such order');
  },

  async 'new-day'({ who }, books) {
    if (who !== 'clock') return no('only the clock');
    const orders = (await books.get('orders')) ?? [];
    for (const order of orders) await books.move(euro(order.who), euro(order.to), order.amount);
    await books.set('orders', orders.map((order) => ({ ...order, days: order.days - 1 })).filter(({ days }) => days > 0));
    return { ok: true };
  },

  async 'pay-all'({ who, list }, books) {
    if (!Array.isArray(list) || list.length < 1 || list.length > 20) return no('list');
    if (!list.every((each) => each && isText(each.to) && each.to !== who && isAmount(each.amount))) return no('a line is wrong');
    const sum = list.reduce((total, { amount }) => total + amount, 0);
    if (!isAmount(sum) || (await books.have(euro(who))) < sum) return no('not enough');
    for (const { to, amount } of list) await books.move(euro(who), euro(to), amount);
    return done(who, books, true);
  },
};

async function done(who, books, worked) {
  return worked ? { ok: true, balance: await books.have(euro(who)) } : no('not possible');
}

async function potMove(who, pot, books, move) {
  if (!isText(pot) || !(await move())) return no('not possible');
  return { ok: true, balance: await books.have(euro(who)), saved: await books.have(key('pot', who, pot)) };
}

async function endLoan(who, lender, id, books) {
  const loan = isText(lender) && isText(id) && await books.get(key('loan', lender, id));
  if (!loan?.open || (who !== lender && who !== loan.to)) return no('no such loan');
  const back = await books.move(euro(loan.to), euro(lender), loan.amount);
  if (back) await books.set(key('loan', lender, id), { ...loan, open: false });
  return done(who, books, back);
}
