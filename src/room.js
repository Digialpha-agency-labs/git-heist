// The room a wallet lives in. This file runs inside a worker, in Node and in the browser alike.
//
// The wallet cannot reach the judge from here. It has no clock, no dice, no files and no network, only the basics of the
// language. Whatever it wants from the storage or the bank is a message, and the judge on the other side writes it down.
// The judge sends one message at a time and gets back everything the wallet did until it had to wait again. That is why
// two requests always overlap in the same way.
'use strict';
(() => {
  const inNode = typeof require === 'function';
  const port = inNode ? require('node:worker_threads').parentPort : self;
  const say = port.postMessage.bind(port);
  const compile = Function;
  const { stringify, parse } = JSON;
  const bell = new MessageChannel();
  const ring = bell.port2.postMessage.bind(bell.port2);

  let wallet;
  let happened = [];              // what the wallet did since the last message
  let calls = 0;
  const waiting = new Map();      // call number -> the function that wakes the wallet up

  // The bell rings after everything that could run has run.
  bell.port1.onmessage = () => { const batch = happened; happened = []; say(batch); };
  const hear = (message) => { act(message); ring(0); };
  if (inNode) port.on('message', hear);
  else port.addEventListener('message', (event) => hear(event.data));

  function act({ source, begin, request, resume, value }) {
    if (source !== undefined) moveIn(source);
    else if (begin !== undefined) serve(begin, request);
    else { const wake = waiting.get(resume); waiting.delete(resume); wake(value); }
  }

  function moveIn(source) {
    emptyTheRoom();
    try {
      wallet = compile(`'use strict';\n${source.replace(/^export\s+/gm, '')}\n;return wallet;`)();
    } catch (error) {
      happened.push({ broken: `wallet.js does not start: ${error?.message}` });
    }
  }

  async function serve(id, request) {
    const call = (kind, ...args) => new Promise((wake) => {
      calls += 1;
      waiting.set(calls, wake);
      happened.push({ id, call: calls, kind, args: args.map(plain) });
    });
    const store = {
      get: (key) => call('get', `${key}`),
      set: (key, value) => call('set', `${key}`, value),
      async alone(name, work) {
        await call('lock', `${name}`);
        try { return await work(); } finally { await call('unlock', `${name}`); }
      },
    };
    const bank = { pay: (who, amount, currency = 'EUR') => call('pay', who, amount, currency) };
    let answer;
    try { answer = plain(await wallet(request, { store, bank })); } catch (error) { answer = { ok: false, crashed: `${error?.message}` }; }
    happened.push({ id, answer: answer ?? null });
  }

  function plain(value) {
    return value === undefined ? undefined : parse(stringify(value) ?? 'null');
  }

  function emptyTheRoom() {
    // Node starts its web parts when they are first touched, even to throw them away, and they need a full room to start in.
    // Up to Node 22 they go on loading WebAssembly afterwards, when it is gone. So that never comes to an end.
    if (inNode) {
      WebAssembly.compile = WebAssembly.instantiate = () => new Promise(() => {});
      void globalThis.WebSocket;
    }
    const stays = new Set(['Object', 'Array', 'Map', 'Set', 'String', 'Number', 'Boolean', 'BigInt', 'Symbol', 'Math', 'JSON', 'Promise',
      'RegExp', 'Error', 'TypeError', 'RangeError', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'NaN', 'Infinity', 'undefined']);
    const outermost = Object.prototype;
    const { defineProperty } = Reflect;       // Reflect itself goes too
    for (let level = globalThis; level && level !== outermost; level = Object.getPrototypeOf(level)) {
      for (const name of Object.getOwnPropertyNames(level)) if (!stays.has(name)) defineProperty(level, name, { value: undefined });
    }
    Math.random = undefined;
    // Without these four nobody can turn a text into code and get around the check for "import".
    for (const sample of [() => {}, async () => {}, function* () {}, async function* () {}]) {
      Object.defineProperty(Object.getPrototypeOf(sample), 'constructor', { value: undefined });
    }
  }
})();
