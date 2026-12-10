import { discoverInternalPages, clampMaxPages } from './discoverPages.js';
import { auditPage } from './scanner.js';
import { assertPublicHttpUrl } from './validateUrl.js';

/**
 * Full-website scan: discover internal pages, audit each with auditPage,
 * and return a combined website-level result. Calls onProgress after each page.
 */
export async function auditSite(seedUrl, options = {}) {
  const maxPages = clampMaxPages(options.maxPages);
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : async () => {};

  const discovered = await discoverInternalPages(seedUrl, { maxPages });
  const urls = discovered.length ? discovered : [seedUrl];
  return auditUrlList(urls, { onProgress, titleMode: 'site' });
}

/**
 * Scan an explicit list of page URLs (page-wise multi-URL) and merge results.
 */
export async function auditUrlList(urlList, options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : async () => {};
  const titleMode = options.titleMode || 'pages';
  const urls = [...new Set((urlList || []).map((value) => String(value || '').trim()).filter(Boolean))];
  if (!urls.length) throw new Error('Enter at least one http or https URL.');

  const pages = urls.map((url) => ({
    url,
    finalUrl: null,
    title: null,
    score: null,
    checks: null,
    status: 'queued',
    error: null,
    issueCount: 0,
  }));

  await onProgress({
    phase: 'discovered',
    pagesTotal: pages.length,
    pagesDone: 0,
    pages: clonePages(pages),
  });

  const allIssues = [];
  const scores = [];
  let passed = 0;
  let failed = 0;
  let engines = {};

  for (let index = 0; index < pages.length; index += 1) {
    const entry = pages[index];
    entry.status = 'running';
    await onProgress({
      phase: 'scanning',
      pagesTotal: pages.length,
      pagesDone: index,
      currentUrl: entry.url,
      pages: clonePages(pages),
    });

    try {
      await assertPublicHttpUrl(entry.url);
      const result = await auditPage(entry.url);
      entry.status = 'done';
      entry.finalUrl = result.finalUrl;
      entry.title = result.title;
      entry.score = result.score ?? null;
      entry.checks = result.checks || null;
      entry.issueCount = result.issues.length;
      entry.error = null;
      allIssues.push(...result.issues);
      if (typeof result.score === 'number') scores.push(result.score);
      if (result.checks) {
        passed += Number(result.checks.passed) || 0;
        failed += Number(result.checks.failed) || 0;
      }
      if (index === 0) engines = result.engines || {};
    } catch (error) {
      entry.status = 'failed';
      entry.error = publicPageError(error);
      entry.issueCount = 0;
    }

    await onProgress({
      phase: 'scanning',
      pagesTotal: pages.length,
      pagesDone: index + 1,
      currentUrl: entry.url,
      pages: clonePages(pages),
    });
  }

  const completed = pages.filter((page) => page.status === 'done');
  if (!completed.length) {
    const firstError = pages.find((page) => page.error)?.error || 'No pages could be scanned.';
    throw new Error(firstError);
  }

  const seedPage = completed[0];
  const totalChecks = passed + failed;

  return {
    title: siteTitle(seedPage, pages.length, titleMode),
    finalUrl: seedPage.finalUrl || urls[0],
    score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    checks: totalChecks
      ? { passed, failed, rate: Math.round((passed / totalChecks) * 100) }
      : null,
    issues: allIssues,
    engines,
    pages: clonePages(pages),
    pagesTotal: pages.length,
    pagesDone: pages.filter((page) => page.status === 'done' || page.status === 'failed').length,
  };
}

function siteTitle(seedPage, count, titleMode) {
  const base = seedPage.title || hostLabel(seedPage.finalUrl || seedPage.url);
  if (titleMode === 'site' || count > 1) return base.slice(0, 300);
  return base.slice(0, 300);
}

function hostLabel(href) {
  try {
    return new URL(href).hostname;
  } catch {
    return 'Website';
  }
}

function clonePages(pages) {
  return pages.map((page) => ({ ...page }));
}

function publicPageError(error) {
  const raw = error instanceof Error ? error.message : 'The page scan failed.';
  return raw.split('\n')[0].trim().slice(0, 300) || 'The page scan failed.';
}
