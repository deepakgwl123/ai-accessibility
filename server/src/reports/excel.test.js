import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { buildExcelReport } from './excel.js';

test('Excel report uses Audit Summary, page sheets, and Summary post fixes', async () => {
  const scan = {
    id: 'scan-1',
    url: 'https://example.com/',
    finalUrl: 'https://example.com/',
    finishedAt: '2026-05-01T12:00:00.000Z',
    score: 72,
    checks: { passed: 20, failed: 5, rate: 80 },
    issues: [
      {
        id: 'image-alt',
        category: 'images',
        severity: 'Critical',
        wcag: ['1.1.1'],
        message: 'Images must have alternative text',
        selector: 'img.hero',
        pageUrl: 'https://example.com/',
        html: '<img class="hero" src="a.jpg">',
        impact: 'Missing alt',
      },
      {
        id: 'color-contrast',
        category: 'color',
        severity: 'Serious',
        wcag: ['1.4.3'],
        message: 'Elements must meet minimum color contrast ratio thresholds',
        selector: 'p.faint',
        pageUrl: 'https://example.com/',
        html: '<p class="faint">Low</p>',
        impact: 'Low contrast',
      },
      {
        id: 'label',
        category: 'forms',
        severity: 'Serious',
        wcag: ['1.3.1'],
        message: 'Form elements must have labels',
        selector: '#email',
        pageUrl: 'https://example.com/contact',
        html: '<input id="email">',
        impact: 'Missing label',
      },
      {
        id: 'heading-order',
        category: 'headings',
        severity: 'Moderate',
        wcag: ['1.3.1'],
        message: 'Heading levels should only increase by one',
        selector: 'h3',
        pageUrl: 'https://example.com/contact',
        html: '<h3>Details</h3>',
        impact: 'Skipped level',
      },
    ],
  };

  const buffer = await buildExcelReport(scan);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const names = workbook.worksheets.map((sheet) => sheet.name);
  assert.equal(names[0], 'Audit Summary');
  assert.equal(names.at(-1), 'Summary post fixes');
  assert.ok(names.includes('Homepage'));
  assert.ok(names.includes('Contact'));

  const summary = workbook.getWorksheet('Audit Summary');
  assert.equal(summary.getRow(2).getCell(1).value, 'Accessibility Audit on example.com');
  assert.equal(summary.getRow(5).getCell(1).value, 'Page');
  assert.equal(summary.getRow(5).getCell(3).value, 'Errors');
  assert.equal(summary.getRow(6).getCell(1).value, 'Homepage');
  assert.equal(summary.getRow(6).getCell(3).value, 1);
  assert.equal(summary.getRow(6).getCell(4).value, 1);
  assert.equal(summary.getRow(6).getCell(6).value, 'Requires Attention');

  const post = workbook.getWorksheet('Summary post fixes');
  assert.equal(post.getRow(6).getCell(3).value, 0);
  assert.equal(post.getRow(6).getCell(4).value, 0);
  assert.equal(post.getRow(6).getCell(6).value, 'Done');

  const homepage = workbook.getWorksheet('Homepage');
  assert.match(String(homepage.getRow(1).getCell(1).value), /Homepage/);
  assert.equal(homepage.getRow(4).getCell(2).value, 'Issue');
  assert.equal(homepage.getRow(5).getCell(1).value, 'ERRORS  1');

  // Logo only on Audit Summary / Summary post fixes — not per-page sheets
  assert.ok(summary.getImages().length >= 1);
  assert.equal(homepage.getImages().length, 0);
  assert.equal(workbook.getWorksheet('Summary post fixes').getImages().length >= 1, true);
});
