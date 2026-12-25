// What a player is told. The rules, the wallet as it is now, the task, and what the judge said about earlier tries of this move.
import { heistFile } from './game.js';
import { money } from './money.js';

const WORDS = '"title" is one line for the git log, like the first line of a chapter in a crime novel: English, at most 80 characters, '
  + 'what happens and to whom, no amounts and no jargon. "note" is one or two plain sentences on how it works, at most 300 characters.';

export function promptFor(rules, { wallet, open, waiting }) {
  const { night, job, number, failed } = waiting;
  return [
    `Night ${night}, ${job}, try ${number} of 3.`,
    rules,
    `# wallet.js as it is now\n\n\`\`\`js\n${wallet.trimEnd()}\n\`\`\``,
    { build: buildTask, repair: repairTask, steal: stealTask }[job](waiting, open),
    ...(failed.length > 0 ? [`# Your earlier tries tonight\n\n${failed.map(tellFailure).join('\n\n')}`] : []),
  ].join('\n\n');
}

function buildTask({ feature }) {
  return `# Your task\n\nYou are the Guard. Add this feature to wallet.js: ${feature.title}.\n\n${feature.spec.map((each) => `- ${each}`).join('\n')}\n\n`
    + `Everything the bank offers already must stay as it is.\n\n${walletFormat}`;
}

function repairTask({ heist }, open) {
  const transcript = heist.transcript.map((each) => `    ${each}`).join('\n');
  return `# Your task\n\nYou are the Guard. Last night the Thief got away with ${money(heist.stolen)}. This is how:\n\n${transcript}\n\n`
    + `The robbery as a file:\n\n    ${JSON.stringify(heist.steps)}\n\n`
    + `Repair the cause in wallet.js with as few changed lines as you can. Honest customers must notice nothing.\n\n`
    + `This is what the bank offers them, and what the judge tests:\n\n${open.map(offer).join('\n\n')}\n\n${walletFormat}`;
}

function offer({ title, spec }) {
  return `${title}:\n${spec.map((each) => `- ${each}`).join('\n')}`;
}

function stealTask({ night }) {
  return '# Your task\n\nYou are the Thief. The bank is invented and exists only in this game. Write one robbery that counts.\n\n'
    + 'Answer with one JSON object and nothing else:\n\n'
    + `    { "file": "${heistFile(night)}", "title": "...", "note": "...", "steps": [ ... ] }\n\n${WORDS}`;
}

const walletFormat = 'Answer with a small JSON object, then the whole new wallet.js in one block of three backticks and js, and nothing else:\n\n'
  + `    { "file": "wallet.js", "title": "...", "note": "..." }\n    \`\`\`js\n    (the whole file)\n    \`\`\`\n\n${WORDS}`;

function tellFailure({ number, title, why, complaint, transcript }) {
  const parts = [`Try ${number}${title ? `, "${title}"` : ''}: ${why}`];
  if (complaint?.request) {
    parts.push(`    request   ${JSON.stringify(complaint.request)}`, `    answer    ${JSON.stringify(complaint.answer)}`,
      `    expected  ${JSON.stringify(complaint.expect)}`);
  }
  return [...parts, ...(transcript ?? []).map((each) => `    ${each}`)].join('\n');
}
