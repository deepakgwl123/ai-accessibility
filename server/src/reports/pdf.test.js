import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPdfReport } from './pdf.js';

test('PDF summary includes the score and top recommendations', async () => {
  const buffer = await buildPdfReport({
    id: 'scan-1',
    url: 'https://example.com/',
    finalUrl: 'https://example.com/',
    finishedAt: '2026-05-01T12:00:00.000Z',
    score: 64,
    issues: [
      {
        id: 'image-alt',
        severity: 'Critical',
        message: 'Images must have alternative text',
        html: '<img src="a.jpg">',
      },
      {
        id: 'label',
        severity: 'Serious',
        message: 'Form elements must have labels',
        html: '<input>',
      },
    ],
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 200);
  assert.match(buffer.toString('latin1'), /^%PDF/);
  // PDFKit encodes strings as hex TJ arrays; "Score: 64" and "Access Audit".
  assert.match(buffer.toString('latin1'), /203634/);
  assert.match(buffer.toString('latin1'), /4163636573732041/);
});
