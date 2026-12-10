import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import {
  createOrGetScanShare,
  createScan,
  getReportSnapshot,
  getScan,
  getScanShareByToken,
  listRelatedDoneScans,
  listReportSnapshots,
  listScans,
  resetInterruptedScans,
  saveReportSnapshot,
} from './db.js';
import { enqueueScan } from './jobs.js';
import { buildExcelReport } from './reports/excel.js';
import { buildPdfReport } from './reports/pdf.js';
import { enrichIssues } from './solutions/apply.js';
import { clampMaxPages } from './discoverPages.js';
import { assertPublicHttpUrl } from './validateUrl.js';

const app = express();
const port = Number(process.env.PORT || 4010);
const root = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(root, '..', '..', 'client', 'dist');

app.set('trust proxy', true);
app.use(cors());
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use('/fixtures', express.static(path.join(root, '..', 'fixtures')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/scans', async (req, res) => {
  const modeRaw = req.body?.mode;
  const mode = modeRaw === 'site' ? 'site' : 'page';
  if (modeRaw !== undefined && modeRaw !== 'page' && modeRaw !== 'site') {
    res.status(400).json({ error: 'Scan mode must be "page" or "site".' });
    return;
  }

  try {
    const candidates = collectUrlCandidates(req.body);
    if (!candidates.length) {
      res.status(400).json({ error: 'Enter an http or https URL.' });
      return;
    }
    if (mode === 'site' && candidates.length > 1) {
      res.status(400).json({ error: 'Full Website Scan uses one website URL.' });
      return;
    }
    if (mode === 'page' && candidates.length > 20) {
      res.status(400).json({ error: 'Page-Wise Scan supports up to 20 URLs.' });
      return;
    }

    const urls = [];
    for (const candidate of candidates) {
      const parsed = await assertPublicHttpUrl(candidate);
      urls.push(parsed.href);
    }
    const uniqueUrls = [...new Set(urls)];
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    const maxPages = mode === 'site' ? clampMaxPages(req.body?.maxPages) : null;
    createScan({ id, url: uniqueUrls[0], createdAt, mode, maxPages, urls: uniqueUrls });
    if (process.env.SCAN_DISABLE_WORKER !== '1') enqueueScan(id);
    res.status(202).json({ id, status: 'queued', url: uniqueUrls[0], urls: uniqueUrls, mode, maxPages });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Enter an http or https URL.';
    res.status(400).json({ error: message });
  }
});

function collectUrlCandidates(body) {
  const values = [];
  if (Array.isArray(body?.urls)) {
    for (const item of body.urls) {
      if (typeof item === 'string' && item.trim()) values.push(...splitUrlText(item));
    }
  }
  if (typeof body?.url === 'string' && body.url.trim()) {
    values.push(...splitUrlText(body.url));
  }
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function splitUrlText(value) {
  return String(value)
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

app.get('/api/scans', (req, res) => {
  const raw = Number(req.query.limit);
  const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 50) : 20;
  res.json(listScans(limit));
});

app.get('/api/scans/:id', (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  res.json({
    ...scan,
    issues: enrichIssues(scan.issues),
  });
});

app.get('/api/scans/:id/related', (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }

  const related = listRelatedDoneScans(scan.id, 40);
  res.json({
    host: related.host,
    currentId: scan.id,
    scans: related.scans,
  });
});

app.get('/api/scans/:id/report.xlsx', async (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  if (scan.status !== 'done') {
    res.status(409).json({ error: 'The report is ready after the scan finishes.' });
    return;
  }

  try {
    const phase = normalizeReportPhase(req.query.phase);
    const buffer = await buildExcelReport(scan, { phase });
    const suffix = phase ? `-${phase}` : '';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="access-audit${suffix}-${scan.id}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to build the Excel report.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/scans/:id/report.pdf', async (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  if (scan.status !== 'done') {
    res.status(409).json({ error: 'The report is ready after the scan finishes.' });
    return;
  }

  try {
    const buffer = await buildPdfReport(scan);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="access-audit-${scan.id}.pdf"`);
    res.send(buffer);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to build the PDF report.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/report-snapshots', (req, res) => {
  const raw = Number(req.query.limit);
  const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 100) : 50;
  const scanId = typeof req.query.scanId === 'string' && req.query.scanId.trim()
    ? req.query.scanId.trim()
    : null;
  res.json(listReportSnapshots({ scanId, limit }).map(publicSnapshot));
});

app.post('/api/scans/:id/snapshots', (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  if (scan.status !== 'done') {
    res.status(409).json({ error: 'Save the report after the scan finishes.' });
    return;
  }

  const label = normalizeReportPhase(req.body?.label);
  if (!label) {
    res.status(400).json({ error: 'Choose "before" or "after" for the saved report.' });
    return;
  }

  const snapshot = saveReportSnapshot({
    id: randomUUID(),
    scanId: scan.id,
    label,
    scan,
    createdAt: new Date().toISOString(),
  });
  res.status(201).json(publicSnapshot(snapshot));
});

app.get('/api/scans/:id/snapshots', (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  res.json(listReportSnapshots({ scanId: scan.id, limit: 20 }).map(publicSnapshot));
});

app.get('/api/report-snapshots/:id/report.xlsx', async (req, res) => {
  const snapshot = getReportSnapshot(req.params.id);
  if (!snapshot?.scan) {
    res.status(404).json({ error: 'Saved report not found.' });
    return;
  }

  try {
    const buffer = await buildExcelReport(snapshot.scan, { phase: snapshot.label });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="access-audit-${snapshot.label}-${snapshot.id}.xlsx"`,
    );
    res.send(Buffer.from(buffer));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to build the Excel report.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/scans/:id/share', (req, res) => {
  const scan = getScan(req.params.id);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  if (scan.status !== 'done') {
    res.status(409).json({ error: 'Share the report after the scan finishes.' });
    return;
  }

  const share = createOrGetScanShare({
    token: randomUUID().replace(/-/g, ''),
    scanId: scan.id,
    createdAt: new Date().toISOString(),
  });
  const path = `/share/${share.token}`;

  res.status(201).json({
    token: share.token,
    scanId: share.scanId,
    createdAt: share.createdAt,
    path,
    url: absoluteShareUrl(req, path),
  });
});

app.get('/api/share/:token', (req, res) => {
  const share = getScanShareByToken(req.params.token);
  if (!share) {
    res.status(404).json({ error: 'Shared report not found.' });
    return;
  }

  const scan = getScan(share.scanId);
  if (!scan || scan.status !== 'done') {
    res.status(404).json({ error: 'Shared report not found.' });
    return;
  }

  res.json({
    ...scan,
    issues: enrichIssues(scan.issues),
    shared: true,
    shareToken: share.token,
  });
});

app.get('/api/share/:token/report.xlsx', async (req, res) => {
  const share = getScanShareByToken(req.params.token);
  if (!share) {
    res.status(404).json({ error: 'Shared report not found.' });
    return;
  }

  const scan = getScan(share.scanId);
  if (!scan || scan.status !== 'done') {
    res.status(404).json({ error: 'Shared report not found.' });
    return;
  }

  try {
    const buffer = await buildExcelReport(scan);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="access-audit-shared-${share.token.slice(0, 8)}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to build the Excel report.';
    res.status(500).json({ error: message });
  }
});

function normalizeReportPhase(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === 'before' || raw === 'after') return raw;
  return null;
}

function absoluteShareUrl(req, path) {
  const railwayDomain = String(process.env.RAILWAY_PUBLIC_DOMAIN || '').trim();
  const railwayUrl = railwayDomain
    ? `https://${railwayDomain.replace(/^https?:\/\//i, '')}`
    : '';
  const configured = String(
    process.env.SHARE_BASE_URL || process.env.PUBLIC_APP_URL || railwayUrl || '',
  )
    .trim()
    .replace(/\/$/, '');
  if (configured) return `${configured}${path}`;

  const forwardedHost = String(req.get('x-forwarded-host') || '').split(',')[0].trim();
  const host = forwardedHost || String(req.get('host') || '').trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)) return null;

  const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
  const proto = forwardedProto || (req.secure ? 'https' : 'http');
  return `${proto}://${host}${path}`;
}

function publicSnapshot(snapshot) {
  return {
    id: snapshot.id,
    scanId: snapshot.scanId,
    label: snapshot.label,
    url: snapshot.url,
    title: snapshot.title,
    score: snapshot.score,
    issueCount: snapshot.issueCount,
    createdAt: snapshot.createdAt,
  };
}

// Production/share-ready UI: bundled app needs far fewer requests than Vite dev (works on free tunnels).
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false }));
  app.get(/^\/(?!api\/|fixtures\/).*/, (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'), (error) => {
      if (error) next(error);
    });
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  resetInterruptedScans();
  app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
    if (fs.existsSync(clientDist)) {
      console.log(`UI also served from ${clientDist}`);
    }
  });
}

export { app };
