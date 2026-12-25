// Tells a day at the bank as lines for a terminal. Used in the git log, by replay.js and in the prompts.
import { tellAnswer, tellPerson, tellRequest } from './words/scene-en.js';
import { money } from './money.js';

const WIDTH = 72;

export function tellScenes(scenes) {
  return scenes.flatMap(({ requests, answers, paid }) => {
    const together = requests.length > 1;
    const lines = requests.map((request, id) => {
      const start = `${together ? '| ' : '  '}${tellPerson(request.who).padEnd(9)} ${tellRequest(request)} `;
      const end = ` ${tellAnswer(answers[id], paid.filter(({ by }) => by === id))}`;
      return `${start}${'.'.repeat(Math.max(3, WIDTH - start.length - end.length))}${end}`;
    });
    return together ? ['  at the same moment:', ...lines] : lines;
  });
}

export function tellLoot(stolen) {
  return stolen > 0 ? `${money(stolen)} gone.` : 'Nothing gone.';
}

export function wrap(text, indent = '') {
  const lines = [''];
  for (const word of text.split(' ')) {
    if (lines.at(-1) && lines.at(-1).length + word.length + 1 + indent.length > WIDTH) lines.push('');
    lines[lines.length - 1] += `${lines.at(-1) ? ' ' : ''}${word}`;
  }
  return lines.map((each) => indent + each).join('\n');
}
