import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PORT = 8123;
const ADDRESS = `http://localhost:${PORT}/`;
const CODE = 'WDJB-MJHT';
const TOKEN = 'token-of-the-test';
const PERSON = { sub: '1', name: 'Mira Holm', email: 'mira@example.com' };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export const VANE_PORT = PORT;
export const VANE_FLAG = `--kite-vane-address=${ADDRESS}`;

export async function pretendVane() {
  const calls = [];
  let mood = 'authorization_pending';
  let knowsPeople = true;
  let usesApi = false;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    const place = new URL(request.url, ADDRESS).pathname.replace(/^\/api(?=\/)/, '');
    usesApi ||= request.url.startsWith('/api/');
    calls.push({ place, body: decodeURIComponent(body.replaceAll('+', ' ')), cookie: request.headers.cookie ?? '' });
    const say = (status, details) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(details));
    };
    if (place === '/device' && request.method === 'POST') return say(200, { device_code: 'ticket', user_code: CODE, verification_uri_complete: `${ADDRESS}device?code=${CODE}`, expires_in: 600, interval: 1 });
    if (place === '/token') return mood === 'yes' ? say(200, { access_token: TOKEN, token_type: 'Bearer' }) : say(400, { error: mood });
    if (place === '/userinfo' && !knowsPeople) return say(500, { error: 'our_fault' });
    if (place === '/userinfo') return request.headers.authorization === `Bearer ${TOKEN}` ? say(200, PERSON) : say(401, { error: 'invalid_token' });
    if (place === '/revoke') return say(200, {});
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>Vane sign-in</title><h1>Add Kite to your account?</h1>');
  });
  await new Promise((done, fail) => { server.once('error', fail); server.listen(PORT, done); });
  return { calls, answer: (word) => { mood = word; }, forgetPeople: (yes) => { knowsPeople = !yes; }, isNew: () => usesApi, close: () => server.close() };
}

const CARD = `(() => {
  const find = (root) => {
    for (const each of root.querySelectorAll('*')) {
      if (each.localName === 'kite-vane-account') return each;
      const inside = each.shadowRoot && find(each.shadowRoot);
      if (inside) return inside;
    }
    return null;
  };
  return find(document);
})()`;

export async function tryVane({ run, go, check, port, savedIn }) {
  const signInPages = async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter(({ type, url }) => type === 'page' && url.startsWith(`${ADDRESS}device`));
  const closeSignInPages = async () => { for (const { id } of await signInPages()) await fetch(`http://127.0.0.1:${port}/json/close/${id}`, { method: 'PUT' }).catch(() => undefined); };
  await go('chrome://kite/settings', 3000);
  if (!(await run("Boolean(customElements.get('kite-vane-account'))"))) return;
  const vane = await pretendVane();
  const read = async () => String(await run(`(${CARD})?.shadowRoot.textContent.replace(/\\s+/g, ' ').trim() ?? 'no card'`));
  const press = (label) => run(`[...(${CARD}).shadowRoot.querySelectorAll('kite-button')].find((each) => each.textContent.includes('${label}'))?.click()`);
  try {
    await go('about:blank', 500);
    await go('chrome://kite/settings#vane', 3500);
    const offer = await read();
    check('Settings offers a Vane account', /Add your Vane account/.test(offer), offer);
    await press('Add account');
    await sleep(2500);
    const waiting = await read();
    const opened = (await signInPages()).length > 0;
    check('Adding it shows the code and opens the sign-in page', waiting.includes(CODE) && opened, `${waiting} / the page is ${opened ? 'open' : 'missing'}`);
    vane.answer('access_denied');
    await sleep(2500);
    const denied = await read();
    check('Saying no leaves Kite without an account', /You said no/.test(denied) && /Add your Vane account/.test(denied), denied);
    if (vane.isNew()) {
      vane.forgetPeople(true);
      vane.answer('yes');
      await press('Add account');
      await sleep(3500);
      const broken = await read();
      const signedOut = vane.calls.some(({ place, body }) => place === '/revoke' && body.includes(TOKEN));
      check('A sign-in that breaks halfway is signed out again', /had a problem/.test(broken) && signedOut, `${broken} / ${signedOut ? 'signed out' : 'still signed in'}`);
      vane.forgetPeople(false);
      vane.calls.length = 0;
    }
    vane.answer('authorization_pending');
    await press('Add account');
    await sleep(1500);
    vane.answer('yes');
    await sleep(3500);
    const added = await read();
    check('Saying yes adds the account', added.includes(PERSON.name) && added.includes(PERSON.email), added);
    const extra = vane.calls.filter(({ cookie, place }) => cookie && place !== '/device');
    check('Kite sends only the sign-in', !extra.length && vane.calls.every(({ place }) => /^\/(device|token|userinfo|favicon\.ico)$/.test(place)), vane.calls.map(({ place }) => place).join(' '));
    if (savedIn) {
      await sleep(11000);
      const saved = readFileSync(savedIn, 'utf8');
      check('The account is saved locked', /"vane":\{"account":"[^"]{20,}"/.test(saved) && !saved.includes(TOKEN) && !saved.includes(PERSON.email), saved.match(/"vane":\{"account":"[^"]{0,24}/)?.[0] ?? 'not saved');
    }
    await press('Remove from Kite');
    await sleep(600);
    await press('Remove from Kite');
    await sleep(2000);
    const removed = await read();
    check('Removing it signs Kite out', /Add your Vane account/.test(removed) && vane.calls.some(({ place, body }) => place === '/revoke' && body.includes(TOKEN)), removed);
  } finally {
    await closeSignInPages();
    vane.close();
  }
}
