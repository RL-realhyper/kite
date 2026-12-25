import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const POSTS = 'https://chromereleases.googleblog.com/feeds/posts/default/-/Stable%20updates?alt=json&max-results=20';
const BASES = {
  'every system': 'ungoogled-chromium',
  Windows: 'ungoogled-chromium-windows',
  macOS: 'ungoogled-chromium-macos',
  Linux: 'ungoogled-chromium-portablelinux',
};
const LABEL = 'engine';
const write = process.argv.includes('--write');

const numbers = (version) => version.split('.').map(Number);
const isNewer = (a, b) => {
  const [left, right] = [numbers(a), numbers(b)];
  const place = left.findIndex((number, index) => number !== right[index]);
  return place >= 0 && left[place] > right[place];
};
const newestOf = (versions) => versions.reduce((best, version) => (isNewer(version, best) ? version : best));
const github = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();

async function get(address, headers = {}) {
  const answer = await fetch(address, { headers });
  if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);
  return answer.json();
}

async function desktopUpdates() {
  const { feed } = await get(POSTS);
  return feed.entry
    .filter(({ title }) => /^stable channel update for desktop$/i.test(title.$t.trim()))
    .map(({ content, published }) => {
      const text = content.$t.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
      return {
        version: text.match(/\d+\.0\.\d+\.\d+/)?.[0],
        day: published.$t.slice(0, 10),
        fixes: Number(text.match(/includes (\d+) security fix/i)?.[1] ?? 0),
        attacked: /exploit[^.]{0,80}in the wild/i.test(text),
      };
    })
    .filter(({ version }) => version);
}

async function newestBase(name) {
  const headers = process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {};
  const tags = await get(`https://api.github.com/repos/ungoogled-software/${name}/tags?per_page=20`, headers);
  return newestOf(tags.map((tag) => tag.name.match(/^\d+\.0\.\d+\.\d+/)?.[0]).filter(Boolean));
}

function describe(ours, wanted, updates, bases) {
  const missed = updates.filter(({ version }) => isNewer(version, ours));
  const fixes = missed.reduce((sum, update) => sum + update.fixes, 0);
  const waiting = Object.entries(bases).filter(([, version]) => isNewer(wanted, version)).map(([system]) => system);
  const urgent = missed.some(({ attacked }) => attacked);
  return {
    title: `${urgent ? 'Urgent: new' : 'New'} engine ${wanted}`,
    body: [
      `Kite has engine ${ours}. Version ${wanted} has been out for everyone since ${missed[0].day}.`,
      fixes ? `It fixes ${fixes} security problem${fixes === 1 ? '' : 's'}.` : 'Google names no security fixes for it.',
      urgent ? 'Attackers already use at least one of them, so this goes first.' : '',
      waiting.length ? `The parts Kite builds on aren’t ready yet for: ${waiting.join(', ')}.` : 'The parts Kite builds on are ready for every system, so the update can start.',
    ].filter(Boolean).join('\n\n'),
  };
}

function report(news) {
  const open = JSON.parse(github('issue', 'list', '--label', LABEL, '--state', 'open', '--json', 'number,title,body'));
  if (!news) {
    for (const { number } of open) github('issue', 'close', String(number), '--comment', 'Kite has this engine now.');
    return;
  }
  github('label', 'create', LABEL, '--description', 'New versions of the browser engine', '--color', '2F6BFF', '--force');
  const [known, ...older] = open;
  if (!known) github('issue', 'create', '--label', LABEL, '--assignee', process.env.GITHUB_REPOSITORY_OWNER, '--title', news.title, '--body', news.body);
  else if (known.title !== news.title || known.body !== news.body) github('issue', 'edit', String(known.number), '--title', news.title, '--body', news.body);
  for (const { number } of older) github('issue', 'close', String(number));
}

const ours = process.env.KITE_ENGINE || readFileSync(join(root, 'CHROMIUM_VERSION'), 'utf8').trim();
const updates = await desktopUpdates();
if (!updates.length) throw new Error('No desktop update found; the release notes may look different now');
const bases = Object.fromEntries(await Promise.all(Object.entries(BASES).map(async ([system, name]) => [system, await newestBase(name)])));
const wanted = newestOf(updates.map(({ version }) => version));
const news = isNewer(wanted, ours) ? describe(ours, wanted, updates, bases) : null;
const line = news ? `${news.title}: ${news.body.replaceAll('\n\n', ' ')}` : `Kite has the newest engine, ${ours}.`;
console.log(process.env.GITHUB_ACTIONS ? `::${news ? 'warning' : 'notice'} title=Engine::${line}` : line);
if (write) report(news);
