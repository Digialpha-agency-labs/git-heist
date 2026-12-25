// element('p', { class: 'note' }, 'text', child, ...). Texts go in as text, never as HTML.
export function element(name, attributes = {}, ...children) {
  const made = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith('on')) made.addEventListener(key.slice(2), value);
    else if (value === true) made.setAttribute(key, '');
    else if (value !== false && value !== null && value !== undefined) made.setAttribute(key, value);
  }
  made.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return made;
}

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
