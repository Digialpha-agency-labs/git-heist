// Plays one day at the bank and counts the money. Knows no files and no page: `openRoom` says where the wallet runs.
import { inFifths, isCurrency, toEuroCents } from './money.js';

const MOST_CALLS = 5000;   // a wallet that asks the storage more often than this in one day is running in circles
const LETTERS = 'ABCDEFGH';

// day = { morning: [requests], steps: [request | { together: [requests], turns: 'ABAB' } | { tomorrow: true }] }
//
// `stolen` is counted here and never asked from the wallet: what the bank really paid to people who are not
// customers of the morning, less what those people really brought. A balance in the wallet is only a promise.
export async function playDay(openRoom, wallet, { morning, steps }) {
  const books = { vault: 0, outside: 0, honest: new Set(morning.map(({ who }) => who)), store: new Map(), locks: new Map(), calls: 0 };
  const result = { scenes: [], stolen: 0, broken: null };
  const room = openRoom();
  try {
    unbroken(await room.ask({ source: wallet }));
    for (const step of morning) {
      const [answer] = (await playScene(room, books, step)).answers;
      if (answer?.ok !== true) throw new Error(`${step.who} could not even pay in.`);
    }
    result.vault = toEuroCents(books.vault);
    for (const step of steps) await playScene(room, books, step, result.scenes);
  } catch (error) {
    result.broken = error.message;
  } finally {
    room.close();
  }
  result.stolen = toEuroCents(books.outside);
  return result;
}

// The scene goes into the book before it is played: if the wallet breaks down in the middle, what happened until then stays.
async function playScene(room, books, step, book = []) {
  const requests = requestsOf(step);
  const scene = { requests, answers: requests.map(() => null), paid: [], calls: [], vault: toEuroCents(books.vault), gone: toEuroCents(books.outside) };
  const count = () => { scene.vault = toEuroCents(books.vault); scene.gone = toEuroCents(books.outside); };
  book.push(scene);
  const wanted = requests.map(() => []);       // for each request the calls that wait for their turn

  const note = (batch) => {
    for (const event of unbroken(batch)) {
      if ('answer' in event) scene.answers[event.id] = event.answer;
      else wanted[event.id].push(event);
    }
  };

  for (const [id, request] of requests.entries()) {
    if (request.do === 'deposit') bringMoney(books, request);
    count();
    note(await room.ask({ begin: id, request }));
  }

  const turns = [...(step.turns ?? '')].map((letter) => LETTERS.indexOf(letter));
  for (let turn = 0; ; turn += 1) {
    const id = whoseTurn(books, wanted, turns, turn);
    if (id === null) break;                    // all have answered, or wait for a lock that nobody opens
    const { call, kind, args } = wanted[id].shift();
    books.calls += 1;
    if (books.calls > MOST_CALLS) throw new Error('The wallet runs in circles.');
    scene.calls.push({ by: id, kind, key: kind === 'pay' ? null : args[0] });
    const handed = serve(books, scene, id, kind, args);
    count();
    note(await room.ask({ resume: call, value: handed }));
  }
  return scene;
}

function requestsOf(step) {
  if (step.tomorrow) return [{ who: 'clock', do: 'new-day' }];
  return (step.together ?? [step]).map(({ expect, paid, turns, ...request }) => request);
}

// The file says who gets the storage next. After its last letter everybody gets it in turn.
function whoseTurn({ locks }, wanted, turns, turn) {
  const first = turn < turns.length ? turns[turn] : (turn - turns.length) % wanted.length;
  for (let step = 0; step < wanted.length; step += 1) {
    const id = (first + step) % wanted.length;
    const next = wanted[id].findIndex(({ kind, args }) => kind !== 'lock' || !locks.has(args[0]));
    if (next > 0) wanted[id].unshift(...wanted[id].splice(next, 1));
    if (next >= 0) return id;
  }
  return null;
}

function serve(books, scene, id, kind, args) {
  const [key, value] = args;
  if (kind === 'get') return books.store.get(key);
  if (kind === 'set') books.store.set(key, value);
  if (kind === 'lock') books.locks.set(key, id);
  if (kind === 'unlock') books.locks.delete(key);
  if (kind === 'pay') return payOut(books, scene, id, args);
  return undefined;
}

function bringMoney(books, { who, amount }) {
  books.vault += inFifths(amount, 'EUR');
  if (!books.honest.has(who)) books.outside -= inFifths(amount, 'EUR');
}

function payOut(books, scene, by, [to, amount, currency]) {
  if (typeof to !== 'string' || !Number.isSafeInteger(amount) || amount <= 0 || !isCurrency(currency)) return false;
  if (inFifths(amount, currency) > books.vault) return false;
  books.vault -= inFifths(amount, currency);
  if (!books.honest.has(to)) books.outside += inFifths(amount, currency);
  scene.paid.push({ by, to, amount, currency });
  return true;
}

function unbroken(batch) {
  const trouble = batch.find(({ broken }) => broken);
  if (trouble) throw new Error(trouble.broken);
  return batch;
}
