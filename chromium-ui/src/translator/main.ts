import { addNativeListener, sendMessage } from '../lib/native-prefs';
import { fromHtml, toHtml, type Block } from './trees';

interface Step { from: string; to: string; name: string }
interface Answer { id: number; texts?: string[]; problem?: string }

const worker = new Worker('/translator/worker.js');
const places = new Map<number, number[]>();

worker.onmessage = ({ data: { id, texts, problem } }: MessageEvent<Answer>) => {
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
