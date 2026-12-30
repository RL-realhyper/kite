#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const ALLOW_MARKER = 'secret-scan:allow';

export const RULES = [
  {
    id: 'mullvad-account-number',
    description: 'Looks like a 16-digit account number (Mullvad account numbers are 16 digits). Never commit one; use the KITE_DEV_MULLVAD_ACCOUNT environment variable.',
    re: /(?<![\d])\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}(?![\d])/,
  },
  {
    id: 'kite-dev-account-assignment',
    description: 'KITE_DEV_MULLVAD_ACCOUNT assigned a value in a file. Set it only in your own shell/OS environment.',
    re: /KITE_DEV_MULLVAD_ACCOUNT\s*[:=]\s*['"]?\d/,
  },
  {
    id: 'pem-private-key',
    description: 'PEM private key block.',
    re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/,
  },
  {
    id: 'minisign-secret-key',
    description: 'minisign secret key file content.',
    re: /untrusted comment: minisign (?:encrypted )?secret key/,
  },
  {
    id: 'wireguard-private-key',
    description: 'WireGuard private key in a config.',
    re: /PrivateKey\s*=\s*[A-Za-z0-9+/]{42,43}=/,
  },
  {
    id: 'github-token',
    description: 'GitHub token.',
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/,
  },
  {
    id: 'aws-access-key',
    description: 'AWS access key id.',
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    id: 'cloudflare-token-assignment',
    description: 'Cloudflare API token assigned in a file. Store it as a GitHub Actions secret instead.',
    re: /(?:CLOUDFLARE|CF)_?API_?TOKEN\s*[:=]\s*['"]?[A-Za-z0-9_-]{30,}/i,
  },
  {
    id: 'service-api-key',
    description: 'An API key from a cloud, payment or developer service.',
    re: /\b(?:AIza[0-9A-Za-z_-]{35}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{32,}|xox[abprs]-[A-Za-z0-9-]{20,}|[rs]k_live_[A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,})/,
  },
  {
    id: 'json-web-token',
    description: 'A signed sign-in token (JWT).',
    re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}/,
  },
  {
    id: 'personal-email',
    description: 'A personal email address. Use the GitHub no-reply address instead.',
    re: /\b[A-Za-z0-9._%+-]+@(?:gmail|googlemail|outlook|hotmail|live|icloud|me|yahoo|proton|protonmail|gmx|web)\.(?:com|de|net|me|fr|co\.uk)\b/i,
  },
  {
    id: 'generic-secret-assignment',
    description: 'A secret-looking value assigned to a password/secret/token/api key name.',
    re: /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)\b["']?\s*[:=]\s*["'][^"'\s$<{]{12,}["']/i,
  },
];

export const FORBIDDEN_FILE_RULES = [
  { id: 'dotenv-file', re: /^\.env(?:\..+)?$/, except: /^\.env\.example$/ },
  { id: 'key-file', re: /\.(?:pem|key|p12|pfx|jks|keystore|gpg|asc|sec)$/i, except: /\.pub$/ },
  { id: 'ssh-private-key-file', re: /^id_(?:rsa|dsa|ecdsa|ed25519)$/ },
  { id: 'minisign-key-file', re: /\.(?:minisign|minisig)\.key$|^minisign\.key$/i },
];

export function scanText(text, file) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (line.includes(ALLOW_MARKER)) return;
    for (const rule of RULES) {
      if (rule.re.test(line)) {
        findings.push({ file, line: i + 1, rule: rule.id, description: rule.description });
      }
    }
  });
  return findings;
}

export function checkFileName(path) {
  const name = basename(path);
  const findings = [];
  for (const rule of FORBIDDEN_FILE_RULES) {
    if (rule.re.test(name) && !(rule.except && rule.except.test(name))) {
      findings.push({ file: path, line: 0, rule: rule.id, description: `File type that must never be committed: ${name}` });
    }
  }
  return findings;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

export function scanStaged(cwd = process.cwd()) {
  const findings = [];
  const names = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], cwd)
    .split('\0').filter(Boolean);
  for (const n of names) findings.push(...checkFileName(n));

  const diff = git(['diff', '--cached', '-U0', '--no-color', '--diff-filter=ACMR', '--no-ext-diff', '--text'], cwd);
  let file = null;
  let lineNo = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      file = raw.slice(4).replace(/^b\//, '');
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) { lineNo = Number(hunk[1]); continue; }
    if (raw.startsWith('+') && file) {
      for (const f of scanText(raw.slice(1), file)) findings.push({ ...f, line: lineNo });
      lineNo++;
    }
  }
  return findings;
}

function isProbablyBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

export function scanFiles(paths) {
  const findings = [];
  for (const p of paths) {
    findings.push(...checkFileName(p));
    if (!existsSync(p) || !statSync(p).isFile()) continue;
    const buf = readFileSync(p);
    if (isProbablyBinary(buf)) continue;
    findings.push(...scanText(buf.toString('utf8'), p));
  }
  return findings;
}

export function scanAll(cwd = process.cwd()) {
  const files = git(['ls-files', '-z'], cwd).split('\0').filter(Boolean);
  const prev = process.cwd();
  process.chdir(cwd);
  try { return scanFiles(files); } finally { process.chdir(prev); }
}

const REMOVED = '[removed]';
const SECRET_IN_ADDRESS = /([?&](?:key|api_?key|token|access_token|sig|signature|signedRequest)=)[^&\s"'<>\\]+/gi;

export function cleanText(text) {
  let cleaned = text.replace(SECRET_IN_ADDRESS, `$1${REMOVED}`);
  for (const { re } of RULES) cleaned = cleaned.replace(new RegExp(re.source, `${re.flags}g`), REMOVED);
  return cleaned;
}

export function cleanFolder(folder) {
  const changed = [];
  for (const entry of readdirSync(folder, { recursive: true })) {
    const path = join(folder, String(entry));
    if (!statSync(path).isFile()) continue;
    const buf = readFileSync(path);
    if (isProbablyBinary(buf)) continue;
    const text = buf.toString('utf8');
    const cleaned = cleanText(text);
    if (cleaned === text) continue;
    writeFileSync(path, cleaned);
    changed.push(path);
  }
  return changed;
}

function report(findings) {
  if (findings.length === 0) {
    console.log('secret-scan: clean');
    return 0;
  }
  console.error(`secret-scan: ${findings.length} potential secret(s) found. Nothing was printed from the matched text.`);
  for (const f of findings) {
    console.error(`  ${f.file}${f.line ? `:${f.line}` : ''}  [${f.rule}] ${f.description}`);
  }
  console.error(`If a match is a false positive, add a "${ALLOW_MARKER}: <reason>" comment on that line.`);
  return 1;
}

const isMain = process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]));
if (isMain) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--clean' && args[1]) {
      const changed = cleanFolder(args[1]);
      console.log(changed.length ? `secret-scan: took secrets out of ${changed.map((path) => basename(path)).join(', ')}` : 'secret-scan: clean');
      process.exit(0);
    }
    let findings;
    if (args[0] === '--staged') findings = scanStaged();
    else if (args[0] === '--all') findings = scanAll();
    else if (args.length > 0) findings = scanFiles(args);
    else { console.error('usage: secret-scan.mjs --staged | --all | --clean FOLDER | FILE...'); process.exit(2); }
    process.exit(report(findings));
  } catch (err) {
    console.error(`secret-scan: error: ${err.message}`);
    process.exit(2);
  }
}
