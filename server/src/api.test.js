import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

process.env.SCAN_DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'audit-')), 'scans.db');
process.env.SCAN_DISABLE_WORKER = '1';
process.env.SCAN_ALLOW_PRIVATE = '';

const { app } = await import('./index.js');
const { updateScan } = await import('./db.js');
const server = app.listen(0);
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;

after(() => server.close());

test('GET /api/health returns ok', async () => {
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test('POST /api/scans rejects localhost and returns a queued record for a public URL', async () => {
  const blocked = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'http://127.0.0.1/admin' }),
  });
  assert.equal(blocked.status, 400);
  const blockedBody = await blocked.json();
  assert.match(blockedBody.error, /private/i);

  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com' }),
  });
  assert.equal(created.status, 202);
  const body = await created.json();
  assert.equal(body.status, 'queued');
  assert.equal(body.url, 'https://example.com/');
  assert.equal(typeof body.id, 'string');

  const loaded = await fetch(`${base}/api/scans/${body.id}`);
  assert.equal(loaded.status, 200);
  const scan = await loaded.json();
  assert.equal(scan.status, 'queued');
  assert.equal(scan.url, 'https://example.com/');
  assert.equal(scan.title, null);
  assert.equal(scan.mode, 'page');
  assert.deepEqual(scan.issues, []);
});

test('POST /api/scans accepts Full Website Scan mode with maxPages', async () => {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/site', mode: 'site', maxPages: 8 }),
  });
  assert.equal(created.status, 202);
  const body = await created.json();
  assert.equal(body.mode, 'site');
  assert.equal(body.maxPages, 8);

  const loaded = await fetch(`${base}/api/scans/${body.id}`);
  const scan = await loaded.json();
  assert.equal(scan.mode, 'site');
  assert.equal(scan.maxPages, 8);
  assert.deepEqual(scan.pages, []);
});

test('POST /api/scans rejects an unknown mode', async () => {
  const response = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/bad-mode', mode: 'crawl' }),
  });
  assert.equal(response.status, 400);
});

test('GET /api/scans lists the newest scans without the issue payload', async () => {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/pricing' }),
  });
  const body = await created.json();
  const response = await fetch(`${base}/api/scans`);
  assert.equal(response.status, 200);
  const scans = await response.json();
  assert.ok(Array.isArray(scans));
  assert.equal(scans[0].id, body.id);
  assert.equal(scans[0].url, 'https://example.com/pricing');
  assert.equal(scans[0].issueCount, 0);
  assert.equal(scans[0].issues, undefined);
});

test('GET /api/scans/:id returns 404 when the scan does not exist', async () => {
  const response = await fetch(`${base}/api/scans/missing`);
  assert.equal(response.status, 404);
});

test('report endpoints require a finished scan and return Excel and PDF', async () => {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/report' }),
  });
  const body = await created.json();

  const notReady = await fetch(`${base}/api/scans/${body.id}/report.xlsx`);
  assert.equal(notReady.status, 409);

  updateScan(body.id, {
    status: 'done',
    title: 'Report page',
    finalUrl: 'https://example.com/report',
    score: 81,
    checks: { passed: 10, failed: 2, rate: 83 },
    finishedAt: new Date().toISOString(),
    issues: [{
      id: 'image-alt',
      source: 'axe',
      category: 'images',
      severity: 'Critical',
      wcag: ['1.1.1'],
      message: 'Images must have alternative text',
      selector: 'img',
      pageUrl: 'https://example.com/report',
      html: '<img src="a.jpg">',
      impact: 'Missing alt',
      helpUrl: '',
      nodeIndex: 0,
    }],
  });

  const excel = await fetch(`${base}/api/scans/${body.id}/report.xlsx`);
  assert.equal(excel.status, 200);
  assert.match(excel.headers.get('content-type') || '', /spreadsheetml/);

  const pdf = await fetch(`${base}/api/scans/${body.id}/report.pdf`);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type') || '', /pdf/);
  const text = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  assert.match(text, /^%PDF/);
  assert.match(text, /203831/);

  const loaded = await fetch(`${base}/api/scans/${body.id}`);
  const scan = await loaded.json();
  assert.equal(scan.issues[0].samples.html.after.includes('alt='), true);
  assert.match(scan.issues[0].explanation, /text alternatives/i);
});

test('POST /api/scans/:id/snapshots saves before and after reports', async () => {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/snapshot' }),
  });
  const body = await created.json();

  const notReady = await fetch(`${base}/api/scans/${body.id}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'before' }),
  });
  assert.equal(notReady.status, 409);

  updateScan(body.id, {
    status: 'done',
    title: 'Snapshot page',
    finalUrl: 'https://example.com/snapshot',
    score: 70,
    finishedAt: new Date().toISOString(),
    issues: [{
      id: 'image-alt',
      source: 'axe',
      category: 'images',
      severity: 'Critical',
      wcag: ['1.1.1'],
      message: 'Images must have alternative text',
      selector: 'img',
      pageUrl: 'https://example.com/snapshot',
      html: '<img src="a.jpg">',
      impact: 'Missing alt',
      helpUrl: '',
      nodeIndex: 0,
    }],
  });

  const badLabel = await fetch(`${base}/api/scans/${body.id}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'maybe' }),
  });
  assert.equal(badLabel.status, 400);

  const before = await fetch(`${base}/api/scans/${body.id}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'before' }),
  });
  assert.equal(before.status, 201);
  const beforeBody = await before.json();
  assert.equal(beforeBody.label, 'before');
  assert.equal(beforeBody.issueCount, 1);

  updateScan(body.id, {
    score: 92,
    issues: [],
  });

  const after = await fetch(`${base}/api/scans/${body.id}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'after' }),
  });
  assert.equal(after.status, 201);
  const afterBody = await after.json();
  assert.equal(afterBody.label, 'after');
  assert.equal(afterBody.issueCount, 0);
  assert.equal(afterBody.score, 92);

  const listed = await fetch(`${base}/api/report-snapshots?scanId=${body.id}`);
  assert.equal(listed.status, 200);
  const items = await listed.json();
  assert.equal(items.length, 2);

  const beforeXlsx = await fetch(`${base}/api/report-snapshots/${beforeBody.id}/report.xlsx`);
  assert.equal(beforeXlsx.status, 200);
  assert.match(beforeXlsx.headers.get('content-type') || '', /spreadsheetml/);
  assert.match(beforeXlsx.headers.get('content-disposition') || '', /before/);
});

test('GET /api/scans/:id/related returns same-host finished scans', async () => {
  const first = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/compare-a' }),
  });
  assert.equal(first.status, 202);
  const firstBody = await first.json();
  updateScan(firstBody.id, {
    status: 'done',
    title: 'Compare A',
    finalUrl: 'https://www.example.com/compare-a',
    score: 70,
    finishedAt: '2026-12-10T08:00:00.000Z',
    issues: [{
      id: 'image-alt',
      source: 'axe',
      category: 'images',
      severity: 'Critical',
      wcag: ['1.1.1'],
      message: 'Missing alt',
      selector: 'img',
      pageUrl: 'https://www.example.com/compare-a',
      html: '<img src="a.jpg">',
      impact: 'Missing alt',
      helpUrl: '',
      nodeIndex: 0,
    }],
  });

  const second = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/compare-b' }),
  });
  assert.equal(second.status, 202);
  const secondBody = await second.json();
  updateScan(secondBody.id, {
    status: 'done',
    title: 'Compare B',
    finalUrl: 'https://example.com/compare-b',
    score: 90,
    finishedAt: '2026-12-10T09:00:00.000Z',
    issues: [],
  });

  const other = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.org/other-site' }),
  });
  assert.equal(other.status, 202);
  const otherBody = await other.json();
  updateScan(otherBody.id, {
    status: 'done',
    title: 'Other site',
    finalUrl: 'https://example.org/other-site',
    score: 50,
    finishedAt: '2026-12-10T10:00:00.000Z',
    issues: [],
  });

  const related = await fetch(`${base}/api/scans/${secondBody.id}/related`);
  assert.equal(related.status, 200);
  const body = await related.json();
  assert.equal(body.host, 'example.com');
  assert.equal(body.currentId, secondBody.id);
  assert.ok(body.scans.length >= 2);
  assert.ok(body.scans.some((item) => item.id === firstBody.id));
  assert.ok(body.scans.some((item) => item.id === secondBody.id));
  assert.ok(body.scans.every((item) => item.id !== otherBody.id));
  const earlier = body.scans.find((item) => item.id === firstBody.id);
  assert.equal(earlier.score, 70);
  assert.equal(earlier.issueCount, 1);
});

test('POST /api/scans/:id/share creates a public share link', async () => {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/share-me' }),
  });
  const body = await created.json();

  const tooEarly = await fetch(`${base}/api/scans/${body.id}/share`, { method: 'POST' });
  assert.equal(tooEarly.status, 409);

  updateScan(body.id, {
    status: 'done',
    title: 'Share page',
    finalUrl: 'https://example.com/share-me',
    score: 88,
    finishedAt: new Date().toISOString(),
    issues: [{
      id: 'image-alt',
      source: 'axe',
      category: 'images',
      severity: 'Critical',
      wcag: ['1.1.1'],
      message: 'Images must have alternative text',
      selector: 'img',
      pageUrl: 'https://example.com/share-me',
      html: '<img src="a.jpg">',
      impact: 'Missing alt',
      helpUrl: '',
      nodeIndex: 0,
    }],
  });

  const shared = await fetch(`${base}/api/scans/${body.id}/share`, { method: 'POST' });
  assert.equal(shared.status, 201);
  const shareBody = await shared.json();
  assert.equal(typeof shareBody.token, 'string');
  assert.match(shareBody.path, /^\/share\//);

  const again = await fetch(`${base}/api/scans/${body.id}/share`, { method: 'POST' });
  const againBody = await again.json();
  assert.equal(againBody.token, shareBody.token);

  const publicScan = await fetch(`${base}/api/share/${shareBody.token}`);
  assert.equal(publicScan.status, 200);
  const publicBody = await publicScan.json();
  assert.equal(publicBody.title, 'Share page');
  assert.equal(publicBody.shared, true);
  assert.equal(publicBody.issues.length, 1);

  const xlsx = await fetch(`${base}/api/share/${shareBody.token}/report.xlsx`);
  assert.equal(xlsx.status, 200);
  assert.match(xlsx.headers.get('content-type') || '', /spreadsheetml/);
});
