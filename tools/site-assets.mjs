#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const brand = JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8'));
const pub = join(root, 'website', 'public');
const art = join(root, 'assets', 'art');
const web = join(root, 'packaging', 'icons', 'web');

mkdirSync(join(pub, 'press'), { recursive: true });
mkdirSync(join(pub, '.well-known'), { recursive: true });

for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png']) {
  if (existsSync(join(web, f))) copyFileSync(join(web, f), join(pub, f));
}
for (const f of ['kite-mark-color.svg', 'kite-mark-dark.svg', 'kite-mark-mono.svg', 'app-icon.svg', 'app-icon-beta.svg', 'app-icon-nightly.svg']) {
  if (existsSync(join(art, f))) copyFileSync(join(art, f), join(pub, 'press', f));
}

copyFileSync(join(art, 'link-preview.png'), join(pub, 'og.png'));

const site = (process.env.SITE_URL || brand.siteUrl).replace(/\/$/, '');
const expires = new Date(Date.now() + 180 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
writeFileSync(join(pub, '.well-known', 'security.txt'), `Contact: https://github.com/RL-realhyper/kite/security/advisories/new\nExpires: ${expires}\nPreferred-Languages: en\nCanonical: ${site}/.well-known/security.txt\nPolicy: ${site}/security/\n`);
writeFileSync(join(pub, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
writeFileSync(join(pub, '_headers'), `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Permissions-Policy: interest-cohort=(), browsing-topics=(), camera=(), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin
/source/files/*
  Content-Type: text/plain; charset=utf-8
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
`);
console.log('site assets written');
writeFileSync(join(pub, '_redirects'), '/demo/app/settings /demo/ 302\n/demo/app/settings.html /demo/ 302\n');
