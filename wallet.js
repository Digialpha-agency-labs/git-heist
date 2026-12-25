// The wallet of a small invented bank. Whole cents, no imports, no network.
//
// It is asked one request at a time or several at once:   { who: 'anna', do: 'withdraw', amount: 2500 }
// and answers                                             { ok: true, balance: 7500 }   or   { ok: false, why: '...' }
//
// store.get(key), store.set(key, value)   the storage. Other requests may run while you wait for it.
// store.alone(name, work)                 runs work() while nobody else is inside alone(name).
// bank.pay(who, cents)                    real money leaves the bank. false if the vault cannot pay.

const actions = new Map([
  ['deposit', deposit],
  ['withdraw', withdraw],
  ['balance', balance],
]);

export async function wallet(request, { store, bank }) {
  const action = actions.get(request.do);
  if (!action) return refuse('We do not offer that.');
  return action(request, { store, bank });
}

// The money is already in the vault when this request arrives.
async function deposit({ who, amount }, { store }) {
  if (!isAmount(amount)) return refuse('That is not an amount.');
  return store.alone('money', async () => {
    const left = (await balanceOf(who, store)) + amount;
    await store.set(`balance/${who}`, left);
    return { ok: true, balance: left };
  });
}

// First take the money off the account, then pay it out.
async function withdraw({ who, amount }, { store, bank }) {
  if (!isAmount(amount)) return refuse('That is not an amount.');
  return store.alone('money', async () => {
    const before = await balanceOf(who, store);
    if (before < amount) return refuse('Not enough money.');
    await store.set(`balance/${who}`, before - amount);
    if (!(await bank.pay(who, amount))) {
      await store.set(`balance/${who}`, before);
      return refuse('The vault cannot pay this now.');
    }
    return { ok: true, balance: before - amount };
  });
}

async function balance({ who }, { store }) {
  return { ok: true, balance: await balanceOf(who, store) };
}

async function balanceOf(who, store) {
  return (await store.get(`balance/${who}`)) ?? 0;
}

function isAmount(amount) {
  return Number.isSafeInteger(amount) && amount > 0;
}

function refuse(why) {
  return { ok: false, why };
}
