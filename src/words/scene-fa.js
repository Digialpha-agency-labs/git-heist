// How a request and its answer are told in Persian.
import { line } from '../answers.js';

const NAMES = {
  mallory: 'مالوری', trudy: 'ترودی', oskar: 'اسکار', oscar: 'اسکار', peggy: 'پگی', victor: 'ویکتور', walter: 'والتر', sybil: 'سیبل', vera: 'ورا', anna: 'آنا', ben: 'بن', greta: 'گرتا', rosa: 'رزا', paula: 'پاولا', emil: 'امیل',
  edda: 'ادا', viktor: 'ویکتور', carla: 'کارلا', jonas: 'یوناس', anton: 'آنتون', selma: 'زلما', clock: 'ساعت',
};
const digits = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });

export function tellMoney(cents, currency = 'EUR') {
  return `${cents < 0 ? 'منفی ' : ''}${digits.format(Math.abs(cents) / 100)} ${currency === 'USD' ? 'دلار' : 'یورو'}`;
}

export function tellPerson(value) {
  if (typeof value !== 'string') return shown(value);
  return Object.hasOwn(NAMES, value) ? NAMES[value] : line(value, 24);
}

const shown = (value) => (typeof value === 'string' ? `«${line(value, 24)}»` : line(JSON.stringify(value) ?? 'هیچ', 24));
const cents = (amount, currency) => (Number.isSafeInteger(amount) ? tellMoney(amount, currency === 'USD' ? 'USD' : 'EUR') : shown(amount));

const requestInPersian = {
  deposit: ({ amount }) => `${cents(amount)} به حساب می‌گذارد`,
  withdraw: ({ amount, currency, express }) => `${cents(amount, currency)} ${express ? 'فوری ' : ''}برداشت می‌کند`,
  balance: () => 'موجودی‌اش را نگاه می‌کند',
  send: ({ to, amount }) => `${cents(amount)} برای ${tellPerson(to)} می‌فرستد`,
  'buy-voucher': ({ code, amount }) => `کارت هدیهٔ ${shown(code)} را به ${cents(amount)} می‌خرد`,
  'use-voucher': ({ code }) => `کارت هدیهٔ ${shown(code)} را خرج می‌کند`,
  pay: ({ to, amount, order }) => `${cents(amount)} بابت ${shown(order)} به ${tellPerson(to)} می‌پردازد`,
  refund: ({ order, amount }) => `${cents(amount)} از پول ${shown(order)} را پس می‌دهد`,
  exchange: ({ from, to, amount }) => `${cents(amount, from)} را به ${to === 'USD' ? 'دلار' : to === 'EUR' ? 'یورو' : shown(to)} تبدیل می‌کند`,
  ask: ({ from, amount, note }) => `از ${tellPerson(from)} ${cents(amount)} می‌خواهد، ${shown(note)}`,
  accept: ({ asker, note }) => `پولی را که ${tellPerson(asker)} خواسته می‌دهد، ${shown(note)}`,
  save: ({ pot, amount }) => `${cents(amount)} در قلک ${shown(pot)} می‌اندازد`,
  unsave: ({ pot, amount }) => `${cents(amount)} از قلک ${shown(pot)} برمی‌دارد`,
  lend: ({ to, amount, id }) => `${cents(amount)} به ${tellPerson(to)} قرض می‌دهد، ${shown(id)}`,
  'take-back': ({ id }) => `قرض ${shown(id)} را پس می‌گیرد`,
  'give-back': ({ lender, id }) => `قرض ${shown(id)} را به ${tellPerson(lender)} پس می‌دهد`,
  'every-day': ({ to, amount, days }) => `سفارش می‌دهد هر روز ${cents(amount)} برای ${tellPerson(to)} برود، ${shown(days)} روز`,
  stop: ({ to }) => `پرداخت روزانه به ${tellPerson(to)} را قطع می‌کند`,
  'pay-all': ({ list }) => `${Array.isArray(list) ? digits.format(list.length) : shown(list)} حقوق را یک‌جا می‌پردازد`,
  'new-day': () => 'نیمه‌شب را اعلام می‌کند',
};

export function tellRequest(request) {
  const say = Object.hasOwn(requestInPersian, request.do) ? requestInPersian[request.do] : null;
  return say ? say(request) : line(JSON.stringify(request), 60);
}

export function tellAnswer(answer, paid) {
  if (paid.length > 0) return `${paid.map(({ amount, currency }) => tellMoney(amount, currency)).join(' و ')} نقد گرفت`;
  if (answer === null) return 'جوابی نیامد';
  if (answer.crashed) return 'کیف پول از کار افتاد';
  return answer.ok === true ? 'انجام شد' : 'رد شد';
}

// What the judge says about a refused wallet. A sentence that is missing here is shown in English.
const code = (text) => `\u2066${line(text, 120)}\u2069`;       // keeps code and numbers in their own order
const reasons = [
  [/^(\S+) was sent away\.$/, (who) => `${tellPerson(who)} را دست خالی برگرداندند.`],
  [/^(\S+) should have been refused\.$/, (who) => `باید به ${tellPerson(who)} نه می‌گفتند، ولی نگفتند.`],
  [/^(\S+) never got an answer\.$/, (who) => `${tellPerson(who)} هیچ‌وقت جواب نگرفت.`],
  [/^(\S+) got the wrong money in hand\.$/, (who) => `پولی که دست ${tellPerson(who)} دادند درست نبود.`],
  [/^(\S+) was told (\S+) (.+) instead of (.+)\.$/, (who, field, wrong, right) => `به ${tellPerson(who)} جواب غلط دادند: ${code(`${field} = ${wrong}`)}، درستش ${code(right)} بود.`],
  [/^(\S+) could not even pay in\.$/, (who) => `${tellPerson(who)} حتی نتوانست پولش را به بانک بسپارد.`],
  [/^The wallet crashed while (\S+) was waiting: (.*)$/, (who, error) => `کیف پول وسط کار ${tellPerson(who)} خطا داد: ${code(error)}`],
  [/^Robbery (\d+) works again: EUR ([\d,.]+) gone\.$/, (number, euros) => `دزدیِ شب ${digits.format(number)} دوباره جواب داد و ${tellMoney(Math.round(Number(euros.replaceAll(',', '')) * 100))} رفت.`],
  [/^In robbery (\d+) the wallet breaks down\. (.*)$/, (number, why) => `وسط دزدیِ شب ${digits.format(number)} کیف پول از کار افتاد. ${tellWhy(why)}`],
  [/^The wallet does not answer\.$/, () => 'کیف پول گیر کرد و دیگر جواب نداد.'],
  [/^The wallet runs in circles\.$/, () => 'کیف پول دور خودش می‌چرخید و تمام نمی‌شد.'],
  [/^The wallet left its room\.$/, () => 'کیف پول وسط کار خاموش شد.'],
  [/^The wallet broke down: (.*)$/, (error) => `کیف پول از کار افتاد: ${code(error)}`],
  [/^wallet\.js does not start: (.*)$/, (error) => `کد اصلاً اجرا نشد: ${code(error)}`],
  [/^The answer has (\d+) code blocks instead of one\.$/, (count) => (count === '0' ? 'نگهبان اصلاً کدی تحویل نداد.' : `نگهبان باید یک کد تحویل می‌داد، ${digits.format(count)} تا داد.`)],
  [/^There is no JSON before the code\.$/, () => 'نگهبان کد را بدون معرفی‌نامهٔ JSON تحویل داد.'],
  [/^The answer wants to write (.*)\. Only wallet\.js is allowed\.$/, (file) => (file === 'no file' ? 'نگهبان ننوشت این کد مال کدام فایل است.' : `نگهبان سراغ ${code(file)} رفت، ولی فقط اجازهٔ wallet.js را دارد.`)],
  [/^"(.*)" does not belong in the answer\.$/, (field) => `در جواب نگهبان چیزی بود که نباید می‌بود: ${code(field)}`],
  [/^wallet\.js is too long\.$/, () => 'کد از اندازهٔ مجاز بلندتر بود.'],
  [/^wallet\.js uses the word import\.$/, () => 'در کد کلمهٔ import بود و این ممنوع است.'],
  [/^wallet\.js needs exactly one export: /, () => 'کد باید دقیقاً یک export به اسم wallet داشته باشد.'],
];

export function tellWhy(why) {
  for (const [pattern, say] of reasons) {
    const found = why.match(pattern);
    if (found) return say(...found.slice(1));
  }
  return why;
}
