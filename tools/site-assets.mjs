#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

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

const mark = readFileSync(join(art, 'kite-mark-color.svg'), 'utf8').replace(/<svg[^>]*>/, '').replace('</svg>', '');
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="og-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FCBFF"/><stop offset="0.55" stop-color="#D6E9FF"/><stop offset="0.85" stop-color="#FFE3EC"/><stop offset="1" stop-color="#FFE8C2"/></linearGradient>
<radialGradient id="og-cloud" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.95"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#og-sky)"/>
<ellipse cx="200" cy="560" rx="420" ry="140" fill="url(#og-cloud)"/><ellipse cx="980" cy="590" rx="480" ry="150" fill="url(#og-cloud)"/><ellipse cx="900" cy="120" rx="220" ry="60" fill="url(#og-cloud)" opacity="0.6"/>
<g transform="translate(470 80) rotate(-10 130 230) scale(7.5)" color="#0E1A33">${mark}</g>
</svg>`;
const png = new Resvg(og, { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: false } }).render().asPng();
writeFileSync(join(pub, 'og.png'), png);

const site = (process.env.SITE_URL || brand.siteUrl).replace(/\/$/, '');
const expires = new Date(Date.now() + 180 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
writeFileSync(join(pub, '.well-known', 'security.txt'), `Contact: ${site}/security/\nExpires: ${expires}\nPreferred-Languages: en\nCanonical: ${site}/.well-known/security.txt\nPolicy: ${site}/security/\n`);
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
