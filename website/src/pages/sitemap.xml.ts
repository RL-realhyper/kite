import type { APIRoute } from 'astro';

const pages = ['/', '/download/', '/features/', '/demo/', '/status/', '/privacy/', '/vpn/', '/compare/', '/source/', '/docs/', '/docs/switch/', '/docs/install-windows/', '/docs/install-macos/', '/docs/install-linux/', '/docs/install-android/', '/docs/verify/', '/docs/signing/', '/docs/build/', '/docs/faq/', '/docs/errors/', '/changelog/', '/security/', '/press/', '/about/'];

export const GET: APIRoute = ({ site }) => {
  const urls = pages.map((p) => `<url><loc>${new URL(p, site)}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
