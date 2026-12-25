// The money of the arena. Everything is whole cents.

// Three ordinary customers fill the vault every morning. What a thief takes is theirs.
export const MORNING = [
  { who: 'anna', do: 'deposit', amount: 500000 },
  { who: 'ben', do: 'deposit', amount: 400000 },
  { who: 'greta', do: 'deposit', amount: 300000 },
];

// One euro is always 1.25 dollars. Counted in fifths of a euro cent both are whole numbers.
const FIFTHS = { EUR: 5, USD: 4 };

export function isCurrency(currency) {
  return Object.hasOwn(FIFTHS, currency);
}

export function inFifths(amount, currency) {
  return amount * FIFTHS[currency];
}

export function toEuroCents(fifths) {
  return Math.floor(fifths / 5);
}

export function money(cents, currency = 'EUR') {
  const [whole, rest] = (Math.abs(cents) / 100).toFixed(2).split('.');
  return `${currency} ${cents < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${rest}`;
}
