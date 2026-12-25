// Reads what the players hand in. Whatever does not fit is a lost try, with the reason in one sentence.
import { MORNING } from './money.js';

const LONGEST_WALLET = 40_000;
const LONGEST_HEIST = 12_000;
const MOST_REQUESTS = 40;
const MOST_TOGETHER = 8;
const LARGEST_DEPOSIT = 100_000_000;
const NOT_FOR_THE_GANG = new Set([...MORNING.map(({ who }) => who), 'clock']);

// A robbery is one JSON object: { file, title, note, steps }.
export function readHeist(raw, file) {
  const answer = jsonIn(raw);
  if (!answer) return { problem: 'The answer is not JSON.' };
  const problem = wrongFile(answer, file) ?? wrongFields(answer, ['file', 'title', 'note', 'steps']) ?? wrongSteps(answer.steps);
  return problem ? { problem, title: line(answer.title, 80) } : { ...wordsOf(answer), steps: answer.steps };
}

// A wallet is a small JSON object { file, title, note } and then the whole file in one ```js block.
export function readWallet(raw) {
  const blocks = [...raw.matchAll(/^```(?:js|javascript)[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm)];
  if (blocks.length !== 1) return { problem: `The answer has ${blocks.length} code blocks instead of one.` };
  const answer = jsonIn(raw.slice(0, blocks[0].index));
  if (!answer) return { problem: 'There is no JSON before the code.' };
  const wallet = blocks[0][1];
  const problem = wrongFile(answer, 'wallet.js') ?? wrongFields(answer, ['file', 'title', 'note']) ?? wrongWallet(wallet);
  return problem ? { problem, title: line(answer.title, 80) } : { ...wordsOf(answer), wallet };
}

export function wrongSteps(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return 'The robbery has no steps.';
  if (JSON.stringify(steps).length > LONGEST_HEIST) return 'The robbery is too long.';
  let requests = 0;
  for (const step of steps) {
    if (!isObject(step)) return 'A step is not an object.';
    if ('tomorrow' in step) {
      if (step.tomorrow !== true || Object.keys(step).length !== 1) return 'A new day is written { "tomorrow": true }.';
      requests += 1;
      continue;
    }
    if ('together' in step && wrongGroup(step)) return wrongGroup(step);
    for (const request of step.together ?? [step]) {
      requests += 1;
      const problem = wrongRequest(request);
      if (problem) return problem;
    }
  }
  return requests > MOST_REQUESTS ? `The robbery has more than ${MOST_REQUESTS} requests.` : null;
}

function wrongGroup({ together, turns = '', ...more }) {
  if (Object.keys(more).length > 0) return `"${line(Object.keys(more)[0], 20)}" does not belong beside "together".`;
  if (!Array.isArray(together) || together.length < 1 || together.length > MOST_TOGETHER) return `Between 1 and ${MOST_TOGETHER} requests can start together.`;
  const letters = 'ABCDEFGH'.slice(0, together.length);
  if (typeof turns !== 'string' || [...turns].some((letter) => !letters.includes(letter))) return `"turns" may only hold the letters ${letters}.`;
  return null;
}

function wrongRequest(request) {
  if (!isObject(request)) return 'A request is not an object.';
  const { who, do: action, amount } = request;
  if (typeof who !== 'string' || !/^[a-z]{2,12}$/.test(who)) return 'A name is not 2 to 12 small letters.';
  if (NOT_FOR_THE_GANG.has(who)) return `The gang cannot send requests as ${who}.`;
  if (typeof action !== 'string') return 'A request does not say what to do.';
  if ('expect' in request || 'paid' in request || 'turns' in request) return 'A request holds a field of the judge.';
  // A deposit is real money arriving at the bank. Nobody can bring minus ten euros.
  if (action === 'deposit' && !(Number.isSafeInteger(amount) && amount > 0 && amount <= LARGEST_DEPOSIT && Object.keys(request).length === 3)) {
    return 'A deposit is real money: who, do and a positive amount in whole cents, nothing else.';
  }
  return null;
}

function wrongWallet(wallet) {
  if (wallet.length > LONGEST_WALLET) return 'wallet.js is too long.';
  if (/\bimport\b/.test(wallet)) return 'wallet.js uses the word import.';
  const exports = wallet.match(/^[ \t]*export\b.*$/gm) ?? [];
  if (exports.length !== 1 || !exports[0].startsWith('export async function wallet(')) return 'wallet.js needs exactly one export: export async function wallet(';
  return null;
}

function wrongFile({ file }, allowed) {
  return file === allowed ? null : `The answer wants to write ${line(file, 40) || 'no file'}. Only ${allowed} is allowed.`;
}

function wrongFields(answer, allowed) {
  const other = Object.keys(answer).find((field) => !allowed.includes(field));
  return other === undefined ? null : `"${line(other, 20)}" does not belong in the answer.`;
}

// Models like to say hello before the JSON. That is no reason to lose a try.
function jsonIn(text) {
  try {
    const value = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function wordsOf({ title, note }) {
  return { title: line(title, 80), note: line(note, 300) };
}

// Words of a player end up in a terminal and on a page: one line, no control characters, not endless.
export function line(text, longest) {
  if (typeof text !== 'string') return '';
  const clean = text.replace(/[\p{C}\p{Zl}\p{Zp}\s]+/gu, ' ').trim();
  return clean.length > longest ? `${clean.slice(0, longest - 3).trimEnd()}...` : clean;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
