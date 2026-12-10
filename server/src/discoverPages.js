const SKIP_EXT = /\.(?:7z|avi|bin|bmp|css|csv|doc|docx|dmg|exe|gif|gz|ico|jpeg|jpg|js|json|m4a|m4v|map|md|mov|mp3|mp4|msi|pdf|png|ppt|pptx|rar|rss|svg|tar|tgz|txt|wav|webm|webp|woff2?|xls|xlsx|xml|zip)(?:$|\?)/i;
const DEFAULT_MAX_PAGES = 20;
const ABSOLUTE_MAX_PAGES = 40;

/**
 * Discover same-origin HTML pages from a seed URL via sitemap.xml (when present)
 * and BFS over in-page links. Caps at maxPages. Seed is always included first.
 */
export async function discoverInternalPages(seedHref, options = {}) {
  const maxPages = clampMaxPages(options.maxPages);
  const fetchImpl = options.fetchImpl || fetch;
  const seed = new URL(seedHref);
  const origin = seed.origin;
  const host = seed.hostname.toLowerCase();
  const ordered = [];
  const seen = new Set();

  const tryAdd = (raw) => {
    if (ordered.length >= maxPages) return false;
    const normalized = normalizePageUrl(raw, origin);
    if (!normalized) return false;
    if (!isSameSite(normalized, host, origin)) return false;
    if (!isCrawlableUrl(normalized)) return false;
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    ordered.push(normalized);
    return true;
  };

  tryAdd(seed.href);

  await collectFromSitemap(`${origin}/sitemap.xml`, tryAdd, maxPages, fetchImpl, new Set());

  const queue = [...ordered];
  while (queue.length && ordered.length < maxPages) {
    const current = queue.shift();
    let html;
    try {
      html = await fetchHtml(current, fetchImpl);
    } catch {
      continue;
    }
    if (!html) continue;
    for (const href of extractLinksFromHtml(html, current)) {
      if (ordered.length >= maxPages) break;
      if (tryAdd(href)) queue.push(ordered[ordered.length - 1]);
    }
  }

  return ordered.slice(0, maxPages);
}

export function clampMaxPages(value) {
  const raw = Number(value);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_MAX_PAGES;
  return Math.min(Math.floor(raw), ABSOLUTE_MAX_PAGES);
}

export function normalizePageUrl(value, baseOrigin) {
  let url;
  try {
    url = new URL(value, baseOrigin);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_|_ga)/i.test(key)) url.searchParams.delete(key);
  }
  let href = url.href;
  if (href.endsWith('/') && url.pathname !== '/') href = href.slice(0, -1);
  return href;
}

export function isCrawlableUrl(href) {
  try {
    const url = new URL(href);
    if (url.username || url.password) return false;
    const path = url.pathname || '/';
    if (SKIP_EXT.test(path) || SKIP_EXT.test(url.href)) return false;
    if (/\/(?:wp-admin|wp-login|cart|checkout|account|login|logout)(?:\/|$)/i.test(path)) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractLinksFromHtml(html, baseHref) {
  const links = [];
  const re = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match;
  while ((match = re.exec(html))) {
    const raw = (match[1] || match[2] || match[3] || '').trim();
    if (!raw || raw.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    try {
      links.push(new URL(raw, baseHref).href);
    } catch {
      // ignore bad href
    }
  }
  return links;
}

function isSameSite(href, host, origin) {
  try {
    const url = new URL(href);
    if (url.origin === origin) return true;
    return url.hostname.toLowerCase() === host;
  } catch {
    return false;
  }
}

async function fetchHtml(url, fetchImpl) {
  const response = await fetchImpl(url, {
    redirect: 'follow',
    headers: { Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return null;
  const type = String(response.headers.get('content-type') || '');
  if (type && !/text\/html|application\/xhtml\+xml/i.test(type)) return null;
  const text = await response.text();
  return text.slice(0, 1_500_000);
}

async function collectFromSitemap(sitemapUrl, tryAdd, maxPages, fetchImpl, visited) {
  if (visited.has(sitemapUrl) || visited.size > 10) return;
  visited.add(sitemapUrl);

  let xml;
  try {
    const response = await fetchImpl(sitemapUrl, {
      redirect: 'follow',
      headers: { Accept: 'application/xml,text/xml,*/*;q=0.1' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return;
    xml = await response.text();
  } catch {
    return;
  }

  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => m[1].trim());
  for (const loc of locs) {
    if (/sitemap/i.test(loc) && /\.xml(?:$|\?)/i.test(loc)) {
      await collectFromSitemap(loc, tryAdd, maxPages, fetchImpl, visited);
      continue;
    }
    tryAdd(loc);
  }
}
