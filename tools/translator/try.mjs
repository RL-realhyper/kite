import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createTranslator } from './engine.mjs';

const [out, places] = process.argv.slice(2);
const TESTS = [
  ['en', 'de', 'The weather is <b id=k0>beautiful</b> today, so we are going to the beach.', /Wetter|Strand/],
  ['de', 'en', 'Die Katze schläft auf dem Sofa.', /cat.*(sofa|couch)/i],
  ['en', 'fr', 'Where is the nearest train station?', /gare/i],
  ['es', 'en', 'Mañana voy a comprar pan y leche.', /bread.*milk/i],
  ['ja', 'en', '私は東京に住んでいます。', /Tokyo/],
  ['en', 'zh-Hans', 'Thank you very much.', /谢/],
  ['en', 'ar', 'The book is on the table.', /الكتاب/],
];

const translator = await createTranslator(readFileSync(join(places, 'engine.js'), 'utf8'), gunzipSync(readFileSync(join(places, 'engine.wasm.gz'))));
let wrong = 0;
for (const [from, to, text, expected] of TESTS) {
  const started = Date.now();
  translator.load(from, to, gunzipSync(readFileSync(join(out, `${from}-${to}.bin`))));
  const loaded = Date.now();
  const [answer] = translator.translate([[from, to]], [text]);
  const ok = expected.test(answer) && answer.includes('<b') === text.includes('<b');
  wrong += ok ? 0 : 1;
  console.log(`${ok ? 'OK' : 'NOT OK'} ${from}-${to}: ${answer} (load ${loaded - started} ms, translate ${Date.now() - loaded} ms)`);
}
const [pivot] = translator.translate([['de', 'en'], ['en', 'fr']], ['Guten Morgen, wie geht es dir?']);
console.log(`de-fr through English: ${pivot}`);
if (!/[Bb]onjour/.test(pivot)) wrong++;
const started = Date.now();
translator.translate([['en', 'de']], Array(40).fill('The quick brown fox jumps over the lazy dog while the sun sets behind the hills.'));
console.log(`40 sentences: ${Date.now() - started} ms`);
process.exit(wrong ? 1 : 0);
