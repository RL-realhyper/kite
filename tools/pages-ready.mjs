import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PROJECT = 'getkite';
const API = 'https://api.cloudflare.com/client/v4/accounts';

export function shapeProblem(token, account) {
  if (token !== token.trim() || /\s/.test(token)) return 'CLOUDFLARE_API_TOKEN has a space or line break in it. Copy the token again and save it without them.';
  if (account !== account.trim()) return 'CLOUDFLARE_ACCOUNT_ID has a space or line break in it. Save it again without them.';
  if (!/^[0-9a-f]{32}$/i.test(account)) return 'CLOUDFLARE_ACCOUNT_ID is not an account ID. It has exactly 32 letters and numbers, and is shown on the Workers & Pages page.';
  if (token.length < 30) return 'CLOUDFLARE_API_TOKEN is too short to be a token. Check that the token itself was pasted, not its name.';
  return '';
}

export function answerProblem(status, errors) {
  const codes = errors.map((error) => error.code);
  const details = errors.map((error) => `${error.code} ${error.message}`).join('; ');
  if (codes.includes(6003) || codes.includes(6111)) return `Cloudflare cannot read the token. Use a token from “Create Token”, not the Global API Key. (${details})`;
  if (status === 401 || status === 403 || codes.includes(10000)) return `Cloudflare does not accept the token for this account. Check that it has the permission Account · Cloudflare Pages · Edit, that it includes this account, and that the account ID belongs to the same account. (${details})`;
  if (status === 404 && codes.includes(7003)) return `Cloudflare does not know this account ID. (${details})`;
  return `Cloudflare answered ${status}. (${details || 'no details'})`;
}

async function ask(path, token, options = {}) {
  const reply = await fetch(`${API}/${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const body = await reply.json().catch(() => ({}));
  return { status: reply.status, ok: reply.ok && body.success, result: body.result, errors: body.errors ?? [] };
}

async function main() {
  const token = process.env.CLOUDFLARE_API_TOKEN ?? '';
  const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? '';
  const stop = (text) => { console.log(`::error title=The website was not published::${text}`); process.exit(1); };
  const wrong = shapeProblem(token, account);
  if (wrong) stop(wrong);
  let project = await ask(`${account}/pages/projects/${PROJECT}`, token);
  if (!project.ok && project.errors.some((error) => error.code === 8000007)) {
    project = await ask(`${account}/pages/projects`, token, { method: 'POST', body: JSON.stringify({ name: PROJECT, production_branch: 'main' }) });
  }
  if (!project.ok) stop(answerProblem(project.status, project.errors));
  const address = project.result.subdomain;
  console.log(`::notice title=Website address::https://${address}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `address=${address}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
