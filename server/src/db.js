import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const defaultPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'scans.db');
const dbPath = process.env.SCAN_DB_PATH || defaultPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    final_url TEXT,
    title TEXT,
    status TEXT NOT NULL,
    error TEXT,
    started_at TEXT,
    finished_at TEXT,
    created_at TEXT NOT NULL,
    issues_json TEXT NOT NULL DEFAULT '[]'
  );
`);

ensureColumn('score', 'ALTER TABLE scans ADD COLUMN score INTEGER');
ensureColumn('engines_json', "ALTER TABLE scans ADD COLUMN engines_json TEXT NOT NULL DEFAULT '{}'");
ensureColumn('checks_json', "ALTER TABLE scans ADD COLUMN checks_json TEXT NOT NULL DEFAULT '{}'");
ensureColumn('mode', "ALTER TABLE scans ADD COLUMN mode TEXT NOT NULL DEFAULT 'page'");
ensureColumn('max_pages', 'ALTER TABLE scans ADD COLUMN max_pages INTEGER');
ensureColumn('pages_json', "ALTER TABLE scans ADD COLUMN pages_json TEXT NOT NULL DEFAULT '[]'");
ensureColumn('pages_total', 'ALTER TABLE scans ADD COLUMN pages_total INTEGER');
ensureColumn('pages_done', 'ALTER TABLE scans ADD COLUMN pages_done INTEGER');
ensureColumn('urls_json', "ALTER TABLE scans ADD COLUMN urls_json TEXT NOT NULL DEFAULT '[]'");

db.exec(`
  CREATE TABLE IF NOT EXISTS report_snapshots (
    id TEXT PRIMARY KEY,
    scan_id TEXT NOT NULL,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT,
    score INTEGER,
    issue_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    scan_json TEXT NOT NULL,
    UNIQUE(scan_id, label)
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS scan_shares (
    token TEXT PRIMARY KEY,
    scan_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );
`);

export function createScan({ id, url, createdAt, mode = 'page', maxPages = null, urls = [] }) {
  const targetUrls = Array.isArray(urls) && urls.length ? urls : [url];
  db.prepare(`
    INSERT INTO scans (id, url, status, created_at, issues_json, mode, max_pages, pages_json, urls_json)
    VALUES (?, ?, 'queued', ?, '[]', ?, ?, '[]', ?)
  `).run(
    id,
    url,
    createdAt,
    mode === 'site' ? 'site' : 'page',
    mode === 'site' ? maxPages : null,
    JSON.stringify(targetUrls),
  );
}

export function updateScan(id, fields) {
  const columns = {
    finalUrl: 'final_url',
    title: 'title',
    status: 'status',
    error: 'error',
    startedAt: 'started_at',
    finishedAt: 'finished_at',
    issues: 'issues_json',
    score: 'score',
    engines: 'engines_json',
    checks: 'checks_json',
    mode: 'mode',
    maxPages: 'max_pages',
    pages: 'pages_json',
    pagesTotal: 'pages_total',
    pagesDone: 'pages_done',
    urls: 'urls_json',
  };
  const sets = [];
  const values = [];

  for (const [key, column] of Object.entries(columns)) {
    if (fields[key] !== undefined) {
      sets.push(`${column} = ?`);
      const jsonKeys = key === 'issues' || key === 'engines' || key === 'checks' || key === 'pages' || key === 'urls';
      values.push(jsonKeys ? JSON.stringify(fields[key]) : fields[key]);
    }
  }

  if (!sets.length) return;
  values.push(id);
  db.prepare(`UPDATE scans SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

export function listScans(limit = 20) {
  const rows = db.prepare(`
    SELECT * FROM scans
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);
  return rows.map(mapScanSummary);
}

/**
 * Finished scans for the same website host as the given scan (for score comparison).
 */
export function listRelatedDoneScans(scanId, limit = 40) {
  const current = getScan(scanId);
  if (!current) return { host: '', scans: [] };

  const host = normalizeSiteHost(current.finalUrl || current.url);
  if (!host) return { host: '', scans: [] };

  const capped = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 100) : 40;
  const rows = db.prepare(`
    SELECT * FROM scans
    WHERE status = 'done'
    ORDER BY COALESCE(finished_at, created_at) DESC
    LIMIT 300
  `).all();

  const scans = rows
    .map(mapScanSummary)
    .filter((item) => normalizeSiteHost(item.finalUrl || item.url) === host)
    .slice(0, capped);

  return { host, scans };
}

export function normalizeSiteHost(value) {
  try {
    const host = new URL(String(value || '')).hostname.toLowerCase().replace(/\.$/, '');
    return host.replace(/^www\./, '');
  } catch {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
  }
}

function mapScanSummary(row) {
  const scan = mapRow(row);
  const severity = { Critical: 0, Serious: 0, Moderate: 0, Minor: 0 };
  for (const issue of scan.issues) {
    if (severity[issue.severity] !== undefined) severity[issue.severity] += 1;
  }
  return {
    id: scan.id,
    url: scan.url,
    finalUrl: scan.finalUrl,
    title: scan.title,
    status: scan.status,
    error: scan.error,
    score: scan.score,
    checks: scan.checks,
    mode: scan.mode,
    pagesTotal: scan.pagesTotal,
    pagesDone: scan.pagesDone,
    createdAt: scan.createdAt,
    finishedAt: scan.finishedAt,
    issueCount: scan.issues.length,
    severity,
  };
}

export function getScan(id) {
  const row = db.prepare('SELECT * FROM scans WHERE id = ?').get(id);
  return row ? mapRow(row) : null;
}

export function saveReportSnapshot({ id, scanId, label, scan, createdAt }) {
  const normalized = label === 'after' ? 'after' : 'before';
  const issues = Array.isArray(scan?.issues) ? scan.issues : [];
  db.prepare(`
    INSERT INTO report_snapshots (
      id, scan_id, label, url, title, score, issue_count, created_at, scan_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scan_id, label) DO UPDATE SET
      id = excluded.id,
      url = excluded.url,
      title = excluded.title,
      score = excluded.score,
      issue_count = excluded.issue_count,
      created_at = excluded.created_at,
      scan_json = excluded.scan_json
  `).run(
    id,
    scanId,
    normalized,
    scan.finalUrl || scan.url || '',
    scan.title || null,
    scan.score === null || scan.score === undefined ? null : scan.score,
    issues.length,
    createdAt,
    JSON.stringify(scan),
  );
  return getReportSnapshot(id);
}

export function listReportSnapshots({ scanId = null, limit = 50 } = {}) {
  const capped = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 100) : 50;
  const rows = scanId
    ? db.prepare(`
        SELECT * FROM report_snapshots
        WHERE scan_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `).all(scanId, capped)
    : db.prepare(`
        SELECT * FROM report_snapshots
        ORDER BY created_at DESC
        LIMIT ?
      `).all(capped);
  return rows.map(mapSnapshotRow);
}

export function getReportSnapshot(id) {
  const row = db.prepare('SELECT * FROM report_snapshots WHERE id = ?').get(id);
  return row ? mapSnapshotRow(row) : null;
}

export function createOrGetScanShare({ token, scanId, createdAt }) {
  const existing = db.prepare('SELECT * FROM scan_shares WHERE scan_id = ?').get(scanId);
  if (existing) return mapShareRow(existing);

  db.prepare(`
    INSERT INTO scan_shares (token, scan_id, created_at)
    VALUES (?, ?, ?)
  `).run(token, scanId, createdAt);

  return getScanShareByToken(token);
}

export function getScanShareByToken(token) {
  const row = db.prepare('SELECT * FROM scan_shares WHERE token = ?').get(token);
  return row ? mapShareRow(row) : null;
}

export function getScanShareByScanId(scanId) {
  const row = db.prepare('SELECT * FROM scan_shares WHERE scan_id = ?').get(scanId);
  return row ? mapShareRow(row) : null;
}

function mapShareRow(row) {
  return {
    token: row.token,
    scanId: row.scan_id,
    createdAt: row.created_at,
  };
}

export function resetInterruptedScans() {
  db.prepare(`
    UPDATE scans
    SET status = 'failed',
        error = 'The scan was interrupted when the server restarted.',
        finished_at = COALESCE(finished_at, ?)
    WHERE status IN ('queued', 'running')
  `).run(new Date().toISOString());
}

function mapRow(row) {
  return {
    id: row.id,
    url: row.url,
    finalUrl: row.final_url,
    title: row.title,
    status: row.status,
    error: row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    score: row.score === null || row.score === undefined ? null : row.score,
    checks: parseChecks(row.checks_json),
    engines: parseEngines(row.engines_json),
    issues: parseIssues(row.issues_json),
    mode: row.mode === 'site' ? 'site' : 'page',
    maxPages: row.max_pages === null || row.max_pages === undefined ? null : Number(row.max_pages),
    pages: parsePages(row.pages_json),
    pagesTotal: row.pages_total === null || row.pages_total === undefined ? null : Number(row.pages_total),
    pagesDone: row.pages_done === null || row.pages_done === undefined ? null : Number(row.pages_done),
    urls: parsePages(row.urls_json),
  };
}

function ensureColumn(name, statement) {
  const columns = db.prepare('PRAGMA table_info(scans)').all();
  if (!columns.some((column) => column.name === name)) db.exec(statement);
}

function mapSnapshotRow(row) {
  let scan = null;
  try {
    const parsed = JSON.parse(row.scan_json || 'null');
    scan = parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    scan = null;
  }
  return {
    id: row.id,
    scanId: row.scan_id,
    label: row.label === 'after' ? 'after' : 'before',
    url: row.url,
    title: row.title,
    score: row.score === null || row.score === undefined ? null : row.score,
    issueCount: Number(row.issue_count) || 0,
    createdAt: row.created_at,
    scan,
  };
}

function parseChecks(value) {
  try {
    const parsed = JSON.parse(value || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const passed = Number(parsed.passed);
    const failed = Number(parsed.failed);
    if (!Number.isFinite(passed) || !Number.isFinite(failed)) return null;
    const rate = parsed.rate === null || parsed.rate === undefined ? null : Number(parsed.rate);
    return {
      passed,
      failed,
      rate: Number.isFinite(rate) ? rate : null,
    };
  } catch {
    return null;
  }
}

function parseEngines(value) {
  try {
    const parsed = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseIssues(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parsePages(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
