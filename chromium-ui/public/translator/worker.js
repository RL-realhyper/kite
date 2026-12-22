importScripts('core.js', 'engine.js');

const MOST_MODELS = 4;
let translator;

const asked = new Map();
let nextAsk = 0;

function fetchThroughPage(address) {
  return new Promise((done, fail) => {
    const ask = nextAsk++;
    asked.set(ask, { done, fail });
    postMessage({ ask, address: new URL(address, location.href).href });
  });
}

function answerAsk({ ask, bytes, problem }) {
  const waiting = asked.get(ask);
  asked.delete(ask);
  if (bytes) waiting?.done(bytes);
  else waiting?.fail(new Error(problem));
}

async function unpack(address) {
  const packed = await fetchThroughPage(address);
  const [first, second] = new Uint8Array(packed);
  if (first !== 0x1f || second !== 0x8b) return new Uint8Array(packed);
  return new Uint8Array(await new Response(new Response(packed).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

async function translate({ steps, texts }) {
  translator ??= unpack('engine.wasm.gz').then((wasm) => createKiteTranslator(wasm.buffer));
  const ready = await translator;
  for (const { from, to, name } of steps) {
    if (!ready.has(from, to)) ready.load(from, to, await unpack(`/translator-files/${name}`));
  }
  ready.keep(steps, MOST_MODELS);
  return ready.translate(steps.map(({ from, to }) => [from, to]), texts);
}

let queue = Promise.resolve();
onmessage = ({ data }) => {
  if ('ask' in data) return answerAsk(data);
  queue = queue.then(() => translate(data)).then((texts) => postMessage({ id: data.id, texts }), (error) => postMessage({ id: data.id, problem: String(error?.message ?? error) }));
};
