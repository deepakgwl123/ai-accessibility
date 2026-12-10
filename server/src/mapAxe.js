import { categorizeIssue } from './categorize.js';

const SEVERITY = {
  critical: 'Critical',
  serious: 'Serious',
  moderate: 'Moderate',
  minor: 'Minor',
};

const SEVERITY_RANK = { Critical: 0, Serious: 1, Moderate: 2, Minor: 3 };

export function mapAxeViolations(violations, pageUrl) {
  const issues = [];
  const seen = new Set();

  for (const violation of violations || []) {
    const nodes = violation.nodes?.length ? violation.nodes : [null];
    nodes.forEach((node, index) => {
      const selector = targetToSelector(node?.target);
      const html = clip(node?.html || '');
      const key = `${violation.id}|${selector}|${html}`;
      if (seen.has(key)) return;
      seen.add(key);

      const severity = SEVERITY[node?.impact || violation.impact] || 'Moderate';
      const wcag = wcagFromTags(violation.tags || []);
      const issue = {
        id: violation.id,
        source: 'axe',
        wcag,
        category: categorizeIssue({
          id: violation.id,
          tags: violation.tags || [],
          wcag,
          message: violation.help || violation.description || '',
        }),
        severity,
        selector,
        pageUrl,
        message: violation.help || violation.description || violation.id,
        impact: (node?.failureSummary || violation.description || '').trim(),
        html,
        helpUrl: violation.helpUrl || '',
        nodeIndex: index,
      };
      const contrast = contrastFromNode(node);
      if (contrast) issue.contrast = contrast;
      issues.push(issue);
    });
  }

  issues.sort((a, b) => {
    const bySeverity = (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9);
    if (bySeverity !== 0) return bySeverity;
    return a.id.localeCompare(b.id) || a.selector.localeCompare(b.selector);
  });

  return issues;
}

function targetToSelector(target) {
  if (!target) return '';
  const parts = (Array.isArray(target) ? target.flat(Infinity) : [target])
    .filter((part) => typeof part === 'string' && part.trim());
  return parts.join(' ');
}

function clip(html) {
  const text = String(html).replace(/\s+/g, ' ').trim();
  return text.length > 500 ? `${text.slice(0, 497)}...` : text;
}

export function contrastFromNode(node) {
  const checks = [...(node?.any || []), ...(node?.all || []), ...(node?.none || [])];
  for (const check of checks) {
    const data = check?.data;
    if (!data || typeof data !== 'object') continue;
    const foreground = colorValue(data.fgColor || data.fg);
    const background = colorValue(data.bgColor || data.bg);
    const ratio = roundRatio(data.contrastRatio ?? data.ratio);
    const required = requiredRatio(data.expectedContrastRatio ?? data.requiredContrastRatio);
    if (!foreground || !background || ratio == null || !required) continue;
    return { foreground, background, ratio, required };
  }
  return null;
}

function colorValue(value) {
  const text = String(value || '').trim();
  return text || '';
}

function roundRatio(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
}

function requiredRatio(value) {
  if (value == null || value === '') return '';
  const text = String(value).trim();
  if (!text) return '';
  if (text.includes(':')) return text;
  const number = Number(text);
  if (!Number.isFinite(number)) return text;
  return `${number}:1`;
}

export function wcagFromTags(tags) {
  const found = [];
  for (const tag of tags) {
    const match = /^wcag(\d)(\d)(\d+)$/.exec(tag);
    if (match) found.push(`${match[1]}.${match[2]}.${match[3]}`);
  }
  return found;
}

