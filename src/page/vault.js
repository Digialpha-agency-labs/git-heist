// The money you can see: one note for every hundred euros, in the vault or in the pocket of the gang.
import { calm, element } from './dom.js';
import { words } from './words.js';

const NOTE = 10000;
const EVENING = 1200000;

export function createVault() {
  const vault = pile(words.vault, 'vault');
  const pocket = pile(words.pocket, 'pocket');
  const root = element('div', { class: 'money' }, vault.root, pocket.root);
  let run = 0;

  const show = (inVault, outside) => {
    run += 1;
    vault.set(inVault, run, () => run);
    pocket.set(outside, run, () => run);
  };

  return {
    root,
    reset() {
      vault.notes.replaceChildren(...Array.from({ length: EVENING / NOTE }, () => element('i')));
      pocket.notes.replaceChildren();
      show(EVENING, 0);
    },
    // Moves as many notes as the numbers ask for. Money that is paid in comes from the street, not from the pocket.
    update(inVault, outside) {
      const leaving = Math.max(0, Math.round(outside / NOTE) - pocket.notes.childElementCount);
      const flying = [...vault.notes.children].slice(vault.notes.childElementCount - leaving);
      const from = flying.map((note) => note.getBoundingClientRect());
      pocket.notes.append(...flying);
      while (vault.notes.childElementCount < Math.round(inVault / NOTE)) vault.notes.append(element('i', { class: 'new' }));
      while (vault.notes.childElementCount > Math.round(inVault / NOTE)) vault.notes.lastElementChild.remove();
      show(inVault, outside);
      if (calm()) return;
      flying.forEach((note, index) => {
        const to = note.getBoundingClientRect();
        note.animate([
          { transform: `translate(${from[index].left - to.left}px, ${from[index].top - to.top}px)` },
          { transform: `translate(${(from[index].left - to.left) / 2}px, ${(from[index].top - to.top) / 2 - 46}px) rotate(${(index % 7) * 9 - 27}deg)` },
          { transform: 'none' },
        ], { duration: 620, delay: index * 14, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'backwards' });
      });
    },
  };
}

function pile(label, name) {
  const amount = element('b', {});
  const notes = element('div', { class: 'notes', 'aria-hidden': 'true' });
  let shown = 0;
  return {
    root: element('div', { class: name }, element('p', {}, element('span', {}, label), amount), notes),
    notes,
    set(cents, run, current) {
      const from = shown;
      const start = performance.now();
      shown = cents;
      const lasts = calm() || from === cents || document.hidden ? 0 : 900;
      const step = (now) => {
        if (current() !== run) return;
        const part = lasts === 0 ? 1 : Math.min(1, Math.max(0, now - start) / lasts);
        amount.textContent = words.money(part === 1 ? cents : Math.round((from + (cents - from) * part) / 100) * 100);
        if (part < 1) requestAnimationFrame(step);
      };
      step(start);
    },
  };
}
