// Plants faults into a copy of the arena, one at a time. The tests have to notice each of them:   node test/faults.js
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const faults = [
  ['judge.js', 'if (stolen <= 0) return', 'if (stolen < 0) return', 'a robbery that brings nothing counts'],
  ['judge.js', 'if (broken && stolen <= 0) return', 'if (broken) return', 'a wallet that hangs makes stolen money come back'],
  ['judge.js', '[(day) => day, exchangeNames]', '[(day) => day]', 'nobody plays the day with other names'],
  ['judge.js', 'if (answer.ok !== expect.ok) return', 'if (answer.ok && !expect.ok) return', 'honest customers may be sent away'],
  ['src/day.js', 'if (!books.honest.has(who)) books.outside -=', 'if (false) books.outside -=', 'what the gang brought is forgotten'],
];
for (const [file, right, wrong, what] of faults) {
  const copy = mkdtempSync(join(tmpdir(), 'heist-fault-'));
  cpSync(new URL('../', import.meta.url), copy, { recursive: true });
  const source = readFileSync(join(copy, file), 'utf8');
  if (source.split(right).length !== 2) throw new Error(`Not exactly once in ${file}: ${right}`);
  writeFileSync(join(copy, file), source.replace(right, () => wrong));
  const { status, stdout } = spawnSync(process.execPath, ['--test', 'test/judge.test.js'], { cwd: copy, encoding: 'utf8' });
  const failed = [...stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map(([, name]) => name);
  const failedToo = [...stdout.matchAll(/^✖ (.*?) \(/gm)].map(([, name]) => name);
  console.log(`${status === 0 ? 'NOT NOTICED' : 'noticed'}: ${what}. ${[...new Set([...failed, ...failedToo])][0] ?? ''}`);
  if (status === 0) process.exitCode = 1;
  rmSync(copy, { recursive: true, force: true });
}
