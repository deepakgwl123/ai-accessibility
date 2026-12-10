import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import ExcelJS from 'exceljs';

process.env.SCAN_DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'audit-fixture-')), 'scans.db');
process.env.SCAN_ALLOW_PRIVATE = '1';
process.env.SCAN_DISABLE_WORKER = '0';

const { app } = await import('./index.js');
const { enqueueScan } = await import('./jobs.js');

const server = app.listen(0);
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;

after(() => server.close());

async function waitForScan(id, timeoutMs = 180000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const response = await fetch(`${base}/api/scans/${id}`);
    assert.equal(response.status, 200);
    const scan = await response.json();
    if (scan.status === 'done' || scan.status === 'failed') return scan;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error(`Scan ${id} did not finish in time.`);
}

async function startScan(url) {
  const created = await fetch(`${base}/api/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  assert.equal(created.status, 202);
  const body = await created.json();
  enqueueScan(body.id);
  return body.id;
}

test('known-bad fixture stores issues, Excel sheets, and a PDF with the same score', async () => {
  const id = await startScan(`${base}/fixtures/bad.html`);
  const scan = await waitForScan(id);
  assert.equal(scan.status, 'done');
  assert.ok(Array.isArray(scan.issues));
  assert.ok(scan.issues.length >= 3);

  const ids = new Set(scan.issues.map((issue) => issue.id));
  assert.ok([...ids].some((rule) => /image-alt|label|button-name|heading-order|color-contrast/.test(rule)));
  assert.ok(scan.issues.every((issue) => issue.explanation !== undefined));
  assert.ok(scan.issues.some((issue) => issue.samples?.html?.after));

  const excelResponse = await fetch(`${base}/api/scans/${id}/report.xlsx`);
  assert.equal(excelResponse.status, 200);
  const excelBuffer = Buffer.from(await excelResponse.arrayBuffer());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(excelBuffer);
  const sheetNames = workbook.worksheets.map((sheet) => sheet.name);
  assert.equal(sheetNames[0], 'Audit Summary');
  assert.equal(sheetNames.at(-1), 'Summary post fixes');
  assert.ok(sheetNames.length >= 3);
  assert.equal(workbook.getWorksheet('Audit Summary').getRow(5).getCell(1).value, 'Page');

  const pdfResponse = await fetch(`${base}/api/scans/${id}/report.pdf`);
  assert.equal(pdfResponse.status, 200);
  assert.match(pdfResponse.headers.get('content-type') || '', /pdf/i);
  const pdfText = Buffer.from(await pdfResponse.arrayBuffer()).toString('latin1');
  if (typeof scan.score === 'number') assert.match(pdfText, new RegExp(String(scan.score)));
}, { timeout: 200000 });

test('good fixture finishes with a high score or few issues', async () => {
  const id = await startScan(`${base}/fixtures/good.html`);
  const scan = await waitForScan(id);
  assert.equal(scan.status, 'done');
  if (typeof scan.score === 'number') assert.ok(scan.score >= 85);
  assert.ok(scan.issues.length < 8);
}, { timeout: 200000 });

test('unreachable URL sets status failed for the dashboard', async () => {
  // Public TEST-NET address: validation passes, the browser scan fails to connect.
  const id = await startScan('https://203.0.113.1/');
  const scan = await waitForScan(id, 120000);
  assert.equal(scan.status, 'failed');
  assert.match(
    scan.error || '',
    /could not be resolved|could not be reached|timed out|refused|took too long|cannot be scanned/i,
  );
}, { timeout: 130000 });
