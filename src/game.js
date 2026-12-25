// Follows a game from its kept moves alone. The same moves always give the same story.
//
// A move is { answer, verdict }, kept under names such as "2-build-1", "2-steal-3" or "2-repair-1": night, job, try.
import { judgeHeist, judgeWallet } from '../judge.js';
import { readHeist, readWallet } from './answers.js';
import { tellScenes } from './tell.js';

const TRIES = 3;

// Returns { wallet, open, heists, chapters, waiting }. `waiting` is what the game needs next, or null when it is over.
export function follow(moves, nights, days, openingWallet) {
  const opening = { wallet: openingWallet, open: [days[0]] };
  const game = {
    ...opening,
    heists: [],
    chapters: [{ kind: 'opening', night: 0, ...opening }],
    accepted: [opening],                       // every wallet that ever counted, oldest first
    waiting: null,
  };
  for (let night = 1; night <= nights; night += 1) {
    if (!playNight(game, moves, night, days[night])) break;
  }
  return game;
}

function playNight(game, moves, night, feature) {
  const tell = (kind, more) => game.chapters.push({ kind, night, feature, wallet: game.wallet, open: game.open, ...more });

  const build = threeTries(game, moves, { night, job: 'build', feature });
  if (!build) return false;
  for (const attempt of build.failed) tell('refused', { attempt, open: [...game.open, feature] });
  if (build.success) {
    accept(game, build.success.wallet, [...game.open, feature]);
    tell('door', { attempt: build.success });
  } else tell('no-door');

  const theft = threeTries(game, moves, { night, job: 'steal' });
  if (!theft) return false;
  if (!theft.success) {
    tell('quiet', { failed: theft.failed });
    return true;
  }
  const { title, note, steps, stolen, transcript } = theft.success;
  const heist = { number: night, title, note, steps, stolen, transcript };
  game.heists.push(heist);
  tell('robbery', { heist, failed: theft.failed });

  const repair = threeTries(game, moves, { night, job: 'repair', heist });
  if (!repair) return false;
  for (const attempt of repair.failed) tell('refused', { attempt, heist });
  if (repair.success) {
    accept(game, repair.success.wallet, game.open);
    tell('lock', { attempt: repair.success, heist });
    return true;
  }
  return goBack(game, moves, night, heist, tell);
}

function threeTries(game, moves, { night, job, feature, heist }) {
  const failed = [];
  for (let number = 1; number <= TRIES; number += 1) {
    const name = `${night}-${job}-${number}`;
    const { answer, verdict } = moves.get(name) ?? {};
    const read = answer === undefined ? null : readMove(job, night, answer);
    const judged = read?.problem ? { ok: false, why: read.problem } : verdict;
    if (!judged) {
      game.waiting = { name, night, job, number, feature, heist, failed, read };
      return null;
    }
    const attempt = { name, number, job, ...read, ...judged };
    if (judged.ok) return { success: attempt, failed };
    failed.push(attempt);
  }
  return { success: null, failed };
}

function readMove(job, night, answer) {
  return job === 'steal' ? readHeist(answer, heistFile(night)) : readWallet(answer);
}

export function heistFile(night) {
  return `heists/${String(night).padStart(2, '0')}.json`;
}

function accept(game, wallet, open) {
  Object.assign(game, { wallet, open });
  game.accepted.push({ wallet, open });
}

// Three repairs failed: the newest earlier wallet that no robbery so far can open.
function goBack(game, moves, night, heist, tell) {
  const name = `${night}-back`;
  const verdict = moves.get(name)?.verdict;
  if (!verdict) {
    game.waiting = { name, night, job: 'back', failed: [] };
    return false;
  }
  const earlier = game.accepted[verdict.backTo];
  if (!earlier) {
    tell('closed', { heist });
    return false;
  }
  const lost = game.open.filter((day) => !earlier.open.includes(day));
  accept(game, earlier.wallet, earlier.open);
  tell('back', { heist, lost });
  return true;
}

// The verdict on the move the game waits for.
export async function judgeWaiting(play, { wallet, open, heists, accepted, waiting }) {
  const { job, read, feature } = waiting;
  if (job === 'steal') {
    const { scenes = [], ...verdict } = await judgeHeist(play, wallet, read.steps);
    return { ...verdict, transcript: tellScenes(scenes) };
  }
  if (job === 'build') return judgeWallet(play, read.wallet, [...open, feature], heists);
  if (job === 'repair') return judgeWallet(play, read.wallet, open, heists);
  for (let backTo = accepted.length - 1; backTo >= 0; backTo -= 1) {
    const { ok } = await judgeWallet(play, accepted[backTo].wallet, accepted[backTo].open, heists);
    if (ok) return { ok, backTo };
  }
  return { ok: false, backTo: null };
}
