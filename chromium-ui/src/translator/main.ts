import { addNativeListener, sendMessage } from '../lib/native-prefs';
import { fromHtml, toHtml, type Block } from './trees';

interface Step { from: string; to: string; name: string }
interface Answer { id: number; texts?: string[]; problem?: string }
interface Ask { ask: number; address: string }

const worker = new Worker('/translator/worker.js');
const places = new Map<number, number[]>();

function download(address: string) {
  return new Promise<ArrayBuffer>((done, fail) => {
    const request = new XMLHttpRequest();
    request.open('GET', address);
    request.responseType = 'arraybuffer';
    request.onload = () => ([0, 200].includes(request.status) && (request.response as ArrayBuffer | null)?.byteLength ? done(request.response as ArrayBuffer) : fail(new Error(`${address} is missing`)));
    request.onerror = () => fail(new Error(`${address} is missing`));
    request.send();
  });
}

async function fetchForWorker({ ask, address }: Ask) {
  try {
    const bytes = await download(address);
    worker.postMessage({ ask, bytes }, [bytes]);
  } catch (error) {
    worker.postMessage({ ask, problem: error instanceof Error ? error.message : String(error) });
  }
}

worker.onmessage = ({ data }: MessageEvent<Answer | Ask>) => {
  if ('ask' in data) {
    void fetchForWorker(data);
    return;
  }
  const { id, texts, problem } = data;
  const blocks = places.get(id) ?? [];
  places.delete(id);
  if (texts) sendMessage('kiteTranslatorDone', id, true, JSON.stringify(blocks.map((block, at) => [block, fromHtml(texts[at])])));
  else sendMessage('kiteTranslatorDone', id, false, problem ?? '');
};

worker.onerror = () => {
  for (const id of places.keys()) sendMessage('kiteTranslatorDone', id, false, 'The translator stopped.');
  places.clear();
};

addNativeListener('kite-translate', (id, steps, text) => {
  const blocks = JSON.parse(text as string) as Block[];
  places.set(id as number, blocks.map(([place]) => place));
  worker.postMessage({ id, steps: steps as Step[], texts: blocks.map(([, trees]) => toHtml(trees)) });
});

sendMessage('kiteTranslatorReady');
