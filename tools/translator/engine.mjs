import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const core = readFileSync(new URL('../../chromium-ui/public/translator/core.js', import.meta.url), 'utf8');

export async function createTranslator(glue, wasm) {
  const context = vm.createContext({ console, performance, WebAssembly, TextDecoder, TextEncoder, crypto: globalThis.crypto, setTimeout, clearTimeout, self: {}, importScripts() {}, location: { href: 'file:///' } });
  vm.runInContext(glue, context);
  vm.runInContext(core, context);
  return context.createKiteTranslator(wasm);
}
