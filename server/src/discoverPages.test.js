import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampMaxPages,
  discoverInternalPages,
  extractLinksFromHtml,
  isCrawlableUrl,
  normalizePageUrl,
} from './discoverPages.js';

test('normalizePageUrl strips hash, tracking params, and trailing slash', () => {
  assert.equal(
    normalizePageUrl('https://example.com/about/?utm_source=x#team', 'https://example.com'),
    'https://example.com/about',
  );
  assert.equal(normalizePageUrl('/contact', 'https://example.com'), 'https://example.com/contact');
});

test('isCrawlableUrl skips assets and auth paths', () => {
  assert.equal(isCrawlableUrl('https://example.com/docs'), true);
  assert.equal(isCrawlableUrl('https://example.com/file.pdf'), false);
  assert.equal(isCrawlableUrl('https://example.com/wp-admin/'), false);
});

test('extractLinksFromHtml resolves relative anchors and ignores mailto', () => {
  const html = `
    <a href="/a">A</a>
    <a href='https://example.com/b'>B</a>
    <a href="mailto:hi@example.com">mail</a>
    <a href="#section">skip</a>
  `;
  const links = extractLinksFromHtml(html, 'https://example.com/');
  assert.deepEqual(links, ['https://example.com/a', 'https://example.com/b']);
});

test('clampMaxPages defaults and caps', () => {
  assert.equal(clampMaxPages(undefined), 20);
  assert.equal(clampMaxPages(3), 3);
  assert.equal(clampMaxPages(999), 40);
});

test('discoverInternalPages uses sitemap then BFS within maxPages', async () => {
  const pages = {
    'https://example.com/': `<html><a href="/about">About</a><a href="/blog">Blog</a></html>`,
    'https://example.com/about': `<html><a href="/team">Team</a><a href="https://other.test/x">External</a></html>`,
    'https://example.com/blog': `<html><body>Blog</body></html>`,
    'https://example.com/team': `<html><body>Team</body></html>`,
    'https://example.com/sitemap.xml': `<?xml version="1.0"?>
      <urlset>
        <loc>https://example.com/</loc>
        <loc>https://example.com/pricing</loc>
      </urlset>`,
    'https://example.com/pricing': `<html><body>Pricing</body></html>`,
  };

  const fetchImpl = async (url) => {
    const href = String(url);
    const body = pages[href];
    if (!body) return { ok: false, headers: { get: () => '' }, text: async () => '' };
    const type = href.endsWith('.xml') ? 'application/xml' : 'text/html';
    return {
      ok: true,
      headers: { get: () => type },
      text: async () => body,
    };
  };

  const found = await discoverInternalPages('https://example.com/', { maxPages: 4, fetchImpl });
  assert.equal(found[0], 'https://example.com/');
  assert.ok(found.includes('https://example.com/pricing'));
  assert.equal(found.length, 4);
  assert.ok(!found.some((href) => href.includes('other.test')));
});
