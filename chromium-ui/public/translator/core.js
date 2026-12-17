const KITE_ALIGNMENTS = { model: 256, lex: 64, vocab: 64, srcvocab: 64, trgvocab: 64 };
const KITE_SETTINGS = {
  'beam-size': 1, normalize: '1.0', 'word-penalty': 0, 'max-length-break': 128, 'mini-batch-words': 1024, workspace: 128,
  'max-length-factor': '2.0', 'skip-cost': true, 'cpu-threads': 0, quiet: true, 'quiet-translation': true,
  'gemm-precision': 'int8shiftAlphaAll', alignment: 'soft',
};

function readKitePack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(0, true);
  const { files } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  let at = 4 + length;
  return Object.fromEntries(files.map(({ type, size }) => [type, bytes.subarray(at, (at += size))]));
}

function createKiteTranslator(wasmBinary) {
  return new Promise((done, fail) => {
    const engine = loadBergamot({
      INITIAL_MEMORY: 41943040,
      print() {},
      printErr() {},
      wasmBinary,
      onAbort: () => fail(new Error('The translator could not start.')),
      onRuntimeInitialized: () => Promise.resolve().then(() => done(withEngine(engine))),
    });
  });
}

function withEngine(engine) {
  const service = new engine.BlockingService({ cacheSize: 0 });
  const models = new Map();

  const place = (type, data) => {
    const memory = new engine.AlignedMemory(data.byteLength, KITE_ALIGNMENTS[type]);
    memory.getByteArrayView().set(data);
    return memory;
  };

  return {
    has: (from, to) => models.has(`${from}-${to}`),
    load(from, to, pack) {
      const files = readKitePack(pack);
      const vocabularies = new engine.AlignedMemoryList();
      for (const type of files.vocab ? ['vocab'] : ['srcvocab', 'trgvocab']) vocabularies.push_back(place(type, files[type]));
      const settings = Object.entries(KITE_SETTINGS).map(([name, value]) => `            ${name}: ${value}\n`).join('');
      models.set(`${from}-${to}`, new engine.TranslationModel(from, to, `\n${settings}            `, place('model', files.model), place('lex', files.lex), vocabularies, null));
    },
    keep(steps, most) {
      const wanted = new Set(steps.map(({ from, to }) => `${from}-${to}`));
      for (const [name, model] of models) {
        if (models.size <= most) break;
        if (wanted.has(name)) continue;
        model.delete();
        models.delete(name);
      }
    },
    translate(steps, texts) {
      const messages = new engine.VectorString();
      const options = new engine.VectorResponseOptions();
      for (const text of texts) {
        messages.push_back(text);
        options.push_back({ qualityScores: false, alignment: true, html: true });
      }
      const [first, second] = steps.map(([from, to]) => models.get(`${from}-${to}`));
      const answers = second ? service.translateViaPivoting(first, second, messages, options) : service.translate(first, messages, options);
      try { return texts.map((_, at) => answers.get(at).getTranslatedText()); } finally {
        messages.delete();
        options.delete();
        answers.delete();
      }
    },
  };
}
