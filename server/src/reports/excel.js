import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { enrichIssues } from '../solutions/apply.js';

/* Galaxy Weblinks Excel brand — matched to audit summary screenshot */
const COLORS = {
  purple: 'FF4C2C5C',
  purpleDark: 'FF302038',
  white: 'FFFFFFFF',
  ink: 'FF221827',
  cream: 'FFFFF5E6',
  gold: 'FFFFAA01',
  statusOrange: 'FFE65100',
  errorBg: 'FFFCE4EC',
  errorText: 'FF8B3A3A',
  contrastBg: 'FFFFF3E0',
  contrastText: 'FFE65100',
  statusBg: 'FFFFF5E6',
  statusText: 'FFE65100',
  alertBar: 'FF523972',
  errorBar: 'FFC62828',
  contrastBar: 'FFEBA00B',
  critical: 'FFC62828',
  high: 'FFE65100',
  medium: 'FFFFAA01',
  low: 'FF2E7D32',
  muted: 'FF6B6270',
  totalErrorBg: 'FFB71C1C',
  totalContrastBg: 'FFEBA00B',
  totalAlertBg: 'FF523972',
  lightError: 'FFF8BBD0',
  lightContrast: 'FFFFCC80',
  lightAlert: 'FFE8DEEF',
  border: 'FFD0D0D0',
};

const LOGO_ON_DARK = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'assets',
  'galaxy-logo-on-dark.png',
);

export async function buildExcelReport(scan, options = {}) {
  const phase = options.phase === 'after' ? 'after' : options.phase === 'before' ? 'before' : null;
  const issues = enrichIssues(scan.issues || []);
  const pages = groupByPage(scan, issues);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Galaxy Weblinks Access Audit';
  workbook.created = new Date();

  const logoId = addWorkbookLogo(workbook);

  addAuditSummary(workbook, scan, pages, { postFix: false, logoId, phase });
  for (const page of pages) addPageSheet(workbook, scan, page, { phase });
  addAuditSummary(workbook, scan, pages, { postFix: true, logoId, phase });

  return workbook.xlsx.writeBuffer();
}

function addWorkbookLogo(workbook) {
  if (!fs.existsSync(LOGO_ON_DARK)) return null;
  return workbook.addImage({
    filename: LOGO_ON_DARK,
    extension: 'png',
  });
}

function addAuditSummary(workbook, scan, pages, { postFix, logoId, phase = null }) {
  const sheet = workbook.addWorksheet(postFix ? 'Summary post fixes' : 'Audit Summary');
  sheet.views = [{ showGridLines: false }];
  sheet.columns = [
    { width: 24 },
    { width: 14 },
    { width: 12 },
    { width: 16 },
    { width: 12 },
    { width: 20 },
  ];

  const host = hostFromUrl(scan.finalUrl || scan.url);
  const dateLabel = formatDate(scan.finishedAt || scan.createdAt);
  const phaseLabel = phase === 'after' ? 'After Fix' : phase === 'before' ? 'Before Fix' : null;
  const scanLabel = scan.mode === 'site'
    ? `Full Website Accessibility Audit on ${host}`
    : `Accessibility Audit on ${host}`;
  const titled = phaseLabel ? `${scanLabel} (${phaseLabel})` : scanLabel;
  const metaParts = [`Standard: WCAG 2.2 AA`, `Date: ${dateLabel}`];
  if (phaseLabel) metaParts.push(`Report: ${phaseLabel}`);

  writeBrandHeader(sheet, {
    title: titled,
    meta: metaParts.join(' | '),
    logoId,
  });

  const headerRow = sheet.getRow(5);
  ['Page', 'Score', 'Errors', 'Contrast Errors', 'Alerts', 'Status'].forEach((label, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = label;
    styleHeaderCell(cell);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  headerRow.height = 22;

  let totals = { errors: 0, contrast: 0, alerts: 0 };
  pages.forEach((page, index) => {
    const row = sheet.getRow(6 + index);
    const errors = postFix ? 0 : page.errorCount;
    const contrast = postFix ? 0 : page.contrastCount;
    const alerts = page.alertCount;
    const status = postFix || (errors === 0 && contrast === 0) ? 'Done' : 'Requires Attention';

    row.getCell(1).value = page.name;
    row.getCell(2).value = scoreOutOfTen(page.score);
    row.getCell(3).value = errors;
    row.getCell(4).value = contrast;
    row.getCell(5).value = alerts;
    row.getCell(6).value = status;
    styleSummaryDataRow(row, { postFix, status });

    totals.errors += errors;
    totals.contrast += contrast;
    totals.alerts += alerts;
  });

  const totalRow = sheet.getRow(6 + pages.length + 1);
  totalRow.getCell(1).value = 'TOTAL';
  totalRow.getCell(3).value = totals.errors;
  totalRow.getCell(4).value = totals.contrast;
  totalRow.getCell(5).value = postFix ? `Remaining alerts: ${totals.alerts}` : totals.alerts;
  for (let col = 1; col <= 6; col += 1) {
    const cell = totalRow.getCell(col);
    cell.fill = solid(COLORS.purple);
    cell.font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 11 };
    cell.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle' };
  }
  totalRow.height = 22;
}

function addPageSheet(workbook, scan, page, { phase = null } = {}) {
  const sheet = workbook.addWorksheet(safeSheetName(page.name));
  sheet.views = [{ showGridLines: false }];
  sheet.columns = [
    { width: 6 },
    { width: 42 },
    { width: 10 },
    { width: 12 },
    { width: 65 },
  ];

  const dateLabel = formatDate(scan.finishedAt || scan.createdAt);
  const phaseLabel = phase === 'after' ? 'After Fix' : phase === 'before' ? 'Before Fix' : null;
  const meta = phaseLabel
    ? `URL: ${page.url} | Audit — ${dateLabel} | ${phaseLabel}`
    : `URL: ${page.url} | Audit — ${dateLabel}`;
  writePageHeader(sheet, {
    title: `${page.name} — Accessibility Issues`,
    meta,
  });

  const headerRow = sheet.getRow(4);
  ['#', 'Issue', 'Count', 'Severity', 'Recommendation'].forEach((label, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = label;
    styleHeaderCell(cell);
    cell.alignment = {
      horizontal: index === 1 || index === 4 ? 'left' : 'center',
      vertical: 'middle',
    };
  });

  let rowNumber = 5;
  let index = 1;
  const sections = [
    { items: page.errorItems, label: 'ERRORS', fill: COLORS.errorBar, kind: 'errors' },
    { items: page.contrastItems, label: 'CONTRAST ERRORS', fill: COLORS.contrastBar, kind: 'contrast' },
    { items: page.alertItems, label: 'ALERTS', fill: COLORS.alertBar, kind: 'alerts' },
  ];

  for (const section of sections) {
    if (!section.items.length) continue;

    const sectionTotal = section.items.reduce((sum, item) => sum + (item.count || 0), 0);
    const bar = sheet.getRow(rowNumber);
    sheet.mergeCells(rowNumber, 1, rowNumber, 5);
    bar.getCell(1).value = `${section.label}  ${sectionTotal}`;
    bar.getCell(1).fill = solid(section.fill);
    bar.getCell(1).font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 11 };
    bar.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
    rowNumber += 1;

    for (const group of section.items) {
      const row = sheet.getRow(rowNumber);
      const severity = reportSeverity(group.severity, section.kind);
      row.getCell(1).value = index;
      row.getCell(2).value = group.message;
      row.getCell(3).value = group.count;
      row.getCell(4).value = severity.label;
      row.getCell(5).value = group.recommendation;
      styleIssueRow(row, severity);
      index += 1;
      rowNumber += 1;
    }
  }

  rowNumber += 1;
  writeTotalPair(sheet, rowNumber, 'Total Errors:', page.errorCount, COLORS.totalErrorBg, COLORS.lightError, COLORS.errorText);
  writeTotalPair(sheet, rowNumber + 1, 'Total Contrast Errors:', page.contrastCount, COLORS.totalContrastBg, COLORS.lightContrast, COLORS.contrastText);
  writeTotalPair(sheet, rowNumber + 2, 'Total Alerts:', page.alertCount, COLORS.totalAlertBg, COLORS.lightAlert, 'FF33691E');
}

function groupByPage(scan, issues) {
  const map = new Map();
  const fallbackUrl = scan.finalUrl || scan.url || '';
  const scoreByUrl = buildPageScoreMap(scan.pages);

  const ensure = (url) => {
    if (!map.has(url)) {
      map.set(url, {
        url,
        name: pageNameFromUrl(url),
        score: scoreByUrl.get(url) ?? scan.score,
        errorGroups: new Map(),
        contrastGroups: new Map(),
        alertGroups: new Map(),
      });
    }
    return map.get(url);
  };

  for (const page of scan.pages || []) {
    const url = page.finalUrl || page.url;
    if (url) ensure(url);
  }

  if (!issues.length && !map.size) ensure(fallbackUrl || '(unknown)');

  for (const issue of issues) {
    const page = ensure(issue.pageUrl || fallbackUrl || '(unknown)');
    const bucket = classifyIssue(issue);
    const groups = page[`${bucket}Groups`];
    const title = friendlyIssueName(issue);
    const key = normalizeKey(title);
    if (!groups.has(key)) {
      groups.set(key, {
        id: issue.id,
        message: title,
        recommendation: oneLine(issue.recommendation || issue.message || ''),
        severity: issue.severity || 'Moderate',
        count: 0,
      });
    }
    groups.get(key).count += 1;
  }

  const usedNames = new Map();
  return [...map.values()].map((page) => {
    const errorItems = [...page.errorGroups.values()];
    const contrastItems = [...page.contrastGroups.values()];
    const alertItems = [...page.alertGroups.values()];
    const base = page.name;
    const seen = usedNames.get(base) || 0;
    usedNames.set(base, seen + 1);
    const name = seen ? `${base} ${seen + 1}` : base;

    return {
      url: page.url,
      name,
      score: page.score,
      errorCount: sumCounts(errorItems),
      contrastCount: sumCounts(contrastItems),
      alertCount: sumCounts(alertItems),
      errorItems,
      contrastItems,
      alertItems,
    };
  });
}

function classifyIssue(issue) {
  if (issue.category === 'color' || /color-contrast/i.test(issue.id || '') || /contrast/i.test(issue.message || '')) {
    return 'contrast';
  }
  if (issue.severity === 'Critical' || issue.severity === 'Serious') return 'error';
  return 'alert';
}

function reportSeverity(severity, kind) {
  if (kind === 'contrast') return { label: 'High', color: COLORS.high };
  if (kind === 'errors') return { label: 'Critical', color: COLORS.critical };
  if (severity === 'Minor') return { label: 'Low', color: COLORS.low };
  return { label: 'Medium', color: COLORS.medium };
}

function friendlyIssueName(issue) {
  const known = {
    'image-alt': 'Missing Alt Text on Images',
    'input-image-alt': 'Missing Alt Text on Image Inputs',
    'area-alt': 'Missing Alt Text on Image Map Areas',
    'button-name': 'Empty Buttons',
    'input-button-name': 'Empty Buttons',
    'aria-command-name': 'Empty Buttons',
    'link-name': 'Empty or Unnamed Links',
    label: 'Missing Form Labels',
    'heading-order': 'Skipped Heading Levels',
    'empty-heading': 'Empty Headings',
    'page-has-heading-one': 'Missing Page Heading (h1)',
    'color-contrast': 'Insufficient Text Contrast (Normal + Large)',
    'html-has-lang': 'Missing Language Attribute',
    'duplicate-id': 'Duplicate IDs',
    'duplicate-id-active': 'Duplicate IDs on Active Elements',
    'aria-allowed-attr': 'Invalid ARIA Attributes',
    'aria-roles': 'Invalid ARIA Roles',
    'aria-required-attr': 'Missing Required ARIA Attributes',
    'aria-labelledby': 'Broken aria-labelledby References',
    'aria-input-field-name': 'ARIA Input Fields Missing Accessible Name',
    tabindex: 'Positive Tabindex Values',
    'focus-visible': 'Missing Visible Focus Indicator',
    'status-message': 'Status Messages Without Live Regions',
    'click-events-have-key-events': 'Clickable Elements Without Keyboard Support',
  };
  if (known[issue.id]) return known[issue.id];
  const text = normalizeKey(`${issue.id || ''} ${issue.message || ''}`);
  if (/empty button|button-name|buttons must have discernible|button does not have an accessible name|aria-command-name|input-button-name/.test(text)) {
    return 'Empty Buttons';
  }
  if (/aria-input-field-name|aria input fields?.{0,40}accessible name|input fields? (must have|do not have) accessible names?/.test(text)) {
    return 'ARIA Input Fields Missing Accessible Name';
  }
  if (/link-name|empty or unnamed links|links must have discernible/.test(text)) {
    return 'Empty or Unnamed Links';
  }
  if (/color-contrast|contrast ratio|insufficient.{0,20}contrast|text contrast/.test(text)) {
    return 'Insufficient Text Contrast (Normal + Large)';
  }
  if (/image-alt|missing alt|alternative text/.test(text)) {
    return 'Missing Alt Text on Images';
  }
  return issue.message || issue.id || 'Accessibility issue';
}

function writeBrandHeader(sheet, { title, meta, logoId }) {
  sheet.mergeCells('A1:F1');
  sheet.mergeCells('A2:F2');
  sheet.mergeCells('A3:F3');

  const brandRow = sheet.getRow(1);
  brandRow.height = 52;
  paintMerged(sheet, 1, COLORS.purple);
  brandRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  if (logoId == null) {
    brandRow.getCell(1).value = 'Galaxy Weblinks';
    brandRow.getCell(1).font = { bold: true, color: { argb: COLORS.gold }, name: 'Calibri', size: 18 };
  } else {
    sheet.addImage(logoId, {
      tl: { col: 2.15, row: 0.2 },
      ext: { width: 160, height: 48 },
    });
  }

  const titleRow = sheet.getRow(2);
  titleRow.getCell(1).value = title;
  titleRow.getCell(1).font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 14 };
  titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  titleRow.height = 26;
  paintMerged(sheet, 2, COLORS.purple);

  const metaRow = sheet.getRow(3);
  metaRow.getCell(1).value = meta;
  metaRow.getCell(1).font = { color: { argb: COLORS.white }, name: 'Calibri', size: 11 };
  metaRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  metaRow.height = 22;
  paintMerged(sheet, 3, COLORS.purpleDark);

  // Spacer row (matches reference workbook)
  sheet.getRow(4).height = 10;
}

function writePageHeader(sheet, { title, meta }) {
  sheet.mergeCells('A1:E1');
  sheet.mergeCells('A2:E2');

  const titleRow = sheet.getRow(1);
  titleRow.getCell(1).value = title;
  titleRow.getCell(1).font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 13 };
  titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  titleRow.height = 26;
  paintMerged(sheet, 1, COLORS.purple, 5);

  const metaRow = sheet.getRow(2);
  metaRow.getCell(1).value = meta;
  metaRow.getCell(1).font = { color: { argb: COLORS.white }, name: 'Calibri', size: 10 };
  metaRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  metaRow.height = 20;
  paintMerged(sheet, 2, COLORS.purpleDark, 5);

  sheet.getRow(3).height = 8;
}

function writeTotalPair(sheet, rowNumber, label, value, labelFill, valueFill, valueColor) {
  const row = sheet.getRow(rowNumber);
  sheet.mergeCells(rowNumber, 1, rowNumber, 2);
  row.getCell(1).value = label;
  row.getCell(1).fill = solid(labelFill);
  row.getCell(1).font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 11 };
  row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
  row.getCell(2).fill = solid(labelFill);

  row.getCell(3).value = value;
  row.getCell(3).fill = solid(valueFill);
  row.getCell(3).font = { bold: true, color: { argb: valueColor }, name: 'Calibri', size: 11 };
  row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
  row.getCell(3).border = thinBorder();
}

function styleSummaryDataRow(row, { postFix, status }) {
  const needsAttention = status === 'Requires Attention';

  for (let col = 1; col <= 6; col += 1) {
    const cell = row.getCell(col);
    cell.border = thinBorder();
    cell.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle' };
    cell.font = { name: 'Calibri', size: 11, color: { argb: COLORS.ink }, bold: col === 1 };
    if (col === 1) {
      cell.fill = solid(COLORS.white);
    } else {
      cell.fill = solid(COLORS.cream);
    }
  }

  row.getCell(3).font = { name: 'Calibri', size: 11, color: { argb: COLORS.errorText }, bold: true };
  row.getCell(4).font = { name: 'Calibri', size: 11, color: { argb: COLORS.contrastText }, bold: true };

  if (needsAttention) {
    row.getCell(3).fill = solid(COLORS.errorBg);
    row.getCell(4).fill = solid(COLORS.contrastBg);
  }

  row.getCell(6).font = {
    name: 'Calibri',
    size: 11,
    color: { argb: COLORS.statusOrange },
    bold: true,
  };
  row.height = 20;
}

function styleIssueRow(row, severity) {
  for (let col = 1; col <= 5; col += 1) {
    const cell = row.getCell(col);
    cell.border = thinBorder();
    cell.font = { name: 'Calibri', size: 10 };
    cell.alignment = {
      horizontal: col === 2 || col === 5 ? 'left' : 'center',
      vertical: 'middle',
      wrapText: true,
    };
  }
  row.getCell(3).font = { name: 'Calibri', size: 10, color: { argb: severity.color }, bold: true };
  row.getCell(4).font = { name: 'Calibri', size: 10, color: { argb: severity.color }, bold: true };
  row.height = 28;
}

function styleHeaderCell(cell) {
  cell.fill = solid(COLORS.purple);
  cell.font = { bold: true, color: { argb: COLORS.white }, name: 'Calibri', size: 11 };
  cell.border = thinBorder();
}

function paintMerged(sheet, rowNumber, color, cols = 6) {
  for (let col = 1; col <= cols; col += 1) {
    sheet.getRow(rowNumber).getCell(col).fill = solid(color);
  }
}

function solid(argb) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function thinBorder() {
  const edge = { style: 'thin', color: { argb: COLORS.border } };
  return { top: edge, left: edge, bottom: edge, right: edge };
}

function scoreOutOfTen(score) {
  if (typeof score !== 'number') return '—';
  return `${(score / 10).toFixed(1)} / 10`;
}

function buildPageScoreMap(pages) {
  const map = new Map();
  for (const page of pages || []) {
    if (typeof page.score !== 'number') continue;
    if (page.url) map.set(page.url, page.score);
    if (page.finalUrl) map.set(page.finalUrl, page.score);
  }
  return map;
}

function hostFromUrl(value) {
  try {
    return new URL(value).host || value || 'the scanned site';
  } catch {
    return value || 'the scanned site';
  }
}

function pageNameFromUrl(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split('/').filter(Boolean);
    if (!parts.length) return 'Homepage';
    const last = decodeURIComponent(parts.at(-1)).replace(/[-_]+/g, ' ');
    return last.replace(/\b\w/g, (char) => char.toUpperCase()).slice(0, 28) || 'Page';
  } catch {
    return 'Page';
  }
}

function safeSheetName(name) {
  const cleaned = String(name || 'Page').replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || 'Page';
}

function sumCounts(items) {
  return items.reduce((sum, item) => sum + (item.count || 0), 0);
}

function normalizeKey(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}
