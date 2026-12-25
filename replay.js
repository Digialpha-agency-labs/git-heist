// Plays the chapter you have checked out again, to the cent:   git checkout night-1-robbery && node replay.js
//
// chapter.json says what this commit is. The robbery is in heists/, the bank it meets is wallet.js.
import { judgeWallet } from './judge.js';
import { MORNING, money } from './src/money.js';
import { loadDays, play, read } from './src/node.js';
import { tellLoot, tellScenes } from './src/tell.js';

const chapter = JSON.parse(read('chapter.json'));
const wallet = read('wallet.js');
const openDays = loadDays().filter(({ name }) => chapter.open.includes(name));
const heists = chapter.heists.map((path) => JSON.parse(read(path)));

console.log(`\n${chapter.subject}\n`);
const asWritten = await ({
  opening: honestDay, door: honestDay, 'no-door': honestDay, back: honestDay, closed: robbery,
  robbery, lock, quiet, refused,
}[chapter.kind])();
console.log(asWritten ? '' : '\nThis is not what the log says.\n');
process.exitCode = asWritten ? 0 : 1;

async function robbery() {
  return (await rob(heists.at(-1))) === chapter.stolen;
}

async function lock() {
  console.log('The same robbery, the morning after:\n');
  return (await rob(heists.at(-1))) <= 0 && honestDay();
}

async function quiet() {
  let stolen = 0;
  for (const attempt of chapter.attempts) {
    console.log(`${attempt.title || 'An answer nobody could read.'}\n`);
    if (attempt.steps) stolen += Math.max(0, await rob(attempt)); else console.log(`${attempt.why}\n`);
  }
  return stolen === 0;
}

async function honestDay() {
  const { ok, why } = await judgeWallet(play, wallet, openDays, heists);
  console.log(ok ? `Every honest customer gets the right answer.${heists.length > 0 ? ` Robberies so far that still work: 0 of ${heists.length}.` : ''}` : why);
  return ok;
}

async function refused() {
  if (!chapter.refused) { console.log(chapter.why); return true; }
  const { ok, why, complaint } = await judgeWallet(play, read(chapter.refused), openDays, heists);
  console.log(`The judge plays the honest day against ${chapter.refused}:\n\n  ${why}`);
  if (complaint?.request) {
    for (const [label, value] of [['request', complaint.request], ['answer', complaint.answer], ['expected', complaint.expect]]) {
      console.log(`  ${label.padEnd(9)} ${JSON.stringify(value)}`);
    }
  }
  return !ok && why === chapter.why;
}

async function rob({ steps }) {
  const { scenes, stolen, vault, broken } = await play(wallet, { morning: MORNING, steps });
  console.log(tellScenes(scenes).join('\n'));
  if (broken) console.log(`\n  ${broken}`);
  if (scenes.length > 0) console.log(`\n  In the vault: ${money(vault)} in the morning, ${money(scenes.at(-1).vault)} at night. ${tellLoot(stolen)}\n`);
  return stolen;
}
