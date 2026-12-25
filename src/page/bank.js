// Where a wallet runs in the browser: the same room as in Node, in a worker made from the text in this page.
import { playDay } from '../day.js';

const PATIENCE_MS = 5000;

export const play = (wallet, day) => playDay(openRoom, wallet, day);

function openRoom() {
  const address = URL.createObjectURL(new Blob([document.getElementById('room').textContent], { type: 'text/javascript' }));
  const worker = new Worker(address);
  return {
    ask: (message) => new Promise((resolve, reject) => {
      const patience = setTimeout(() => reject(new Error('The wallet does not answer.')), PATIENCE_MS);
      worker.onmessage = ({ data }) => { clearTimeout(patience); resolve(data); };
      worker.onerror = (event) => { clearTimeout(patience); reject(new Error(event.message || 'The wallet broke down.')); };
      worker.postMessage(message);
    }),
    close: () => { worker.terminate(); URL.revokeObjectURL(address); },
  };
}
