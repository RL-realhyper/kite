import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { convertPage, parsePageRule } from '../../tools/shield-page.mjs';

const folder = new URL('../../engine/shield/', import.meta.url);
const library = readFileSync(new URL('page.js', folder), 'utf8').trim();
const own = JSON.parse(readFileSync(new URL('page-rules.json', folder), 'utf8'));

function page(tasks, extra = {}) {
  class Response { constructor(value) { this.value = value; } async json() { return this.value; } }
  class XMLHttpRequest { get response() { return this.stored; } }
  const window = { Response, XMLHttpRequest, URLSearchParams, setTimeout, ...extra };
  window.window = window;
  const context = vm.createContext(window);
  vm.runInContext(`(${library})(${JSON.stringify(tasks)});`, context);
  return { window, run: (code) => vm.runInContext(code, context) };
}

test('hiding rules are sorted into every site, single sites and exceptions', () => {
  const { generic, sites } = convertPage(['##.ad\n###banner\n##div > .x\na.com,~b.a.com##.promo\nc.com#@#.ad\n@@||d.com^$generichide\n@@||e.com^$elemhide\nf.com##.top {margin:0}\ng.com#?#.card:has-text(Ad)']);
  assert.equal(generic, '#banner\n.ad\n\ndiv > .x\n');
  assert.deepEqual(sites.trim().split('\n'), ['a.com\th\t.promo', 'b.a.com\tu\t.promo', 'c.com\tu\t.ad', 'd.com\tg', 'e.com\tn', 'f.com\tc\t.top{margin:0!important}', 'g.com\tt\t["hideText",{"rules":[[".card","Ad"]]}]'].map((line) => (/\t[gn]$/.test(line) ? `${line}\t` : line)));
});

test('rules that could do more than hide something are refused', () => {
  for (const line of ['a.com##.x {background:url(https://b.com/)}', 'a.com##+js(set, a, 1)', 'a.com##^script:has-text(x)', '##.x:has-text(y)', 'a.com##.x:xpath(//a)', 'a.com##.x {remove:true;}', '##.x}body{display:none', '! comment##.x']) assert.equal(parsePageRule(line), null, line);
});

test('the shipped files match what the browser expects', () => {
  const sites = readFileSync(new URL('page-sites.txt', folder), 'utf8');
  const lines = sites.trimEnd().split('\n');
  assert.ok(lines.length > 15000);
  let last = '';
  for (const line of lines) {
    const [host, kind, ...rest] = line.split('\t');
    assert.ok(host >= last, `${host} is out of order`);
    assert.match(kind, /^[hucgnt]$/);
    assert.equal(rest.length, 1);
    if (kind === 't') assert.ok(['prune', 'request', 'skipWait', 'hideText'].includes(JSON.parse(rest[0])[0]));
    last = host;
  }
  assert.equal(lines.filter((line) => line.startsWith('youtube.com\tt\t')).length, own.youtube.tasks.length);
  assert.ok(!sites.includes('\r'));
});

test('ad data is taken out of everything a video page reads', async () => {
  const { window, run } = page(own.youtube.tasks.filter(([name]) => name !== 'skipWait'));
  const json = '{"adPlacements":[1],"playerResponse":{"adSlots":[1],"videoDetails":{"title":"t"}},"keep":1}';
  assert.equal(run(`JSON.stringify(JSON.parse('${json}'))`), '{"playerResponse":{"videoDetails":{"title":"t"}},"keep":1}');
  run(`var ytInitialPlayerResponse = {adSlots:[1],streamingData:{}};`);
  assert.equal(run(`Object.keys(ytInitialPlayerResponse).join()`), 'streamingData');
  assert.equal(run(`JSON.stringify(JSON.parse('{"entries":[{"command":{"reelWatchEndpoint":{"adClientParams":{"isAd":true}}}},{"command":{"reelWatchEndpoint":{"videoId":"v"}}}]}').entries.length)`), '1');
  const reply = await new window.Response({ playerAds: [1], ok: 1 }).json();
  assert.deepEqual(Object.keys(reply), ['ok']);
});

test('only video requests are changed, and wrong data never breaks a page', () => {
  const { run } = page(own.youtube.tasks.filter(([name]) => name !== 'skipWait'));
  assert.equal(run(`JSON.stringify({playerRequest:{playbackContext:{contentPlaybackContext:{}}}})`), '{"playerRequest":{"playbackContext":{"contentPlaybackContext":{"isInlinePlaybackNoAd":true}}}}');
  assert.equal(run(`JSON.stringify({a:1,playbackContext:null})`), '{"a":1,"playbackContext":null}');
  assert.equal(run(`JSON.stringify(undefined)===undefined&&JSON.parse('null')===null&&JSON.parse('5')===5`), true);
  assert.throws(() => run(`JSON.parse('{')`), /JSON/);
});

test('a long wait restarts the video, at most twice', async () => {
  const replies = { wait: [0x39, 0x5c, 0x20, 0xc0, 0x3e], short: [0x20, 0x64, 0x00], video: Array(1500).fill(0x20) };
  let loads = 0;
  const player = { getVideoData: () => ({ video_id: 'v' }), querySelector: () => ({ currentTime: 0 }), loadVideoById: () => { loads += 1; } };
  const fetch = async (url) => new globalThis.Response(new Uint8Array(replies[new URL(url).searchParams.get('kind')]));
  const { window } = page([['skipWait', { player: '#p' }]], { fetch, document: { querySelector: () => player }, location: { search: '' } });
  const ask = async (kind, host = 'r1.googlevideo.com') => { const reply = await window.fetch(`https://${host}/videoplayback?sabr=1&kind=${kind}`); const size = (await reply.arrayBuffer()).byteLength; await new Promise((done) => setTimeout(done, 10)); return size; };
  assert.equal(await ask('short'), 3);
  assert.equal(await ask('video'), 1500);
  await ask('wait', 'example.com');
  assert.equal(loads, 0);
  for (let i = 0; i < 4; i++) assert.equal(await ask('wait'), 5);
  assert.equal(loads, 2);
});
