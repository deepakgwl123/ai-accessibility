import { auditSite, auditUrlList } from './auditSite.js';
import { getScan, updateScan } from './db.js';
import { auditPage } from './scanner.js';
import { enrichIssues } from './solutions/apply.js';

const queue = [];
let active = false;

export function enqueueScan(id) {
  queue.push(id);
  void drain();
}

async function drain() {
  if (active) return;
  active = true;
  try {
    while (queue.length) {
      const id = queue.shift();
      await runScan(id);
    }
  } finally {
    active = false;
  }
}

async function runScan(id) {
  const existing = getScan(id);
  if (!existing || existing.status === 'done' || existing.status === 'failed') return;

  updateScan(id, {
    status: 'running',
    startedAt: new Date().toISOString(),
    error: null,
  });

  try {
    if (existing.mode === 'site') {
      await runMultiScan(id, () => auditSite(existing.url, {
        maxPages: existing.maxPages,
        onProgress: progressUpdater(id),
      }), 'site');
      return;
    }

    const pageUrls = normalizeScanUrls(existing);
    if (pageUrls.length > 1) {
      await runMultiScan(id, () => auditUrlList(pageUrls, {
        onProgress: progressUpdater(id),
        titleMode: 'pages',
      }), 'pages');
      return;
    }

    const result = await auditPage(pageUrls[0] || existing.url);
    updateScan(id, {
      status: 'done',
      title: result.title,
      finalUrl: result.finalUrl,
      score: result.score ?? null,
      checks: result.checks || null,
      engines: result.engines || {},
      issues: enrichIssues(result.issues),
      pages: [],
      pagesTotal: 1,
      pagesDone: 1,
      finishedAt: new Date().toISOString(),
      error: null,
    });
    console.log(`[scan ${id}] done "${result.title}" score ${result.score ?? 'n/a'} ${result.issues.length} issues`);
  } catch (error) {
    const message = publicError(error);
    updateScan(id, {
      status: 'failed',
      error: message,
      finishedAt: new Date().toISOString(),
    });
    console.error(`[scan ${id}] failed: ${message}`);
  }
}

function progressUpdater(id) {
  return async (progress) => {
    updateScan(id, {
      pages: progress.pages || [],
      pagesTotal: progress.pagesTotal ?? null,
      pagesDone: progress.pagesDone ?? null,
    });
  };
}

async function runMultiScan(id, run, label) {
  const result = await run();
  updateScan(id, {
    status: 'done',
    title: result.title,
    finalUrl: result.finalUrl,
    score: result.score ?? null,
    checks: result.checks || null,
    engines: result.engines || {},
    issues: enrichIssues(result.issues),
    pages: result.pages || [],
    pagesTotal: result.pagesTotal ?? null,
    pagesDone: result.pagesDone ?? null,
    finishedAt: new Date().toISOString(),
    error: null,
  });
  console.log(
    `[scan ${id}] ${label} done "${result.title}" score ${result.score ?? 'n/a'} ` +
      `${result.pagesDone}/${result.pagesTotal} pages ${result.issues.length} issues`,
  );
}

function normalizeScanUrls(scan) {
  const fromList = Array.isArray(scan.urls)
    ? scan.urls.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  if (fromList.length) return [...new Set(fromList)];
  return scan.url ? [scan.url] : [];
}

function publicError(error) {
  const raw = error instanceof Error ? error.message : 'The scan failed.';
  const line = raw.split('\n')[0].trim();
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(line)) return 'That address could not be resolved.';
  if (/ERR_CONNECTION_REFUSED/i.test(line)) return 'The site refused the connection.';
  if (/ERR_CERT|ERR_SSL|SSL_/i.test(line)) return 'The page certificate could not be trusted.';
  if (/ERR_BLOCKED_BY_CLIENT|blockedbyclient|ERR_UNSAFE_PORT|Local and private addresses/i.test(line)) {
    return 'The page moved to an address that cannot be scanned.';
  }
  if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(line)) {
    return 'The page navigation was interrupted. Try scanning again.';
  }
  if (/Timeout|timed out|took too long/i.test(line)) return 'The page took too long to load.';
  if (/ERR_CONNECTION_TIMED_OUT|ERR_CONNECTION_RESET|ERR_INTERNET_DISCONNECTED|ERR_ADDRESS_UNREACHABLE|ERR_FAILED|net::ERR_/i.test(line)) {
    return 'The page could not be reached.';
  }
  return line.length > 300 ? `${line.slice(0, 297)}...` : (line || 'The scan failed.');
}
