importScripts('core.js', 'engine.js');

const MOST_MODELS = 4;
let translator;

async function unpack(address) {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`${address} is missing`);
  return new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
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
  queue = queue.then(() => translate(data)).then((texts) => postMessage({ id: data.id, texts }), (error) => postMessage({ id: data.id, problem: String(error?.message ?? error) }));
};
