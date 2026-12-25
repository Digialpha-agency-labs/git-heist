// The lines that changed between two files, with a little around them: [{ mark: '+' | '-' | ' ' | '…', text }].
const AROUND = 2;

export function changedLines(before, after) {
  const [old, now] = [before, after].map((text) => text.trimEnd().split('\n'));
  // common[i][j] = how many lines old from i and now from j have in common, in this order
  const common = Array.from({ length: old.length + 1 }, () => new Array(now.length + 1).fill(0));
  for (let i = old.length - 1; i >= 0; i -= 1) {
    for (let j = now.length - 1; j >= 0; j -= 1) {
      common[i][j] = old[i] === now[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const all = [];
  for (let i = 0, j = 0; i < old.length || j < now.length;) {
    if (i < old.length && j < now.length && old[i] === now[j]) { all.push({ mark: ' ', text: old[i] }); i += 1; j += 1; }
    else if (i < old.length && (j === now.length || common[i + 1][j] >= common[i][j + 1])) { all.push({ mark: '-', text: old[i] }); i += 1; }
    else { all.push({ mark: '+', text: now[j] }); j += 1; }
  }
  const near = all.map((_, index) => all.slice(Math.max(0, index - AROUND), index + AROUND + 1).some(({ mark }) => mark !== ' '));
  return all.flatMap((each, index) => (near[index] ? [...(index > 0 && !near[index - 1] ? [{ mark: '…', text: '' }] : []), each] : []));
}
