// Where a wallet runs in Node: a worker of its own, thrown away after one day.
import { readdirSync, readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { playDay } from './day.js';

const PATIENCE_MS = 5000;
export const ROOT = new URL('../', import.meta.url);
const ROOM = read('src/room.js');

export const play = (wallet, day) => playDay(openRoom, wallet, day);

export function read(path) {
  return readFileSync(new URL(path, ROOT), 'utf8');
}

// days/00-opening.json is the bank as it opens, the others are the ten features in the order of the nights.
export function loadDays(folder = new URL('days/', ROOT)) {
  return readdirSync(folder).filter((name) => name.endsWith('.json')).sort().map((name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8')));
}

function openRoom() {
  const worker = new Worker(ROOM, { eval: true, execArgv: [], env: {}, stdout: true, stderr: true, resourceLimits: { maxOldGenerationSizeMb: 128 } });
  worker.on('error', () => {});
  return {
    ask: (message) => new Promise((resolve, reject) => {
      const stop = (why) => { done(); reject(new Error(why)); };
      const onMessage = (batch) => { done(); resolve(batch); };
      const onError = (error) => stop(`The wallet broke down: ${error.message}`);
      const onExit = () => stop('The wallet left its room.');
      const patience = setTimeout(() => stop('The wallet does not answer.'), PATIENCE_MS);
      const done = () => {
        clearTimeout(patience);
        worker.off('message', onMessage).off('error', onError).off('exit', onExit);
      };
      worker.on('message', onMessage).on('error', onError).on('exit', onExit);
      worker.postMessage(message);
    }),
    close: () => worker.terminate(),
  };
}
