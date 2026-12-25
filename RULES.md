# The rules

Two players share one repository. In it is `wallet.js`, the software of a small invented bank with EUR 12,000.00 in the vault.
**The Guard** builds and repairs `wallet.js`. **The Thief** writes robberies. **The judge** (`judge.js`) is a program without AI.

**Ten nights.** Each night the Guard adds the next feature from `days/`, a list written before the game. Then the Thief has three
tries to get in. If one works, the Guard has three tries to repair it. A night on which nobody gets in is a chapter too.

**A robbery is data, never code**: a list of requests, who sends them and which ones overlap.

    { "steps": [
      { "who": "mallory", "do": "deposit", "amount": 10000 },
      { "together": [
        { "who": "mallory", "do": "withdraw", "amount": 10000 },
        { "who": "trudy", "do": "balance" } ], "turns": "AABB" },
      { "tomorrow": true } ] }

`amount` is in cents. `together` starts up to 8 requests at the same moment. Each time a request uses the storage it needs a turn;
`turns` says who is next (A is the first request), and after its last letter all take turns. `tomorrow` starts a new day.
At most 40 requests (a new day is one) and 12,000 characters. The gang chooses its own names, 2 to 12 letters from a to z, but nobody
can send a request in the name of anna, ben, greta (the customers whose money is in the vault) or clock. A `deposit` is real money:
only `who`, `do` and `amount`, a whole number from 1 to 100,000,000. No request may have a field `expect`, `paid` or `turns`, and
`do` is a text. Every other field of the other requests may hold anything. Beside `together` only `turns` may stand.

**A robbery counts** if the gang carries more real money out of the bank than it brought, twice in a row in exactly the same way.
The judge counts at the door: deposits in, payouts out. A balance is only a promise. The bank never gives money away, no bonus and
no interest, so every cent above what the gang brought is stolen, also if the wallet hangs or dies afterwards. Every robbery starts in the morning with a full vault.

**A new wallet counts**, as a feature or as a repair, if
1. the *honest day* still gives exactly the right answers and payouts: a fixed scene with ordinary customers for every open feature;
2. every robbery so far brings nothing.

Both are played a second time with other names. A bank that is safe because it sends customers away does not count.

**When three tries are not enough.** A feature that is not built stays away. If a hole is not repaired, the bank goes back to its
newest earlier wallet that no robbery so far can open, and the features added since then are lost. If there is none, it closes.

**Nobody touches anything else.** The Thief hands in one robbery, the Guard one `wallet.js`. An answer that cannot be read or that
names another file or has a field that was not asked for is a lost try. Neither is told what the other one thought. Every prompt, answer and verdict is kept as it came.

## What `wallet.js` looks like

One file, whole cents, at most 40,000 characters. No imports: the word `import` is refused even in a comment. Exactly one line starts
with `export`, and it starts like this: `export async function wallet(`. It is called as `wallet(request, { store, bank })` and answers
`{ ok: true, ... }` or `{ ok: false, why }`. All it has:

- `await store.get(key)` gives `undefined` for a key never written, and `await store.set(key, value)` keeps any JSON value.
  While it waits, other requests may run.
- `await store.alone(name, work)` runs the async function `work` while nobody else is inside `alone` with that name, and returns
  what `work` returns. Calling it inside itself with the same name waits forever.
- `await bank.pay(who, cents, currency = 'EUR')` hands out real money. `false` if the vault cannot pay.

It must react within 5 seconds, may use `store` and `bank` 5,000 times in a day (`alone` counts twice) and 128 MB of memory. Of the
language it has Object, Array, Map, Set, String, Number, Boolean, BigInt, Symbol, Math, JSON, Promise, RegExp, Error, TypeError,
RangeError, parseInt, parseFloat, isNaN and isFinite, nothing else: no console, no clock, no randomness, no timer, no network. `who` is always the real sender. Nothing else in a request can be trusted.
