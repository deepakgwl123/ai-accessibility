import PDFDocument from 'pdfkit';
import { enrichIssues } from '../solutions/apply.js';

const SEVERITY_RANK = { Critical: 0, Serious: 1, Moderate: 2, Minor: 3 };

export async function buildPdfReport(scan) {
  const issues = enrichIssues(scan.issues || []);
  const counts = { Critical: 0, Serious: 0, Moderate: 0, Minor: 0 };
  for (const issue of issues) {
    if (counts[issue.severity] !== undefined) counts[issue.severity] += 1;
  }

  const top = [...issues]
    .sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9))
    .slice(0, 10);

  const pages = Array.isArray(scan.pages) ? scan.pages : [];
  const isSite = scan.mode === 'site' || pages.length > 1;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'LETTER', compress: false });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#221827').text(
      isSite ? 'Access Audit — Full Website Summary' : 'Access Audit summary',
      { underline: false },
    );
    doc.moveDown(0.6);
    doc.fontSize(11).fillColor('#000000');
    doc.text(`Site URL: ${scan.finalUrl || scan.url || ''}`);
    doc.text(`Scan type: ${isSite ? 'Full Website Scan' : 'Page-Wise (Single Page)'}`);
    doc.text(`Scan date: ${formatDate(scan.finishedAt || scan.createdAt)}`);
    doc.text(`Score: ${scan.score ?? '—'}`);
    doc.moveDown(0.5);
    doc.text(
      `Severity counts — Critical ${counts.Critical}, Serious ${counts.Serious}, Moderate ${counts.Moderate}, Minor ${counts.Minor}`,
    );

    if (isSite && pages.length) {
      doc.moveDown(0.8);
      doc.fontSize(13).fillColor('#221827').text('Pages');
      doc.moveDown(0.35);
      doc.fontSize(10).fillColor('#000000');
      pages.slice(0, 40).forEach((page, index) => {
        const label = page.finalUrl || page.url || `Page ${index + 1}`;
        const score = typeof page.score === 'number' ? page.score : '—';
        const status = page.status || '—';
        doc.text(`${index + 1}. [${status}] score ${score} · ${oneLine(label, 110)}`);
      });
    }

    doc.moveDown(0.8);
    doc.fontSize(13).fillColor('#221827').text('Top 10 issues');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#000000');

    if (!top.length) {
      doc.text('No issues were reported for this page.');
    } else {
      top.forEach((issue, index) => {
        const recommendation = issue.recommendation || issue.message || 'Review this issue.';
        const pageBit = issue.pageUrl ? ` · ${shortPath(issue.pageUrl)}` : '';
        doc.text(`${index + 1}. [${issue.severity}] ${issue.message}${pageBit}`);
        doc.text(`   ${oneLine(recommendation)}`, { indent: 12 });
        doc.moveDown(0.35);
      });
    }

    doc.end();
  });
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function oneLine(value, max = 160) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function shortPath(href) {
  try {
    const url = new URL(href);
    return `${url.pathname || '/'}${url.search || ''}`.slice(0, 60);
  } catch {
    return String(href || '').slice(0, 60);
  }
}
